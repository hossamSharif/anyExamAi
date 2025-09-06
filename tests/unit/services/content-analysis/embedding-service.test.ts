import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import { EmbeddingGenerationService } from '@/lib/services/content-analysis/embedding-service';
import { EmbeddingGenerationRequest } from '@/types/embedding-batch';

// Mock dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    content_chunks: {
      findMany: vi.fn(),
      update: vi.fn()
    },
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn()
  }
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn()
  }
}));

// Mock fetch
global.fetch = vi.fn() as Mock;

describe('EmbeddingGenerationService', () => {
  let embeddingService: EmbeddingGenerationService;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Set up environment variable
    process.env.OPENAI_API_KEY = 'test-api-key';
    
    embeddingService = new EmbeddingGenerationService();
    mockPrisma = require('@/lib/prisma').prisma;
  });

  describe('constructor', () => {
    it('should throw error if OPENAI_API_KEY is not provided', () => {
      delete process.env.OPENAI_API_KEY;
      
      expect(() => new EmbeddingGenerationService()).toThrow(
        'OPENAI_API_KEY environment variable is required'
      );
    });

    it('should initialize with API key', () => {
      process.env.OPENAI_API_KEY = 'test-key';
      const service = new EmbeddingGenerationService();
      expect(service).toBeDefined();
    });
  });

  describe('generateEmbeddings', () => {
    const mockChunks = [
      {
        id: 'chunk-1',
        content_text: 'First chunk content for embedding generation',
        token_count: 10,
        document_id: 'doc-1',
        source_type: 'document',
        chunk_order: 0,
        created_at: new Date()
      },
      {
        id: 'chunk-2',
        content_text: 'Second chunk with different content',
        token_count: 8,
        document_id: 'doc-1',
        source_type: 'document',
        chunk_order: 1,
        created_at: new Date()
      }
    ];

    const mockOpenAIResponse = {
      object: 'list',
      data: [
        {
          object: 'embedding',
          index: 0,
          embedding: Array(1536).fill(0).map(() => Math.random())
        },
        {
          object: 'embedding', 
          index: 1,
          embedding: Array(1536).fill(0).map(() => Math.random())
        }
      ],
      model: 'text-embedding-3-small',
      usage: {
        prompt_tokens: 18,
        total_tokens: 18
      }
    };

    beforeEach(() => {
      mockPrisma.content_chunks.findMany.mockResolvedValue(mockChunks);
      mockPrisma.$transaction.mockResolvedValue([]);
      mockPrisma.$executeRaw.mockResolvedValue(undefined);
      
      (global.fetch as Mock).mockResolvedValue({
        ok: true,
        json: async () => mockOpenAIResponse
      });
    });

    it('should successfully generate embeddings for valid chunks', async () => {
      const request: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1', 'chunk-2'],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL',
        userId: 'user-1',
        documentId: 'doc-1'
      };

      const result = await embeddingService.generateEmbeddings(request);

      expect(result.successfulChunks).toBe(2);
      expect(result.failedChunks).toBe(0);
      expect(result.embeddings.length).toBe(2);
      expect(result.embeddings[0].embedding.length).toBe(1536);
      expect(result.totalCostCents).toBeGreaterThan(0);
      expect(result.processingTimeMs).toBeGreaterThan(0);
    });

    it('should validate request parameters', async () => {
      const invalidRequest: EmbeddingGenerationRequest = {
        chunkIds: [],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      await expect(embeddingService.generateEmbeddings(invalidRequest))
        .rejects.toThrow('At least one chunk ID is required');
    });

    it('should handle batch size limits', async () => {
      const oversizedRequest: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1'],
        model: 'text-embedding-3-small',
        batchSize: 3000, // Exceeds MAX_BATCH_SIZE
        priority: 'NORMAL'
      };

      await expect(embeddingService.generateEmbeddings(oversizedRequest))
        .rejects.toThrow('Batch size too large');
    });

    it('should handle missing chunks', async () => {
      mockPrisma.content_chunks.findMany.mockResolvedValue([mockChunks[0]]); // Only return one chunk

      const request: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1', 'chunk-2'],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      await expect(embeddingService.generateEmbeddings(request))
        .rejects.toThrow('Chunks not found: chunk-2');
    });

    it('should handle OpenAI API errors', async () => {
      (global.fetch as Mock).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: async () => 'API temporarily unavailable'
      });

      const request: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1'],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      await expect(embeddingService.generateEmbeddings(request))
        .rejects.toThrow('OpenAI API error: 500 Internal Server Error');
    });

    it('should handle rate limiting with retries', async () => {
      // First call fails with rate limit, second succeeds
      (global.fetch as Mock)
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          text: async () => 'Rate limit exceeded'
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockOpenAIResponse
        });

      const request: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1'],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      // Should succeed after retry
      const result = await embeddingService.generateEmbeddings(request);
      expect(result.successfulChunks).toBe(2);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should calculate costs correctly', async () => {
      const request: EmbeddingGenerationRequest = {
        chunkIds: ['chunk-1', 'chunk-2'],
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      const result = await embeddingService.generateEmbeddings(request);

      // For text-embedding-3-small: $0.00002 per 1K tokens
      // 18 tokens = 0.018 * $0.00002 = $0.00000036 = 0.000036 cents
      // Rounded up should be 1 cent minimum
      expect(result.totalCostCents).toBeGreaterThanOrEqual(1);
    });

    it('should handle large batches by splitting them', async () => {
      // Create many chunks
      const manyChunks = Array(300).fill(null).map((_, i) => ({
        id: `chunk-${i}`,
        content_text: `Content for chunk ${i}`,
        token_count: 10,
        document_id: 'doc-1',
        source_type: 'document',
        chunk_order: i,
        created_at: new Date()
      }));

      mockPrisma.content_chunks.findMany.mockResolvedValue(manyChunks);

      const request: EmbeddingGenerationRequest = {
        chunkIds: manyChunks.map(c => c.id),
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      const result = await embeddingService.generateEmbeddings(request);

      // Should have processed all chunks across multiple batches
      expect(result.successfulChunks).toBe(300);
      expect(global.fetch).toHaveBeenCalledTimes(3); // 300 / 100 = 3 batches
    });

    it('should filter out chunks that are too long', async () => {
      const chunksWithLongContent = [
        ...mockChunks,
        {
          id: 'chunk-too-long',
          content_text: 'A'.repeat(50000), // Very long content
          token_count: 15000, // Exceeds MAX_INPUT_LENGTH
          document_id: 'doc-1',
          source_type: 'document',
          chunk_order: 2,
          created_at: new Date()
        }
      ];

      mockPrisma.content_chunks.findMany.mockResolvedValue(chunksWithLongContent);

      const request: EmbeddingGenerationRequest = {
        chunkIds: chunksWithLongContent.map(c => c.id),
        model: 'text-embedding-3-small',
        batchSize: 100,
        priority: 'NORMAL'
      };

      const result = await embeddingService.generateEmbeddings(request);

      // Should only process the valid chunks (first two)
      expect(result.successfulChunks).toBe(2);
      expect(result.embeddings.length).toBe(2);
    });
  });

  describe('getBatchProcessingStatus', () => {
    it('should return correct batch processing status', async () => {
      const mockBatches = [
        { batch_id: 'batch-1', status: 'COMPLETED', processing_time_ms: 5000 },
        { batch_id: 'batch-2', status: 'PROCESSING', processing_time_ms: 0 },
        { batch_id: 'batch-3', status: 'FAILED', processing_time_ms: 0 },
        { batch_id: 'batch-4', status: 'PENDING', processing_time_ms: 0 }
      ];

      mockPrisma.$queryRaw.mockResolvedValue(mockBatches);

      const status = await embeddingService.getBatchProcessingStatus(
        ['batch-1', 'batch-2', 'batch-3', 'batch-4']
      );

      expect(status.totalBatches).toBe(4);
      expect(status.completedBatches).toBe(1);
      expect(status.failedBatches).toBe(1);
      expect(status.pendingBatches).toBe(2);
      expect(status.estimatedTimeRemaining).toBeGreaterThan(0);
      expect(status.currentBatch?.batch_id).toBe('batch-2');
    });
  });
});