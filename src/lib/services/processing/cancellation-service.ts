import { prisma } from '@/lib/prisma';
import { ProcessingStageType } from '@/types/processing-progress';

export interface CancellationRequest {
  documentId: string;
  userId: string;
  reason?: string;
  stage: ProcessingStageType;
  progress: number;
  requestedAt: Date;
  force?: boolean; // Override safety checks
}

export interface CancellationResult {
  success: boolean;
  immediateStop: boolean; // Whether processing stopped immediately
  cleanupRequired: boolean;
  estimatedCleanupTime: number; // seconds
  refundEligible: boolean;
  message: string;
}

export class CancellationService {
  // Request cancellation of document processing
  static async requestCancellation(request: CancellationRequest): Promise<CancellationResult> {
    const { documentId, userId, reason, stage, progress, force } = request;

    // Verify document ownership and current state
    const document = await prisma.documents.findFirst({
      where: {
        id: documentId,
        user_id: userId
      },
      select: {
        processing_status: true,
        processing_stage: true,
        stage_progress_percent: true,
        processing_started_at: true,
        file_size_mb: true,
        cancellation_requested: true
      }
    });

    if (!document) {
      return {
        success: false,
        immediateStop: false,
        cleanupRequired: false,
        estimatedCleanupTime: 0,
        refundEligible: false,
        message: 'Document not found or access denied'
      };
    }

    if (document.processing_status !== 'PROCESSING') {
      return {
        success: false,
        immediateStop: false,
        cleanupRequired: false,
        estimatedCleanupTime: 0,
        refundEligible: false,
        message: `Cannot cancel: document is ${document.processing_status.toLowerCase()}`
      };
    }

    if (document.cancellation_requested && !force) {
      return {
        success: false,
        immediateStop: false,
        cleanupRequired: false,
        estimatedCleanupTime: 0,
        refundEligible: false,
        message: 'Cancellation already requested'
      };
    }

    // Determine cancellation strategy based on stage and progress
    const strategy = this.determineCancellationStrategy(stage, progress);
    
    // Mark document for cancellation
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        cancellation_requested: true,
        last_heartbeat: new Date()
      }
    });

    // Record cancellation request
    await this.recordCancellationRequest(request);

    let cleanupTime = 0;
    let refundEligible = false;

    // Execute cancellation based on strategy
    if (strategy.immediateStop) {
      await this.executeImmediateCancellation(documentId);
      cleanupTime = await this.estimateCleanupTime(documentId, stage);
    } else {
      await this.executeGracefulCancellation(documentId, stage);
      cleanupTime = strategy.gracefulTimeoutSeconds;
    }

    // Determine refund eligibility
    refundEligible = this.isRefundEligible(progress, document.processing_started_at);

    // Broadcast cancellation event
    await this.broadcastCancellation(documentId, userId, reason);

    return {
      success: true,
      immediateStop: strategy.immediateStop,
      cleanupRequired: strategy.cleanupRequired,
      estimatedCleanupTime: cleanupTime,
      refundEligible,
      message: strategy.message
    };
  }

  // Handle background job cancellation
  static async handleBackgroundJobCancellation(documentId: string): Promise<void> {
    try {
      // Get current processing state
      const currentStages = await prisma.processing_stages.findMany({
        where: {
          document_id: documentId,
          completed_at: null // Still in progress
        },
        orderBy: { stage_order: 'asc' }
      });

      for (const stage of currentStages) {
        // Mark stage as cancelled
        await prisma.processing_stages.update({
          where: {
            document_id: documentId,
            stage_name: stage.stage_name
          },
          data: {
            completed_at: new Date(),
            error_message: 'Processing cancelled by user',
            stage_metadata: {
              ...stage.stage_metadata,
              cancelled: true,
              cancelled_at: new Date().toISOString()
            }
          }
        });
      }

      // Stop any running background jobs
      await this.stopBackgroundJobs(documentId);

      // Clean up partial results
      await this.cleanupPartialResults(documentId);

    } catch (error) {
      console.error('Error handling background job cancellation:', error);
      throw error;
    }
  }

  // Get cancellation status and cleanup progress
  static async getCancellationStatus(documentId: string): Promise<{
    status: 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
    progress: number;
    estimatedTimeRemaining: number;
    cleanupTasks: Array<{
      task: string;
      status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
      startedAt?: Date;
      completedAt?: Date;
    }>;
  }> {
    const document = await prisma.documents.findUnique({
      where: { id: documentId },
      select: {
        processing_status: true,
        cancellation_requested: true,
        updated_at: true
      }
    });

    if (!document) {
      throw new Error('Document not found');
    }

    // Check cleanup tasks status
    const cleanupTasks = await this.getCleanupTasksStatus(documentId);
    const completedTasks = cleanupTasks.filter(t => t.status === 'COMPLETED').length;
    const progress = cleanupTasks.length > 0 
      ? Math.round((completedTasks / cleanupTasks.length) * 100) 
      : 100;

    let status: 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
    if (document.processing_status === 'CANCELLED') {
      status = 'COMPLETED';
    } else if (document.processing_status === 'FAILED') {
      status = 'FAILED';
    } else if (document.cancellation_requested) {
      status = progress === 100 ? 'COMPLETED' : 'IN_PROGRESS';
    } else {
      status = 'REQUESTED';
    }

    const remainingTasks = cleanupTasks.filter(t => t.status !== 'COMPLETED').length;
    const estimatedTimeRemaining = remainingTasks * 2; // 2 seconds per cleanup task

    return {
      status,
      progress,
      estimatedTimeRemaining,
      cleanupTasks
    };
  }

  // Check if cancellation is safe at current stage
  static isSafeToCancelAt(stage: ProcessingStageType, progress: number): {
    safe: boolean;
    reason?: string;
    consequences: string[];
  } {
    const consequences: string[] = [];
    let safe = true;
    let reason: string | undefined;

    // Stage-specific safety checks
    switch (stage) {
      case 'PARSING':
        if (progress > 80) {
          safe = false;
          reason = 'Parsing is almost complete - cancelling now would waste progress';
          consequences.push('Will need to re-parse entire document');
        }
        consequences.push('Extracted text will be lost');
        break;
        
      case 'EMBEDDING':
        if (progress > 70) {
          safe = false;
          reason = 'Embedding generation is almost complete';
          consequences.push('Generated embeddings will be lost');
          consequences.push('Will need to regenerate all embeddings');
        } else if (progress > 30) {
          consequences.push('Partial embeddings will be lost');
        }
        break;
        
      case 'ANALYSIS':
        if (progress > 60) {
          safe = false;
          reason = 'Content analysis is nearly finished';
        }
        consequences.push('Quality analysis results will be lost');
        break;
    }

    // General progress-based safety
    if (progress > 90) {
      safe = false;
      reason = reason || 'Processing is almost complete - consider waiting';
    }

    return { safe, reason, consequences };
  }

  // Determine the best cancellation strategy
  private static determineCancellationStrategy(stage: ProcessingStageType, progress: number): {
    immediateStop: boolean;
    gracefulTimeoutSeconds: number;
    cleanupRequired: boolean;
    message: string;
  } {
    // Always allow immediate stop for parsing stage
    if (stage === 'PARSING') {
      return {
        immediateStop: true,
        gracefulTimeoutSeconds: 0,
        cleanupRequired: true,
        message: 'Processing stopped immediately. Cleaning up partial results.'
      };
    }

    // For embedding stage, try graceful stop if progress is high
    if (stage === 'EMBEDDING' && progress > 50) {
      return {
        immediateStop: false,
        gracefulTimeoutSeconds: 30,
        cleanupRequired: true,
        message: 'Attempting graceful stop. This may take a moment to complete current embeddings.'
      };
    }

    // For analysis stage, always try graceful
    if (stage === 'ANALYSIS') {
      return {
        immediateStop: false,
        gracefulTimeoutSeconds: 15,
        cleanupRequired: false,
        message: 'Stopping analysis after current batch completes.'
      };
    }

    // Default to immediate stop
    return {
      immediateStop: true,
      gracefulTimeoutSeconds: 0,
      cleanupRequired: true,
      message: 'Processing stopped immediately.'
    };
  }

  // Execute immediate cancellation
  private static async executeImmediateCancellation(documentId: string): Promise<void> {
    // Set processing status to cancelled
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_status: 'CANCELLED',
        processing_completed_at: new Date(),
        last_heartbeat: new Date()
      }
    });

    // Mark all incomplete stages as cancelled
    await prisma.processing_stages.updateMany({
      where: {
        document_id: documentId,
        completed_at: null
      },
      data: {
        completed_at: new Date(),
        error_message: 'Cancelled by user'
      }
    });
  }

  // Execute graceful cancellation
  private static async executeGracefulCancellation(documentId: string, stage: ProcessingStageType): Promise<void> {
    // Signal graceful stop - background workers should check this flag
    await prisma.processing_stages.updateMany({
      where: {
        document_id: documentId,
        stage_name: stage,
        completed_at: null
      },
      data: {
        stage_metadata: prisma.$raw`
          jsonb_set(
            COALESCE(stage_metadata, '{}'),
            '{graceful_stop_requested}',
            'true'
          )
        `
      }
    });
  }

  // Record cancellation request for analytics
  private static async recordCancellationRequest(request: CancellationRequest): Promise<void> {
    await prisma.$executeRaw`
      INSERT INTO processing_history (
        document_id, user_id, total_processing_time_ms, error_occurrences,
        completion_status, created_at, completed_at
      ) VALUES (
        ${request.documentId}, ${request.userId}, 0, 0,
        'CANCELLED', ${request.requestedAt}, ${request.requestedAt}
      )
    `;

    // Also log as a special type of error for analytics
    const cancelError = {
      documentId: request.documentId,
      userId: request.userId,
      stage_name: request.stage,
      error_code: 'USER_CANCELLED',
      error_message: request.reason || 'User requested cancellation',
      error_context: JSON.stringify({
        stage: request.stage,
        progress: request.progress,
        reason: request.reason
      }),
      occurrence_count: 1,
      first_occurred: request.requestedAt,
      last_occurred: request.requestedAt,
      severity: 'LOW' as const,
      is_retryable: false
    };

    await prisma.processing_errors.upsert({
      where: {
        document_id_stage_name_error_code: {
          document_id: request.documentId,
          stage_name: request.stage,
          error_code: 'USER_CANCELLED'
        }
      },
      create: cancelError,
      update: {
        occurrence_count: { increment: 1 },
        last_occurred: request.requestedAt
      }
    });
  }

  // Estimate cleanup time based on stage and partial results
  private static async estimateCleanupTime(documentId: string, stage: ProcessingStageType): Promise<number> {
    // Check what needs to be cleaned up
    const cleanupTasks = [];

    // Check for partial content chunks
    const chunkCount = await prisma.content_chunks.count({
      where: { 
        source_type: 'UPLOADED_DOCUMENT',
        document_id: documentId
      }
    });

    if (chunkCount > 0) {
      cleanupTasks.push('delete_content_chunks');
    }

    // Check for temporary files or processing artifacts
    // This would depend on your specific processing pipeline
    cleanupTasks.push('cleanup_temp_files');

    // Each cleanup task takes approximately 1-2 seconds
    return cleanupTasks.length * 1.5;
  }

  // Check refund eligibility based on progress and time
  private static isRefundEligible(progress: number, startedAt: Date | null): boolean {
    if (!startedAt) return true;

    const processingTimeMinutes = (Date.now() - startedAt.getTime()) / (1000 * 60);
    
    // Refund if processing hasn't made significant progress or hasn't run long
    return progress < 25 || processingTimeMinutes < 2;
  }

  // Stop background jobs (implementation depends on job system)
  private static async stopBackgroundJobs(documentId: string): Promise<void> {
    // This would interface with your job queue system (BullMQ, etc.)
    console.log(`Stopping background jobs for document ${documentId}`);
    // Implementation would depend on your specific job system
  }

  // Clean up partial results
  private static async cleanupPartialResults(documentId: string): Promise<void> {
    // Delete partial content chunks
    await prisma.content_chunks.deleteMany({
      where: {
        source_type: 'UPLOADED_DOCUMENT', 
        document_id: documentId
      }
    });

    // Clean up any temporary processing files
    // This would depend on your file storage implementation
    console.log(`Cleaned up partial results for document ${documentId}`);
  }

  // Get cleanup tasks status
  private static async getCleanupTasksStatus(documentId: string): Promise<Array<{
    task: string;
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
    startedAt?: Date;
    completedAt?: Date;
  }>> {
    // This would track actual cleanup task progress
    // For now, return a simple status based on document state
    const document = await prisma.documents.findUnique({
      where: { id: documentId },
      select: { processing_status: true }
    });

    if (!document) return [];

    return [
      {
        task: 'Stop background processing',
        status: document.processing_status === 'CANCELLED' ? 'COMPLETED' : 'IN_PROGRESS'
      },
      {
        task: 'Clean up partial results', 
        status: document.processing_status === 'CANCELLED' ? 'COMPLETED' : 'PENDING'
      },
      {
        task: 'Update document status',
        status: document.processing_status === 'CANCELLED' ? 'COMPLETED' : 'PENDING'
      }
    ];
  }

  // Broadcast cancellation event
  private static async broadcastCancellation(documentId: string, userId: string, reason?: string): Promise<void> {
    // This would integrate with your real-time service
    const { realTimeProgressService } = await import('./real-time-progress');
    
    await realTimeProgressService.broadcastProgressUpdate(documentId, {
      type: 'PROCESSING_CANCELLED',
      reason: reason || 'User requested cancellation',
      timestamp: new Date().toISOString()
    });
  }
}