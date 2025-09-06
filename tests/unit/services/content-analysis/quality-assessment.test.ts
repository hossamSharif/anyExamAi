import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ContentQualityService, QualityAssessmentConfig } from '@/lib/services/content-analysis/quality-assessment';
import { ContentChunkExtended } from '@/types/content-analysis';

// Mock dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    content_quality_metrics: {
      upsert: vi.fn(),
      findMany: vi.fn()
    },
    content_chunks: {
      findMany: vi.fn()
    }
  }
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    error: vi.fn()
  }
}));

describe('ContentQualityService', () => {
  let qualityService: ContentQualityService;
  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    qualityService = new ContentQualityService();
    mockPrisma = require('@/lib/prisma').prisma;
    
    // Mock successful database operations
    mockPrisma.content_quality_metrics.upsert.mockResolvedValue({});
  });

  describe('assessChunkQuality', () => {
    it('should assess high-quality educational content', async () => {
      const chunk: ContentChunkExtended = {
        id: 'chunk-1',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'Machine learning is a powerful method of data analysis that automates analytical model building. It is a branch of artificial intelligence based on the idea that systems can learn from data, identify patterns and make decisions with minimal human intervention. Understanding the fundamental principles of machine learning helps researchers and practitioners develop more effective algorithms.',
        chunk_order: 0,
        token_count: 50,
        created_at: new Date(),
        chunk_metadata: {
          headers: ['Machine Learning Fundamentals'],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 1 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(chunk);

      expect(result.passed).toBe(true);
      expect(result.qualityMetrics.quality_score).toBeGreaterThan(0.5);
      expect(result.qualityMetrics.content_type).toBe('BODY');
      expect(result.qualityMetrics.information_density).toBeGreaterThan(0.3);
      expect(result.qualityMetrics.educational_value).toBeGreaterThan(0.4);
      expect(result.filterReasons).toHaveLength(0);
      expect(result.recommendations).toHaveLength(0);
    });

    it('should identify and reject advertisement content', async () => {
      const chunk: ContentChunkExtended = {
        id: 'chunk-2',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'Click here to subscribe to our premium newsletter! Get exclusive deals and advertisements delivered to your inbox. Don\'t miss out on these amazing promotional offers!',
        chunk_order: 1,
        token_count: 20,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 2 },
          contentType: 'NOISE',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(chunk);

      expect(result.passed).toBe(false);
      expect(result.qualityMetrics.quality_score).toBeLessThan(0.3);
      expect(result.filterReasons).toContain('advertisement_content');
      expect(result.filterReasons).toContain('social_media_noise');
      expect(result.recommendations).toContain('Content appears to be navigation or advertising - consider removal');
    });

    it('should handle metadata content appropriately', async () => {
      const chunk: ContentChunkExtended = {
        id: 'chunk-3',
        source_type: 'document', 
        document_id: 'doc-1',
        content_text: 'Copyright © 2024 Academic Press. All rights reserved. ISBN: 978-0-123456-78-9. Page 42.',
        chunk_order: 2,
        token_count: 15,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 3 },
          contentType: 'METADATA',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(chunk);

      expect(result.qualityMetrics.content_type).toBe('METADATA');
      expect(result.filterReasons).toContain('legal_boilerplate');
      expect(result.filterReasons).toContain('page_numbers_only');
      // Metadata might still pass if it's not rejected by rules
    });

    it('should assess coherence in well-structured text', async () => {
      const chunk: ContentChunkExtended = {
        id: 'chunk-4',
        source_type: 'document',
        document_id: 'doc-1', 
        content_text: 'Neural networks are computational models inspired by biological neural networks. They consist of interconnected nodes or neurons. These networks can learn complex patterns from data. Furthermore, they are particularly effective for tasks like image recognition. However, they require large amounts of training data. Therefore, researchers often use transfer learning techniques.',
        chunk_order: 3,
        token_count: 45,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 4 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(chunk);

      expect(result.qualityMetrics.coherence_score).toBeGreaterThan(0.4);
      expect(result.qualityMetrics.quality_score).toBeGreaterThan(0.5);
      expect(result.passed).toBe(true);
    });

    it('should calculate information density correctly', async () => {
      const highDensityChunk: ContentChunkExtended = {
        id: 'chunk-5',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'Algorithm complexity: O(n²). Performance metrics: 95.7% accuracy, 12.3ms latency. Memory usage: 256MB. CPU utilization: 87%. Optimization achieved 23% speed improvement.',
        chunk_order: 4,
        token_count: 25,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 5 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(highDensityChunk);

      expect(result.qualityMetrics.information_density).toBeGreaterThan(0.6);
      expect(result.qualityMetrics.quality_score).toBeGreaterThan(0.4);
    });

    it('should handle very short content', async () => {
      const shortChunk: ContentChunkExtended = {
        id: 'chunk-6',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'Yes.',
        chunk_order: 5,
        token_count: 1,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 6 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(shortChunk);

      expect(result.passed).toBe(false);
      expect(result.qualityMetrics.text_length).toBe(3);
      expect(result.recommendations).toContain('Content is very short - consider combining with adjacent chunks');
    });

    it('should handle repetitive content', async () => {
      const repetitiveChunk: ContentChunkExtended = {
        id: 'chunk-7',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'This is a test sentence. This is a test sentence. This is a test sentence. This is a test sentence. This is a test sentence.',
        chunk_order: 6,
        token_count: 25,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 7 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(repetitiveChunk);

      expect(result.filterReasons).toContain('repetitive_content');
      expect(result.qualityMetrics.information_density).toBeLessThan(0.3);
    });

    it('should assess educational value correctly', async () => {
      const educationalChunk: ContentChunkExtended = {
        id: 'chunk-8',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'To understand machine learning, we must first learn the basic concepts. What is supervised learning? How does it differ from unsupervised learning? Let us examine these principles step by step. First, supervised learning uses labeled training data. Second, the algorithm learns to map inputs to outputs. Finally, we can evaluate the model performance using various metrics.',
        chunk_order: 7,
        token_count: 60,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 8 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await qualityService.assessChunkQuality(educationalChunk);

      expect(result.qualityMetrics.educational_value).toBeGreaterThan(0.6);
      expect(result.qualityMetrics.quality_score).toBeGreaterThan(0.6);
      expect(result.passed).toBe(true);
    });
  });

  describe('assessBatchQuality', () => {
    it('should assess multiple chunks and return results', async () => {
      const chunks: ContentChunkExtended[] = [
        {
          id: 'chunk-1',
          source_type: 'document',
          document_id: 'doc-1',
          content_text: 'High quality educational content about machine learning algorithms and their applications.',
          chunk_order: 0,
          token_count: 15,
          created_at: new Date(),
          chunk_metadata: {
            headers: [],
            formatting: { isBold: false, isItalic: false, isTitle: false },
            position: { paragraph: 1 },
            contentType: 'BODY',
            semanticBoundaries: { startsSection: false, endsSection: false }
          }
        },
        {
          id: 'chunk-2',
          source_type: 'document',
          document_id: 'doc-1',
          content_text: 'Click here for amazing deals! Subscribe now!',
          chunk_order: 1,
          token_count: 8,
          created_at: new Date(),
          chunk_metadata: {
            headers: [],
            formatting: { isBold: false, isItalic: false, isTitle: false },
            position: { paragraph: 2 },
            contentType: 'NOISE',
            semanticBoundaries: { startsSection: false, endsSection: false }
          }
        }
      ];

      const results = await qualityService.assessBatchQuality(chunks);

      expect(results).toHaveLength(2);
      expect(results[0].passed).toBe(true);
      expect(results[1].passed).toBe(false);
      expect(results[1].filterReasons).toContain('advertisement_content');
    });

    it('should handle errors gracefully in batch processing', async () => {
      // Mock an error for database operations
      mockPrisma.content_quality_metrics.upsert.mockRejectedValueOnce(new Error('Database error'));

      const chunks: ContentChunkExtended[] = [{
        id: 'chunk-error',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'This chunk will cause a database error',
        chunk_order: 0,
        token_count: 8,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 1 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      }];

      const results = await qualityService.assessBatchQuality(chunks);

      expect(results).toHaveLength(1);
      expect(results[0].passed).toBe(false);
      expect(results[0].filterReasons).toContain('ASSESSMENT_FAILED');
      expect(results[0].recommendations).toContain('Manual review required due to assessment failure');
    });
  });

  describe('getDocumentQualityReport', () => {
    it('should generate comprehensive quality report', async () => {
      const mockChunks = [
        { id: 'chunk-1' },
        { id: 'chunk-2' },
        { id: 'chunk-3' }
      ];

      const mockQualityMetrics = [
        {
          chunk_id: 'chunk-1',
          content_type: 'BODY',
          quality_score: { toNumber: () => 0.8 },
          filter_reasons: []
        },
        {
          chunk_id: 'chunk-2',
          content_type: 'NOISE',
          quality_score: { toNumber: () => 0.1 },
          filter_reasons: ['advertisement_content']
        },
        {
          chunk_id: 'chunk-3',
          content_type: 'BODY',
          quality_score: { toNumber: () => 0.7 },
          filter_reasons: ['repetitive_content']
        }
      ];

      mockPrisma.content_chunks.findMany.mockResolvedValue(mockChunks);
      mockPrisma.content_quality_metrics.findMany.mockResolvedValue(mockQualityMetrics);

      const report = await qualityService.getDocumentQualityReport('doc-1');

      expect(report.totalChunks).toBe(3);
      expect(report.passedChunks).toBe(2); // Assuming minQualityScore is 0.3
      expect(report.failedChunks).toBe(1);
      expect(report.averageQualityScore).toBeCloseTo(0.53, 1);
      expect(report.contentTypeDistribution.BODY).toBe(2);
      expect(report.contentTypeDistribution.NOISE).toBe(1);
      expect(report.commonFilterReasons[0].reason).toBe('repetitive_content');
    });
  });

  describe('custom configuration', () => {
    it('should use custom quality thresholds', async () => {
      const customConfig: Partial<QualityAssessmentConfig> = {
        minQualityScore: 0.8,
        minInformationDensity: 0.5,
        minTextLength: 100
      };

      const customService = new ContentQualityService(customConfig);

      const chunk: ContentChunkExtended = {
        id: 'chunk-custom',
        source_type: 'document',
        document_id: 'doc-1',
        content_text: 'This is a decent chunk but may not meet high standards.',
        chunk_order: 0,
        token_count: 12,
        created_at: new Date(),
        chunk_metadata: {
          headers: [],
          formatting: { isBold: false, isItalic: false, isTitle: false },
          position: { paragraph: 1 },
          contentType: 'BODY',
          semanticBoundaries: { startsSection: false, endsSection: false }
        }
      };

      const result = await customService.assessChunkQuality(chunk);

      // With higher thresholds, this chunk is more likely to fail
      expect(result.passed).toBe(false);
    });
  });
});