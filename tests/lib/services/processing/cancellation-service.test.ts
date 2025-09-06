import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CancellationService } from '@/lib/services/processing/cancellation-service';
import { prisma } from '@/lib/prisma';

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    documents: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    processing_stages: {
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn()
    },
    processing_errors: {
      upsert: vi.fn()
    },
    $executeRaw: vi.fn()
  }
}));

describe('CancellationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('requestCancellation', () => {
    it('should successfully cancel processing', async () => {
      const mockDocument = {
        processing_status: 'PROCESSING',
        processing_stage: 'PARSING',
        stage_progress_percent: 30,
        processing_started_at: new Date(),
        file_size_mb: 2.5,
        cancellation_requested: false
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (prisma.documents.update as any).mockResolvedValue(undefined);

      const request = {
        documentId: 'doc-123',
        userId: 'user-123',
        reason: 'Taking too long',
        stage: 'PARSING' as const,
        progress: 30,
        requestedAt: new Date()
      };

      const result = await CancellationService.requestCancellation(request);

      expect(result.success).toBe(true);
      expect(result.immediateStop).toBe(true);
      expect(result.cleanupRequired).toBe(true);
      expect(result.refundEligible).toBe(true);
      expect(prisma.documents.update).toHaveBeenCalledWith({
        where: { id: 'doc-123' },
        data: {
          cancellation_requested: true,
          last_heartbeat: expect.any(Date)
        }
      });
    });

    it('should refuse cancellation for non-existent document', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      const request = {
        documentId: 'invalid-doc',
        userId: 'user-123',
        reason: 'Test',
        stage: 'PARSING' as const,
        progress: 30,
        requestedAt: new Date()
      };

      const result = await CancellationService.requestCancellation(request);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Document not found or access denied');
    });

    it('should refuse cancellation for already completed document', async () => {
      const mockDocument = {
        processing_status: 'COMPLETED',
        processing_stage: 'COMPLETED',
        stage_progress_percent: 100,
        processing_started_at: new Date(),
        file_size_mb: 2.5,
        cancellation_requested: false
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);

      const request = {
        documentId: 'doc-123',
        userId: 'user-123',
        stage: 'COMPLETED' as any,
        progress: 100,
        requestedAt: new Date()
      };

      const result = await CancellationService.requestCancellation(request);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Cannot cancel: document is completed');
    });

    it('should use graceful cancellation for embedding stage with high progress', async () => {
      const mockDocument = {
        processing_status: 'PROCESSING',
        processing_stage: 'EMBEDDING',
        stage_progress_percent: 80,
        processing_started_at: new Date(),
        file_size_mb: 2.5,
        cancellation_requested: false
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (prisma.documents.update as any).mockResolvedValue(undefined);
      (prisma.processing_stages.updateMany as any).mockResolvedValue(undefined);

      const request = {
        documentId: 'doc-123',
        userId: 'user-123',
        stage: 'EMBEDDING' as const,
        progress: 80,
        requestedAt: new Date()
      };

      const result = await CancellationService.requestCancellation(request);

      expect(result.success).toBe(true);
      expect(result.immediateStop).toBe(false);
      expect(result.estimatedCleanupTime).toBe(30);
      expect(result.message).toContain('graceful');
    });
  });

  describe('isSafeToCancelAt', () => {
    it('should mark parsing with high progress as unsafe', () => {
      const result = CancellationService.isSafeToCancelAt('PARSING', 85);

      expect(result.safe).toBe(false);
      expect(result.reason).toContain('almost complete');
      expect(result.consequences).toContain('Will need to re-parse entire document');
    });

    it('should mark low progress as safe to cancel', () => {
      const result = CancellationService.isSafeToCancelAt('PARSING', 20);

      expect(result.safe).toBe(true);
      expect(result.consequences).toContain('Extracted text will be lost');
    });

    it('should mark embedding with high progress as unsafe', () => {
      const result = CancellationService.isSafeToCancelAt('EMBEDDING', 80);

      expect(result.safe).toBe(false);
      expect(result.reason).toContain('almost complete');
      expect(result.consequences).toContain('Generated embeddings will be lost');
    });

    it('should mark analysis with high progress as unsafe', () => {
      const result = CancellationService.isSafeToCancelAt('ANALYSIS', 70);

      expect(result.safe).toBe(false);
      expect(result.reason).toContain('nearly finished');
      expect(result.consequences).toContain('Quality analysis results will be lost');
    });

    it('should mark very high progress as unsafe regardless of stage', () => {
      const result = CancellationService.isSafeToCancelAt('PARSING', 95);

      expect(result.safe).toBe(false);
      expect(result.reason).toContain('almost complete');
    });
  });

  describe('getCancellationStatus', () => {
    it('should return completed status for cancelled document', async () => {
      const mockDocument = {
        processing_status: 'CANCELLED',
        cancellation_requested: true,
        updated_at: new Date()
      };

      (prisma.documents.findUnique as any).mockResolvedValue(mockDocument);

      const result = await CancellationService.getCancellationStatus('doc-123');

      expect(result.status).toBe('COMPLETED');
      expect(result.progress).toBe(100);
    });

    it('should return failed status for failed document', async () => {
      const mockDocument = {
        processing_status: 'FAILED',
        cancellation_requested: true,
        updated_at: new Date()
      };

      (prisma.documents.findUnique as any).mockResolvedValue(mockDocument);

      const result = await CancellationService.getCancellationStatus('doc-123');

      expect(result.status).toBe('FAILED');
    });

    it('should throw error for non-existent document', async () => {
      (prisma.documents.findUnique as any).mockResolvedValue(null);

      await expect(
        CancellationService.getCancellationStatus('invalid-doc')
      ).rejects.toThrow('Document not found');
    });
  });

  describe('handleBackgroundJobCancellation', () => {
    it('should cancel all in-progress stages', async () => {
      const mockStages = [
        {
          document_id: 'doc-123',
          stage_name: 'EMBEDDING',
          completed_at: null,
          stage_metadata: { status: 'IN_PROGRESS' }
        },
        {
          document_id: 'doc-123',
          stage_name: 'ANALYSIS',
          completed_at: null,
          stage_metadata: { status: 'PENDING' }
        }
      ];

      (prisma.processing_stages.findMany as any).mockResolvedValue(mockStages);
      (prisma.processing_stages.update as any).mockResolvedValue(undefined);

      await CancellationService.handleBackgroundJobCancellation('doc-123');

      expect(prisma.processing_stages.update).toHaveBeenCalledTimes(2);
      expect(prisma.processing_stages.update).toHaveBeenCalledWith({
        where: {
          document_id: 'doc-123',
          stage_name: 'EMBEDDING'
        },
        data: {
          completed_at: expect.any(Date),
          error_message: 'Processing cancelled by user',
          stage_metadata: expect.objectContaining({
            cancelled: true
          })
        }
      });
    });

    it('should handle errors gracefully', async () => {
      (prisma.processing_stages.findMany as any).mockRejectedValue(new Error('Database error'));

      await expect(
        CancellationService.handleBackgroundJobCancellation('doc-123')
      ).rejects.toThrow('Database error');
    });
  });
});