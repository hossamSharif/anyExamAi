import { describe, it, expect, beforeEach, vi } from 'vitest';
import { progressRouter } from '@/lib/trpc/routers/progress';
import { TRPCError } from '@trpc/server';
import { prisma } from '@/lib/prisma';
import { ProgressTrackerService } from '@/lib/services/processing/progress-tracker';
import { CancellationService } from '@/lib/services/processing/cancellation-service';
import { TimeEstimatorService } from '@/lib/services/processing/time-estimator';
import { ErrorHandlerService } from '@/lib/services/processing/error-handler';

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    documents: {
      findFirst: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn()
    },
    processing_errors: {
      findMany: vi.fn(),
      update: vi.fn()
    },
    $queryRaw: vi.fn()
  }
}));

// Mock services
vi.mock('@/lib/services/processing/progress-tracker');
vi.mock('@/lib/services/processing/cancellation-service');
vi.mock('@/lib/services/processing/time-estimator');
vi.mock('@/lib/services/processing/error-handler');

// Mock progress event emitter
vi.mock('@/lib/trpc/routers/progress', async () => {
  const actual = await vi.importActual('@/lib/trpc/routers/progress');
  return {
    ...actual,
    progressEventEmitter: {
      emit: vi.fn(),
      on: vi.fn(),
      off: vi.fn()
    }
  };
});

// Helper to create tRPC caller
function createCaller(ctx: { userId: string }) {
  return progressRouter.createCaller(ctx);
}

describe('Progress Router', () => {
  const mockUserId = 'user-123';
  const mockDocumentId = 'doc-123';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getProcessingProgress', () => {
    it('should return progress for valid document', async () => {
      const mockDocument = {
        id: mockDocumentId,
        user_id: mockUserId
      };

      const mockProgress = {
        document_id: mockDocumentId,
        current_stage: 'EMBEDDING',
        overall_progress_percent: 60,
        stages: []
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (ProgressTrackerService.getProcessingProgress as any).mockResolvedValue(mockProgress);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.getProcessingProgress(mockDocumentId);

      expect(result).toEqual(mockProgress);
      expect(prisma.documents.findFirst).toHaveBeenCalledWith({
        where: { id: mockDocumentId, user_id: mockUserId }
      });
    });

    it('should throw NOT_FOUND for non-existent document', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      const caller = createCaller({ userId: mockUserId });

      await expect(
        caller.getProcessingProgress(mockDocumentId)
      ).rejects.toThrow(TRPCError);
    });

    it('should throw NOT_FOUND when progress not found', async () => {
      const mockDocument = {
        id: mockDocumentId,
        user_id: mockUserId
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (ProgressTrackerService.getProcessingProgress as any).mockResolvedValue(null);

      const caller = createCaller({ userId: mockUserId });

      await expect(
        caller.getProcessingProgress(mockDocumentId)
      ).rejects.toThrow(TRPCError);
    });
  });

  describe('cancelProcessing', () => {
    it('should successfully cancel processing', async () => {
      const mockDocument = {
        processing_status: 'PROCESSING',
        processing_stage: 'EMBEDDING',
        stage_progress_percent: 50,
        processing_started_at: new Date()
      };

      const mockCancellationResult = {
        success: true,
        immediateStop: true,
        cleanupRequired: true,
        estimatedCleanupTime: 5,
        refundEligible: true,
        message: 'Processing cancelled successfully'
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (CancellationService.requestCancellation as any).mockResolvedValue(mockCancellationResult);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.cancelProcessing({
        documentId: mockDocumentId,
        reason: 'Taking too long'
      });

      expect(result).toEqual(mockCancellationResult);
      expect(CancellationService.requestCancellation).toHaveBeenCalledWith({
        documentId: mockDocumentId,
        userId: mockUserId,
        reason: 'Taking too long',
        stage: 'EMBEDDING',
        progress: 50,
        requestedAt: expect.any(Date),
        force: false
      });
    });

    it('should throw NOT_FOUND for non-existent document', async () => {
      (prisma.documents.findFirst as any).mockResolvedValue(null);

      const caller = createCaller({ userId: mockUserId });

      await expect(
        caller.cancelProcessing({
          documentId: mockDocumentId,
          reason: 'Test'
        })
      ).rejects.toThrow(TRPCError);
    });

    it('should handle cancellation service failure', async () => {
      const mockDocument = {
        processing_status: 'PROCESSING',
        processing_stage: 'PARSING',
        stage_progress_percent: 30,
        processing_started_at: new Date()
      };

      const mockCancellationResult = {
        success: false,
        message: 'Cannot cancel at this stage'
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (CancellationService.requestCancellation as any).mockResolvedValue(mockCancellationResult);

      const caller = createCaller({ userId: mockUserId });

      await expect(
        caller.cancelProcessing({
          documentId: mockDocumentId
        })
      ).rejects.toThrow(TRPCError);
    });
  });

  describe('getEstimatedCompletionTime', () => {
    it('should return time estimation', async () => {
      const mockEstimation = {
        estimatedSeconds: 300,
        confidence: 0.85,
        breakdown: {
          PARSING: { seconds: 60, confidence: 0.9 },
          EMBEDDING: { seconds: 120, confidence: 0.8 },
          ANALYSIS: { seconds: 120, confidence: 0.8 }
        }
      };

      (TimeEstimatorService.estimateProcessingTime as any).mockResolvedValue(mockEstimation);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.getEstimatedCompletionTime({
        fileSize: 2.5,
        fileType: 'PDF',
        complexityFactors: {
          pageCount: 10
        }
      });

      expect(result).toEqual(mockEstimation);
      expect(TimeEstimatorService.estimateProcessingTime).toHaveBeenCalledWith(
        2.5,
        'PDF',
        mockUserId,
        { pageCount: 10 }
      );
    });
  });

  describe('getUserErrors', () => {
    it('should return user errors', async () => {
      const mockErrors = [
        {
          id: 'error-1',
          document_id: mockDocumentId,
          stage_name: 'PARSING',
          error_code: 'FILE_TOO_LARGE',
          error_message: 'File exceeds size limit',
          occurrence_count: 1,
          first_occurred: new Date(),
          last_occurred: new Date(),
          severity: 'MEDIUM',
          is_retryable: false,
          resolved_at: null
        }
      ];

      (prisma.processing_errors.findMany as any).mockResolvedValue(mockErrors);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.getUserErrors({
        documentId: mockDocumentId,
        limit: 10
      });

      expect(result).toHaveLength(1);
      expect(result[0].error_code).toBe('FILE_TOO_LARGE');
      expect(result[0].category).toBe('FILE_TOO_LARGE');
    });
  });

  describe('resolveError', () => {
    it('should resolve error successfully', async () => {
      const mockError = {
        id: 'error-1',
        user_id: mockUserId
      };

      (prisma.processing_errors.findFirst as any).mockResolvedValue(mockError);
      (prisma.processing_errors.update as any).mockResolvedValue(undefined);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.resolveError({
        errorId: 'error-1',
        resolution: 'Fixed by user'
      });

      expect(result).toEqual({ success: true });
      expect(prisma.processing_errors.update).toHaveBeenCalledWith({
        where: { id: 'error-1' },
        data: { resolved_at: expect.any(Date) }
      });
    });

    it('should throw NOT_FOUND for non-existent error', async () => {
      (prisma.processing_errors.findFirst as any).mockResolvedValue(null);

      const caller = createCaller({ userId: mockUserId });

      await expect(
        caller.resolveError({
          errorId: 'invalid-error'
        })
      ).rejects.toThrow(TRPCError);
    });
  });

  describe('checkCancellationSafety', () => {
    it('should return safety check results', async () => {
      const mockDocument = {
        id: mockDocumentId,
        user_id: mockUserId
      };

      const mockSafetyResult = {
        safe: false,
        reason: 'Processing is almost complete',
        consequences: ['Will lose significant progress']
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (CancellationService.isSafeToCancelAt as any).mockReturnValue(mockSafetyResult);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.checkCancellationSafety({
        documentId: mockDocumentId,
        stage: 'EMBEDDING',
        progress: 85
      });

      expect(result).toEqual(mockSafetyResult);
      expect(CancellationService.isSafeToCancelAt).toHaveBeenCalledWith('EMBEDDING', 85);
    });
  });

  describe('getCancellationStatus', () => {
    it('should return cancellation status', async () => {
      const mockDocument = {
        id: mockDocumentId,
        user_id: mockUserId
      };

      const mockStatus = {
        status: 'IN_PROGRESS' as const,
        progress: 50,
        estimatedTimeRemaining: 30,
        cleanupTasks: []
      };

      (prisma.documents.findFirst as any).mockResolvedValue(mockDocument);
      (CancellationService.getCancellationStatus as any).mockResolvedValue(mockStatus);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.getCancellationStatus(mockDocumentId);

      expect(result).toEqual(mockStatus);
    });
  });

  describe('getErrorAnalytics', () => {
    it('should return error analytics', async () => {
      const mockAnalytics = {
        totalErrors: 10,
        errorsByStage: { PARSING: 5, EMBEDDING: 3, ANALYSIS: 2 },
        errorsByCode: { FILE_TOO_LARGE: 4, PARSING_FAILED: 6 },
        retrySuccessRate: 75.5,
        topIssues: []
      };

      (ErrorHandlerService.getErrorAnalytics as any).mockResolvedValue(mockAnalytics);

      const caller = createCaller({ userId: mockUserId });
      const result = await caller.getErrorAnalytics({
        timeRange: 'day'
      });

      expect(result).toEqual(mockAnalytics);
    });
  });
});