import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { VectorRepository, type SimilaritySearchResult } from '@/lib/repositories/vector';
import { prisma } from '@/lib/prisma';

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(),
    $queryRaw: vi.fn(),
    content_chunks: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    curated_content: {
      create: vi.fn(),
    },
    documents: {
      update: vi.fn(),
    },
  },
}));

describe('VectorRepository', () => {
  let vectorRepository: VectorRepository;
  const mockEmbedding = new Array(1536).fill(0.1);

  beforeEach(() => {
    vectorRepository = new VectorRepository();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('searchSimilarContent', () => {
    it('should perform vector similarity search with default options', async () => {
      const mockResults = [
        {
          id: 'chunk1',
          sourceType: 'document',
          sourceId: 'doc1',
          contentText: 'Test content',
          similarity: 0.85,
          tokenCount: 100,
          chunkOrder: 1,
        },
      ];

      vi.mocked(prisma.$queryRaw).mockResolvedValue(mockResults);

      const results = await vectorRepository.searchSimilarContent(mockEmbedding);

      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(results).toEqual(mockResults);
    });

    it('should apply custom threshold and limit', async () => {
      const mockResults: SimilaritySearchResult[] = [];
      vi.mocked(prisma.$queryRaw).mockResolvedValue(mockResults);

      await vectorRepository.searchSimilarContent(mockEmbedding, {
        threshold: 0.8,
        limit: 5,
      });

      expect(prisma.$queryRaw).toHaveBeenCalled();
    });

    it('should filter by source type when provided', async () => {
      const mockResults: SimilaritySearchResult[] = [];
      vi.mocked(prisma.$queryRaw).mockResolvedValue(mockResults);

      await vectorRepository.searchSimilarContent(mockEmbedding, {
        sourceType: 'document',
      });

      expect(prisma.$queryRaw).toHaveBeenCalled();
    });
  });

  describe('storeContentChunk', () => {
    it('should create content chunk with embedding using raw query', async () => {
      const mockChunk = [{ id: 'chunk1' }];
      vi.mocked(prisma.$queryRawUnsafe).mockResolvedValue(mockChunk);

      const data = {
        sourceType: 'document',
        documentId: 'doc1',
        contentText: 'Test content',
        embedding: mockEmbedding,
        chunkOrder: 1,
        tokenCount: 100,
      };

      const result = await vectorRepository.storeContentChunk(data);

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO content_chunks'),
        expect.any(String), // uuid
        'document',
        'doc1',
        undefined,
        'Test content',
        expect.stringContaining('[0.1,'),
        1,
        100
      );
      expect(result).toBe(mockChunk);
    });
  });

  describe('storeCuratedContent', () => {
    it('should create curated content with embedding using raw query', async () => {
      const mockContent = [{ id: 'content1' }];
      vi.mocked(prisma.$queryRawUnsafe).mockResolvedValue(mockContent);

      const data = {
        subject: 'Math',
        topic: 'Algebra',
        title: 'Linear Equations',
        contentText: 'Content about linear equations',
        sourceAttribution: 'Math Textbook',
        difficultyLevel: 'beginner',
        embedding: mockEmbedding,
        chunkIndex: 0,
      };

      const result = await vectorRepository.storeCuratedContent(data);

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO curated_content'),
        expect.any(String), // uuid
        'Math',
        'Algebra',
        'Linear Equations',
        'Content about linear equations',
        'Math Textbook',
        'beginner',
        expect.stringContaining('[0.1,'),
        0
      );
      expect(result).toBe(mockContent);
    });
  });

  describe('updateDocumentProcessing', () => {
    it('should update document processing status', async () => {
      const mockDocument = { id: 'doc1' };
      vi.mocked(prisma.documents.update).mockResolvedValue(mockDocument as any);

      const data = {
        processingStatus: 'completed',
        contentChunks: 5,
        processingCompletedAt: new Date(),
      };

      const result = await vectorRepository.updateDocumentProcessing('doc1', data);

      expect(prisma.documents.update).toHaveBeenCalledWith({
        where: { id: 'doc1' },
        data: {
          processing_status: 'completed',
          content_chunks: 5,
          processing_started_at: undefined,
          processing_completed_at: data.processingCompletedAt,
          error_message: undefined,
        },
      });
      expect(result).toBe(mockDocument);
    });
  });

  describe('getContentChunks', () => {
    it('should get chunks for document source', async () => {
      const mockChunks = [{ id: 'chunk1' }, { id: 'chunk2' }];
      vi.mocked(prisma.content_chunks.findMany).mockResolvedValue(mockChunks as any);

      const result = await vectorRepository.getContentChunks('document', 'doc1');

      expect(prisma.content_chunks.findMany).toHaveBeenCalledWith({
        where: {
          source_type: 'document',
          document_id: 'doc1',
        },
        orderBy: { chunk_order: 'asc' },
      });
      expect(result).toBe(mockChunks);
    });

    it('should get chunks for curated content source', async () => {
      const mockChunks = [{ id: 'chunk1' }];
      vi.mocked(prisma.content_chunks.findMany).mockResolvedValue(mockChunks as any);

      const result = await vectorRepository.getContentChunks('curated_content', 'content1');

      expect(prisma.content_chunks.findMany).toHaveBeenCalledWith({
        where: {
          source_type: 'curated_content',
          curated_content_id: 'content1',
        },
        orderBy: { chunk_order: 'asc' },
      });
      expect(result).toBe(mockChunks);
    });
  });

  describe('hybridSearch', () => {
    it('should perform hybrid vector and text search', async () => {
      const mockResults = [
        {
          id: 'chunk1',
          sourceType: 'document',
          sourceId: 'doc1',
          contentText: 'Test algorithm content',
          similarity: 0.85,
          tokenCount: 100,
          chunkOrder: 1,
        },
      ];

      vi.mocked(prisma.$queryRaw).mockResolvedValue(mockResults);

      const results = await vectorRepository.hybridSearch(
        mockEmbedding,
        'algorithm',
        { sourceType: 'document' }
      );

      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(results).toEqual(mockResults);
    });
  });
});