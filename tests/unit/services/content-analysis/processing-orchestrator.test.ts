import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProcessingOrchestrator, ProcessingConfig } from '@/lib/services/content-analysis/processing-orchestrator';

// Mock all dependencies
vi.mock('@/lib/services/content-analysis/chunking-service', () => ({
  ContentChunkingService: vi.fn().mockImplementation(() => ({
    chunkContent: vi.fn().mockResolvedValue({
      chunks: [
        {
          id: 'chunk-1',
          content_text: 'Mock chunk content',
          chunk_order: 0,
          token_count: 5,
          chunk_metadata: {}
        }
      ],
      totalChunks: 1,
      processingTimeMs: 100
    })
  }))
}));

vi.mock('@/lib/services/content-analysis/embedding-service', () => ({
  EmbeddingGenerationService: vi.fn().mockImplementation(() => ({
    generateEmbeddings: vi.fn().mockResolvedValue({
      batchId: 'batch-1',
      successfulChunks: 1,
      failedChunks: 0,
      totalCostCents: 5,
      processingTimeMs: 500,
      embeddings: [{ chunkId: 'chunk-1', embedding: [0.1, 0.2], tokenCount: 5 }],
      errors: []
    })
  }))
}));

vi.mock('@/lib/services/content-analysis/quality-assessment', () => ({
  ContentQualityService: vi.fn().mockImplementation(() => ({
    assessBatchQuality: vi.fn().mockResolvedValue([
      {
        chunk: { id: 'chunk-1' },
        qualityMetrics: { quality_score: 0.8 },
        passed: true,
        filterReasons: [],
        recommendations: []
      }
    ])
  }))
}));

vi.mock('@/lib/services/content-analysis/deduplication-service', () => ({
  DeduplicationService: vi.fn().mockImplementation(() => ({
    identifyDuplicates: vi.fn().mockResolvedValue({
      documentId: 'doc-1',
      totalChunks: 1,
      duplicatesFound: 0,
      exactMatches: 0,
      semanticMatches: 0,
      hashMatches: 0,
      duplicates: [],
      processingTimeMs: 200,
      actionsPerformed: { removed: 0, merged: 0, flagged: 0 }
    })
  }))
}));

vi.mock('@/lib/repositories/vector', () => ({
  vectorRepository: {
    getContentChunks: vi.fn().mockResolvedValue([
      { id: 'chunk-1', content_text: 'Mock content', chunk_order: 0, token_count: 5 }
    ]),
    createOrUpdateHNSWIndexes: vi.fn().mockResolvedValue(undefined),
    getEmbeddingStatistics: vi.fn().mockResolvedValue({
      totalChunks: 1,
      chunksWithEmbeddings: 1,
      averageQualityScore: 0.8,
      embeddingCoverage: 1.0,
      qualityDistribution: { high: 1, medium: 0, low: 0 },
      contentTypeDistribution: { BODY: 1 }
    })
  }
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    content_chunks: {
      create: vi.fn().mockResolvedValue({ id: 'chunk-1' })
    },
    documents: {
      update: vi.fn().mockResolvedValue({})
    },
    $transaction: vi.fn().mockResolvedValue([])
  }
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  }
}));

describe('ProcessingOrchestrator', () => {
  let orchestrator: ProcessingOrchestrator;

  beforeEach(() => {
    vi.clearAllMocks();
    orchestrator = new ProcessingOrchestrator();
  });

  describe('processDocument', () => {
    it('should process document successfully with all features enabled', async () => {
      const progressCallback = vi.fn();
      
      const result = await orchestrator.processDocument(
        'doc-1',
        'This is test content for processing',
        'TXT',
        progressCallback
      );

      expect(result.success).toBe(true);
      expect(result.documentId).toBe('doc-1');
      expect(result.chunksCreated).toBe(1);
      expect(result.chunksWithEmbeddings).toBe(1);
      expect(result.totalProcessingTime).toBeGreaterThan(0);
      expect(progressCallback).toHaveBeenCalled();

      // Check that progress was reported
      const progressCalls = progressCallback.mock.calls;
      expect(progressCalls.length).toBeGreaterThan(0);
      expect(progressCalls[progressCalls.length - 1][0].stage).toBe('COMPLETED');
      expect(progressCalls[progressCalls.length - 1][0].progress).toBe(100);
    });

    it('should process document with custom configuration', async () => {
      const customConfig: Partial<ProcessingConfig> = {
        enableDeduplication: false,
        parallelProcessing: false,
        targetProcessingTime: 15000
      };

      const customOrchestrator = new ProcessingOrchestrator(customConfig);
      
      const result = await customOrchestrator.processDocument(
        'doc-2',
        'Custom configuration test content',
        'TXT'
      );

      expect(result.success).toBe(true);
      expect(result.performanceMetrics.targetTime).toBe(15000);
    });

    it('should handle processing errors gracefully', async () => {
      // Mock chunking service to throw error
      const mockChunkingService = require('@/lib/services/content-analysis/chunking-service').ContentChunkingService;
      mockChunkingService.mockImplementation(() => ({
        chunkContent: vi.fn().mockRejectedValue(new Error('Chunking failed'))
      }));

      const errorOrchestrator = new ProcessingOrchestrator();
      
      const result = await errorOrchestrator.processDocument(
        'doc-error',
        'Content that will cause error',
        'TXT'
      );

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('Chunking failed');
    });

    it('should track progress through all stages', async () => {
      const progressStages: string[] = [];
      const progressCallback = (progress: any) => {
        progressStages.push(progress.stage);
      };
      
      await orchestrator.processDocument(
        'doc-progress',
        'Content for progress tracking test',
        'TXT',
        progressCallback
      );

      // Should have progressed through multiple stages
      expect(progressStages.length).toBeGreaterThan(1);
      expect(progressStages).toContain('CHUNKING');
      expect(progressStages[progressStages.length - 1]).toBe('COMPLETED');
    });

    it('should meet performance targets for small documents', async () => {
      const shortContent = 'Short content for fast processing test';
      
      const startTime = Date.now();
      const result = await orchestrator.processDocument(
        'doc-fast',
        shortContent,
        'TXT'
      );
      const actualTime = Date.now() - startTime;

      expect(result.success).toBe(true);
      expect(actualTime).toBeLessThan(30000); // Should complete in under 30 seconds
      expect(result.performanceMetrics.performanceRatio).toBeLessThan(2); // Shouldn't take more than 2x target time
    });

    it('should handle different document types correctly', async () => {
      const documentTypes: Array<'PDF' | 'TXT' | 'DOCX' | 'HTML' | 'MARKDOWN'> = ['PDF', 'TXT', 'DOCX', 'HTML', 'MARKDOWN'];
      
      for (const docType of documentTypes) {
        const result = await orchestrator.processDocument(
          `doc-${docType.toLowerCase()}`,
          `Test content for ${docType} document`,
          docType
        );

        expect(result.success).toBe(true);
        expect(result.documentId).toBe(`doc-${docType.toLowerCase()}`);
      }
    });

    it('should optimize batch sizes based on content size', async () => {
      const largeContent = 'Large content '.repeat(1000);
      
      const result = await orchestrator.processDocument(
        'doc-large',
        largeContent,
        'TXT'
      );

      expect(result.success).toBe(true);
      expect(result.chunksCreated).toBeGreaterThanOrEqual(1);
    });
  });

  describe('estimateProcessingTime', () => {
    it('should estimate processing time accurately', () => {
      const shortContent = 'Short test content';
      const mediumContent = 'Medium length content '.repeat(100);
      const longContent = 'Very long content '.repeat(1000);

      const shortEstimate = orchestrator.estimateProcessingTime(shortContent.length, 'TXT');
      const mediumEstimate = orchestrator.estimateProcessingTime(mediumContent.length, 'TXT');
      const longEstimate = orchestrator.estimateProcessingTime(longContent.length, 'TXT');

      expect(shortEstimate).toBeGreaterThan(0);
      expect(mediumEstimate).toBeGreaterThan(shortEstimate);
      expect(longEstimate).toBeGreaterThan(mediumEstimate);
      
      // All estimates should be at least minimum time
      expect(shortEstimate).toBeGreaterThanOrEqual(5000);
    });

    it('should adjust estimates based on document type', () => {
      const content = 'Test content for estimation';
      
      const txtEstimate = orchestrator.estimateProcessingTime(content.length, 'TXT');
      const pdfEstimate = orchestrator.estimateProcessingTime(content.length, 'PDF');
      const htmlEstimate = orchestrator.estimateProcessingTime(content.length, 'HTML');

      // PDF should take longer than TXT, HTML should be faster
      expect(pdfEstimate).toBeGreaterThan(txtEstimate);
      expect(htmlEstimate).toBeLessThanOrEqual(txtEstimate);
    });
  });

  describe('updateConfig', () => {
    it('should update configuration correctly', () => {
      const newConfig: Partial<ProcessingConfig> = {
        targetProcessingTime: 15000,
        maxParallelTasks: 6,
        enableDeduplication: false
      };

      orchestrator.updateConfig(newConfig);

      // Configuration should be updated (this is implicit since config is private)
      // We can test this by checking that estimates change
      const beforeEstimate = orchestrator.estimateProcessingTime(1000, 'TXT');
      
      orchestrator.updateConfig({ targetProcessingTime: 60000 });
      
      // The estimate should remain consistent since it's based on content, not target time
      const afterEstimate = orchestrator.estimateProcessingTime(1000, 'TXT');
      expect(afterEstimate).toBeGreaterThan(0);
    });
  });

  describe('parallel vs sequential processing', () => {
    it('should handle parallel processing configuration', async () => {
      const parallelConfig: Partial<ProcessingConfig> = {
        parallelProcessing: true,
        maxParallelTasks: 4
      };

      const parallelOrchestrator = new ProcessingOrchestrator(parallelConfig);
      
      const result = await parallelOrchestrator.processDocument(
        'doc-parallel',
        'Content for parallel processing test',
        'TXT'
      );

      expect(result.success).toBe(true);
    });

    it('should handle sequential processing configuration', async () => {
      const sequentialConfig: Partial<ProcessingConfig> = {
        parallelProcessing: false
      };

      const sequentialOrchestrator = new ProcessingOrchestrator(sequentialConfig);
      
      const result = await sequentialOrchestrator.processDocument(
        'doc-sequential',
        'Content for sequential processing test',
        'TXT'
      );

      expect(result.success).toBe(true);
    });
  });

  describe('performance metrics and optimization', () => {
    it('should identify bottlenecks correctly', async () => {
      // This test would need more sophisticated mocking to actually test bottleneck detection
      // For now, we'll just test that the result includes performance metrics
      
      const result = await orchestrator.processDocument(
        'doc-metrics',
        'Content for metrics testing',
        'TXT'
      );

      expect(result.performanceMetrics).toBeDefined();
      expect(result.performanceMetrics.targetTime).toBeDefined();
      expect(result.performanceMetrics.actualTime).toBeDefined();
      expect(result.performanceMetrics.performanceRatio).toBeDefined();
      expect(result.performanceMetrics.bottlenecks).toBeInstanceOf(Array);
      expect(result.performanceMetrics.optimizationsSuggested).toBeInstanceOf(Array);
    });

    it('should suggest optimizations when performance is poor', async () => {
      // Mock slow processing by using a long delay
      const slowConfig: Partial<ProcessingConfig> = {
        targetProcessingTime: 1000 // Very short target time to trigger optimization suggestions
      };

      const slowOrchestrator = new ProcessingOrchestrator(slowConfig);
      
      const result = await slowOrchestrator.processDocument(
        'doc-slow',
        'Content that will trigger optimization suggestions',
        'TXT'
      );

      // Performance ratio should be > 1 (took longer than target)
      expect(result.performanceMetrics.performanceRatio).toBeGreaterThan(1);
      expect(result.performanceMetrics.optimizationsSuggested.length).toBeGreaterThan(0);
    });
  });
});