import { z } from 'zod';
import { router, protectedProcedure } from '@/lib/trpc/init';
import { ProgressTrackerService } from '@/lib/services/processing/progress-tracker';
import { StageManagerService } from '@/lib/services/processing/stage-manager';
import { TimeEstimatorService } from '@/lib/services/processing/time-estimator';
import { ErrorHandlerService } from '@/lib/services/processing/error-handler';
import { CancellationService } from '@/lib/services/processing/cancellation-service';
import { TRPCError } from '@trpc/server';
import { observable } from '@trpc/server/observable';
import { EventEmitter } from 'events';
import { prisma } from '@/lib/prisma';

// Global event emitter for progress updates
const progressEventEmitter = new EventEmitter();

export const progressRouter = router({
  getProcessingProgress: protectedProcedure
    .input(z.string().cuid())
    .query(async ({ ctx, input: documentId }) => {
      // Verify user owns this document
      const document = await prisma.documents.findFirst({
        where: { 
          id: documentId,
          user_id: ctx.userId 
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      const progress = await ProgressTrackerService.getProcessingProgress(documentId);
      if (!progress) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Processing progress not found'
        });
      }

      return progress;
    }),

  subscribeToProgress: protectedProcedure
    .input(z.string().cuid())
    .subscription(async ({ ctx, input: documentId }) => {
      // Verify user owns this document
      const document = await prisma.documents.findFirst({
        where: { 
          id: documentId,
          user_id: ctx.userId 
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      return observable<any>((emit) => {
        const handler = (data: any) => {
          if (data.documentId === documentId) {
            emit.next(data);
          }
        };

        // Subscribe to progress updates for this document
        progressEventEmitter.on(`progress:${documentId}`, handler);
        progressEventEmitter.on('progress:*', (data) => {
          if (data.documentId === documentId) {
            handler(data);
          }
        });

        // Cleanup on unsubscribe
        return () => {
          progressEventEmitter.off(`progress:${documentId}`, handler);
        };
      });
    }),

  cancelProcessing: protectedProcedure
    .input(z.object({
      documentId: z.string().cuid(),
      reason: z.string().optional(),
      force: z.boolean().default(false)
    }))
    .mutation(async ({ ctx, input }) => {
      // Get current document state to determine stage and progress
      const document = await prisma.documents.findFirst({
        where: { 
          id: input.documentId,
          user_id: ctx.userId 
        },
        select: {
          processing_status: true,
          processing_stage: true,
          stage_progress_percent: true,
          processing_started_at: true
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      // Use CancellationService for sophisticated cancellation handling
      const result = await CancellationService.requestCancellation({
        documentId: input.documentId,
        userId: ctx.userId,
        reason: input.reason,
        stage: (document.processing_stage as any) || 'PARSING',
        progress: document.stage_progress_percent || 0,
        requestedAt: new Date(),
        force: input.force
      });

      if (!result.success) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: result.message
        });
      }

      return result;
    }),

  getProcessingHistory: protectedProcedure
    .input(z.object({
      limit: z.number().int().min(1).max(100).default(10),
      offset: z.number().int().min(0).default(0)
    }))
    .query(async ({ ctx, input }) => {
      const history = await prisma.$queryRaw<any[]>`
        SELECT 
          ph.*,
          d.filename,
          d.file_type
        FROM processing_history ph
        JOIN documents d ON ph.document_id = d.id
        WHERE ph.user_id = ${ctx.userId}
        ORDER BY ph.created_at DESC
        LIMIT ${input.limit}
        OFFSET ${input.offset}
      `;

      return history;
    }),

  getActiveProcessingJobs: protectedProcedure
    .query(async ({ ctx }) => {
      const activeJobs = await StageManagerService.getActiveStages(ctx.userId!);
      return activeJobs;
    }),

  getEstimatedCompletionTime: protectedProcedure
    .input(z.object({
      fileSize: z.number().positive(),
      fileType: z.enum(['PDF', 'DOCX', 'IMAGE', 'WEB_LINK']),
      complexityFactors: z.object({
        pageCount: z.number().optional(),
        imageCount: z.number().optional(),
        textDensity: z.number().optional(),
        languageComplexity: z.number().optional()
      }).optional()
    }))
    .query(async ({ ctx, input }) => {
      const estimation = await TimeEstimatorService.estimateProcessingTime(
        input.fileSize,
        input.fileType,
        ctx.userId,
        input.complexityFactors
      );

      return estimation;
    }),

  getEstimationAccuracy: protectedProcedure
    .query(async () => {
      return await TimeEstimatorService.analyzeEstimationAccuracy();
    }),

  getConfidenceIntervals: protectedProcedure
    .input(z.object({
      estimatedSeconds: z.number().positive(),
      fileType: z.enum(['PDF', 'DOCX', 'IMAGE', 'WEB_LINK']),
      sampleSize: z.number().int().min(0).default(0)
    }))
    .query(async ({ input }) => {
      return await TimeEstimatorService.getConfidenceIntervals(
        input.estimatedSeconds,
        input.fileType,
        input.sampleSize
      );
    }),

  retryFailedProcessing: protectedProcedure
    .input(z.string().cuid())
    .mutation(async ({ ctx, input: documentId }) => {
      // Verify user owns this document
      const document = await prisma.documents.findFirst({
        where: { 
          id: documentId,
          user_id: ctx.userId 
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      if (document.processing_status !== 'FAILED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Document is not in a failed state'
        });
      }

      // Reset document to processing state
      await prisma.documents.update({
        where: { id: documentId },
        data: {
          processing_status: 'PROCESSING',
          processing_stage: 'PARSING',
          stage_progress_percent: 0,
          processing_errors: [],
          error_message: null,
          cancellation_requested: false,
          last_heartbeat: new Date()
        }
      });

      // Retry the current stage
      const currentStage = document.processing_stage || 'PARSING';
      const success = await StageManagerService.retryStage(
        documentId, 
        currentStage as any
      );

      if (!success) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to retry processing'
        });
      }

      return { success: true };
    }),

  // Internal method for broadcasting progress updates
  broadcastProgressUpdate: protectedProcedure
    .input(z.object({
      documentId: z.string().cuid(),
      update: z.any()
    }))
    .mutation(async ({ input }) => {
      // Broadcast to all subscribers
      progressEventEmitter.emit(`progress:${input.documentId}`, {
        ...input.update,
        documentId: input.documentId,
        timestamp: new Date()
      });

      // Also emit to global progress channel
      progressEventEmitter.emit('progress:*', {
        ...input.update,
        documentId: input.documentId,
        timestamp: new Date()
      });

      return { success: true };
    }),

  // Error handling and analytics endpoints
  getErrorAnalytics: protectedProcedure
    .input(z.object({
      timeRange: z.enum(['hour', 'day', 'week']).default('day')
    }))
    .query(async ({ input }) => {
      return await ErrorHandlerService.getErrorAnalytics(input.timeRange);
    }),

  getUserErrors: protectedProcedure
    .input(z.object({
      documentId: z.string().cuid().optional(),
      limit: z.number().int().min(1).max(50).default(10)
    }))
    .query(async ({ ctx, input }) => {
      const whereClause = {
        user_id: ctx.userId,
        ...(input.documentId && { document_id: input.documentId })
      };

      const errors = await prisma.processing_errors.findMany({
        where: whereClause,
        orderBy: { last_occurred: 'desc' },
        take: input.limit,
        select: {
          id: true,
          document_id: true,
          stage_name: true,
          error_code: true,
          error_message: true,
          occurrence_count: true,
          first_occurred: true,
          last_occurred: true,
          severity: true,
          is_retryable: true,
          resolved_at: true
        }
      });

      return errors.map(error => ({
        ...error,
        // Category will be determined by the error code lookup
        category: error.error_code
      }));
    }),

  resolveError: protectedProcedure
    .input(z.object({
      errorId: z.string().cuid(),
      resolution: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      // Verify user owns this error
      const error = await prisma.processing_errors.findFirst({
        where: {
          id: input.errorId,
          user_id: ctx.userId
        }
      });

      if (!error) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Error not found'
        });
      }

      await prisma.processing_errors.update({
        where: { id: input.errorId },
        data: {
          resolved_at: new Date()
        }
      });

      return { success: true };
    }),

  // Get cancellation status and progress
  getCancellationStatus: protectedProcedure
    .input(z.string().cuid())
    .query(async ({ ctx, input: documentId }) => {
      // Verify user owns this document
      const document = await prisma.documents.findFirst({
        where: { 
          id: documentId,
          user_id: ctx.userId 
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      return await CancellationService.getCancellationStatus(documentId);
    }),

  // Check if cancellation is safe at current stage
  checkCancellationSafety: protectedProcedure
    .input(z.object({
      documentId: z.string().cuid(),
      stage: z.enum(['PARSING', 'EMBEDDING', 'ANALYSIS']),
      progress: z.number().min(0).max(100)
    }))
    .query(async ({ ctx, input }) => {
      // Verify user owns this document
      const document = await prisma.documents.findFirst({
        where: { 
          id: input.documentId,
          user_id: ctx.userId 
        }
      });

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found'
        });
      }

      return CancellationService.isSafeToCancelAt(input.stage as any, input.progress);
    })
});

// Export the event emitter for use in other services
export { progressEventEmitter };