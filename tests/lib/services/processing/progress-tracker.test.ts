import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProgressTrackerService } from '@/lib/services/processing/progress-tracker';
import { prisma } from '@/lib/prisma';

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    documents: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    processing_stages: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn()
    }
  }
}));

// Mock time estimator
vi.mock('@/lib/services/processing/time-estimator', () => ({
  TimeEstimatorService: {
    estimateProcessingTime: vi.fn().mockResolvedValue({
      estimatedSeconds: 300,
      confidence: 0.85,
      breakdown: {
        PARSING: { seconds: 60, confidence: 0.9 },
        EMBEDDING: { seconds: 120, confidence: 0.8 },
        ANALYSIS: { seconds: 120, confidence: 0.8 }
      }
    })
  }
}));

// Mock real-time service
vi.mock('@/lib/services/processing/real-time-progress', () => ({
  realTimeProgressService: {
    broadcastProgressUpdate: vi.fn()
  }
}));

describe('ProgressTrackerService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initializeProgress', () => {
    it('should initialize progress with all stages', async () => {
      const mockDocument = {
        id: 'doc-123',
        user_id: 'user-123',
        file_size_mb: 2.5,
        file_type: 'PDF'
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (prisma.$executeRaw as any).mockResolvedValue(undefined);

      const result = await ProgressTrackerService.initializeProgress('doc-123', 'user-123');

      expect(result).toBeDefined();
      expect(result.document_id).toBe('doc-123');
      expect(result.current_stage).toBe('PARSING');
      expect(result.overall_progress_percent).toBe(0);
      expect(result.stages).toHaveLength(3);
      expect(result.stages[0].stage_name).toBe('PARSING');
      expect(result.stages[1].stage_name).toBe('EMBEDDING');
      expect(result.stages[2].stage_name).toBe('ANALYSIS');
    });

    it('should handle document not found', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      await expect(
        ProgressTrackerService.initializeProgress('invalid-doc', 'user-123')
      ).rejects.toThrow('Document not found');
    });

    it('should handle unauthorized access', async () => {
      const mockDocument = {
        id: 'doc-123',
        user_id: 'other-user',
        file_size_mb: 2.5,
        file_type: 'PDF'
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);

      await expect(
        ProgressTrackerService.initializeProgress('doc-123', 'user-123')
      ).rejects.toThrow('Document not found');
    });
  });

  describe('updateStageProgress', () => {
    it('should update stage progress and broadcast update', async () => {
      const mockStages = [
        {
          document_id: 'doc-123',
          stage_name: 'PARSING',
          progress_percent: 50,
          stage_order: 1
        },
        {
          document_id: 'doc-123',
          stage_name: 'EMBEDDING',
          progress_percent: 0,
          stage_order: 2
        },
        {
          document_id: 'doc-123',
          stage_name: 'ANALYSIS',
          progress_percent: 0,
          stage_order: 3
        }
      ];

      (prisma.processing_stages.findMany as any).mockResolvedValue(mockStages);
      (prisma.processing_stages.upsert as any).mockResolvedValue(undefined);
      (prisma.documents.update as any).mockResolvedValue(undefined);

      await ProgressTrackerService.updateStageProgress({
        documentId: 'doc-123',
        stageName: 'PARSING',
        progressPercent: 75,
        stageMetadata: { status: 'IN_PROGRESS' }
      });

      expect(prisma.processing_stages.upsert).toHaveBeenCalledWith({
        where: {
          document_id_stage_name: {
            document_id: 'doc-123',
            stage_name: 'PARSING'
          }
        },
        create: expect.objectContaining({
          document_id: 'doc-123',
          stage_name: 'PARSING',
          progress_percent: 75
        }),
        update: expect.objectContaining({
          progress_percent: 75
        })
      });

      expect(prisma.documents.update).toHaveBeenCalledWith({
        where: { id: 'doc-123' },
        data: expect.objectContaining({
          processing_stage: 'PARSING',
          stage_progress_percent: 75
        })
      });
    });

    it('should clamp progress between 0 and 100', async () => {
      (prisma.processing_stages.findMany as any).mockResolvedValue([]);
      (prisma.processing_stages.upsert as any).mockResolvedValue(undefined);
      (prisma.documents.update as any).mockResolvedValue(undefined);

      await ProgressTrackerService.updateStageProgress({
        documentId: 'doc-123',
        stageName: 'PARSING',
        progressPercent: 150 // Should be clamped to 100
      });

      expect(prisma.processing_stages.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            progress_percent: 100
          }),
          update: expect.objectContaining({
            progress_percent: 100
          })
        })
      );
    });
  });

  describe('transitionToNextStage', () => {
    it('should transition from PARSING to EMBEDDING', async () => {
      const result = await ProgressTrackerService.transitionToNextStage('doc-123', 'PARSING');
      expect(result).toBe('EMBEDDING');
    });

    it('should transition from EMBEDDING to ANALYSIS', async () => {
      const result = await ProgressTrackerService.transitionToNextStage('doc-123', 'EMBEDDING');
      expect(result).toBe('ANALYSIS');
    });

    it('should mark as COMPLETED after ANALYSIS', async () => {
      const result = await ProgressTrackerService.transitionToNextStage('doc-123', 'ANALYSIS');
      expect(result).toBe('COMPLETED');
    });

    it('should handle unknown stages', async () => {
      const result = await ProgressTrackerService.transitionToNextStage('doc-123', 'UNKNOWN' as any);
      expect(result).toBe('COMPLETED');
    });
  });

  describe('getProcessingProgress', () => {
    it('should return complete progress information', async () => {
      const mockDocument = {
        id: 'doc-123',
        user_id: 'user-123',
        processing_stage: 'EMBEDDING',
        stage_progress_percent: 60,
        estimated_completion_time: new Date(),
        processing_errors: ['Error 1'],
        cancellation_requested: false
      };

      const mockStages = [
        {
          document_id: 'doc-123',
          stage_name: 'PARSING',
          progress_percent: 100,
          started_at: new Date(),
          completed_at: new Date(),
          stage_metadata: { status: 'COMPLETED' },
          error_message: null
        },
        {
          document_id: 'doc-123',
          stage_name: 'EMBEDDING',
          progress_percent: 60,
          started_at: new Date(),
          completed_at: null,
          stage_metadata: { status: 'IN_PROGRESS' },
          error_message: null
        }
      ];

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (prisma.processing_stages.findMany as any).mockResolvedValue(mockStages);

      const result = await ProgressTrackerService.getProcessingProgress('doc-123');

      expect(result).toBeDefined();
      expect(result!.document_id).toBe('doc-123');
      expect(result!.current_stage).toBe('EMBEDDING');
      expect(result!.overall_progress_percent).toBe(53); // Calculated from stages
      expect(result!.stages).toHaveLength(2);
      expect(result!.can_cancel).toBe(true);
    });

    it('should return null for non-existent document', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      const result = await ProgressTrackerService.getProcessingProgress('invalid-doc');
      expect(result).toBeNull();
    });
  });

  describe('calculateOverallProgress', () => {
    it('should calculate correct overall progress', () => {
      const stages = [
        { stage_name: 'PARSING', progress_percent: 100 },
        { stage_name: 'EMBEDDING', progress_percent: 50 },
        { stage_name: 'ANALYSIS', progress_percent: 0 }
      ];

      const result = ProgressTrackerService.calculateOverallProgress(stages as any);
      expect(result).toBe(50); // (100 + 50 + 0) / 3 = 50
    });

    it('should handle empty stages array', () => {
      const result = ProgressTrackerService.calculateOverallProgress([]);
      expect(result).toBe(0);
    });
  });

  describe('canCancelProcessing', () => {
    it('should allow cancellation during processing', () => {
      const result = ProgressTrackerService.canCancelProcessing(
        'PROCESSING',
        50,
        false
      );
      expect(result).toBe(true);
    });

    it('should not allow cancellation when already requested', () => {
      const result = ProgressTrackerService.canCancelProcessing(
        'PROCESSING',
        50,
        true
      );
      expect(result).toBe(false);
    });

    it('should not allow cancellation when completed', () => {
      const result = ProgressTrackerService.canCancelProcessing(
        'COMPLETED',
        100,
        false
      );
      expect(result).toBe(false);
    });

    it('should not allow cancellation when failed', () => {
      const result = ProgressTrackerService.canCancelProcessing(
        'FAILED',
        25,
        false
      );
      expect(result).toBe(false);
    });
  });
});