import { prisma } from '@/lib/prisma';
import { ProgressTrackerService } from './progress-tracker';
import { ProcessingStageUpdate, DEFAULT_STAGE_CONFIG, type ProcessingStageType } from '@/types/processing-progress';
import { StageError, ProgressNotification, StageMetrics } from '@/types/stage-management';
import { ErrorHandlerService } from './error-handler';

export class StageManagerService {
  static async startProcessingStage(
    documentId: string, 
    stageName: ProcessingStageType, 
    metadata?: Record<string, any>
  ): Promise<void> {
    const notification: ProgressNotification = {
      type: 'STAGE_START',
      documentId,
      stageName,
      message: `Starting ${stageName.toLowerCase()} stage`
    };

    await this.sendNotification(notification);
    
    await ProgressTrackerService.updateStageProgress({
      documentId,
      stageName,
      progressPercent: 0,
      stageMetadata: {
        ...metadata,
        started_at: new Date().toISOString(),
        status: 'STARTING'
      }
    });
  }

  static async updateStageProgress(
    documentId: string, 
    stageName: ProcessingStageType, 
    progressPercent: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    const clampedProgress = Math.max(0, Math.min(100, progressPercent));
    
    const notification: ProgressNotification = {
      type: 'STAGE_PROGRESS',
      documentId,
      stageName,
      progress: clampedProgress,
      estimatedTimeRemaining: await this.calculateRemainingTime(documentId, stageName, clampedProgress)
    };

    await this.sendNotification(notification);

    await ProgressTrackerService.updateStageProgress({
      documentId,
      stageName,
      progressPercent: clampedProgress,
      stageMetadata: {
        ...metadata,
        last_updated: new Date().toISOString(),
        status: clampedProgress >= 100 ? 'COMPLETED' : 'IN_PROGRESS'
      }
    });

    // Auto-transition to next stage when current stage completes
    if (clampedProgress >= 100) {
      await this.completeStage(documentId, stageName);
    }
  }

  static async completeStage(documentId: string, stageName: ProcessingStageType): Promise<void> {
    const notification: ProgressNotification = {
      type: 'STAGE_COMPLETE',
      documentId,
      stageName,
      message: `${stageName.toLowerCase()} stage completed successfully`
    };

    await this.sendNotification(notification);

    // Transition to next stage
    const nextStage = await ProgressTrackerService.transitionToNextStage(documentId, stageName);
    
    if (nextStage && nextStage !== 'COMPLETED') {
      await this.startProcessingStage(documentId, nextStage as ProcessingStageType);
    } else if (nextStage === 'COMPLETED') {
      await this.completeAllProcessing(documentId);
    }
  }

  static async handleStageError(
    documentId: string, 
    stageName: ProcessingStageType, 
    error: StageError,
    context?: Record<string, any>
  ): Promise<void> {
    // Categorize and enrich the error
    const processingError = ErrorHandlerService.categorizeError(
      { message: error.error_message, name: error.error_code },
      stageName,
      { 
        documentId, 
        ...context,
        ...error.error_context 
      }
    );

    // Log error for analytics and monitoring
    await ErrorHandlerService.logError(processingError);

    // Get recovery suggestions
    const recovery = ErrorHandlerService.getRecoverySuggestions(processingError);

    const notification: ProgressNotification = {
      type: 'STAGE_ERROR',
      documentId,
      stageName,
      error: {
        ...error,
        recovery_suggestion: recovery.suggestions[0]
      },
      message: `${processingError.category?.title || 'Processing Error'}: ${error.error_message}`
    };

    await this.sendNotification(notification);

    await ProgressTrackerService.updateStageProgress({
      documentId,
      stageName,
      progressPercent: 0, // Reset progress on error
      errorMessage: error.error_message,
      stageMetadata: {
        error_code: error.error_code,
        error_context: error.error_context,
        error_timestamp: error.timestamp.toISOString(),
        recovery_suggestion: recovery.suggestions[0],
        can_retry: recovery.canRetry,
        retry_delay: recovery.retryDelay,
        escalation_required: recovery.escalationRequired,
        status: 'ERROR'
      }
    });

    // Update document with error state
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_status: recovery.canRetry ? 'PROCESSING' : 'FAILED',
        error_message: `${processingError.category?.title || 'Error'}: ${error.error_message}`,
        last_heartbeat: new Date()
      }
    });

    // Auto-retry if appropriate
    if (recovery.canRetry && processingError.occurrenceCount < 3) {
      setTimeout(async () => {
        try {
          await this.retryStage(documentId, stageName);
        } catch (retryError) {
          console.error('Auto-retry failed:', retryError);
        }
      }, recovery.retryDelay);
    }
  }

  static async retryStage(documentId: string, stageName: ProcessingStageType): Promise<boolean> {
    try {
      // Reset stage progress
      await prisma.$executeRaw`
        UPDATE processing_stages 
        SET 
          progress_percent = 0,
          error_message = NULL,
          completed_at = NULL,
          started_at = ${new Date()},
          stage_metadata = jsonb_set(
            COALESCE(stage_metadata, '{}'),
            '{retry_count}',
            (COALESCE(stage_metadata->>'retry_count', '0')::int + 1)::text::jsonb
          )
        WHERE document_id = ${documentId} AND stage_name = ${stageName}
      `;

      // Reset document status
      await prisma.documents.update({
        where: { id: documentId },
        data: {
          processing_status: 'PROCESSING',
          error_message: null,
          processing_stage: stageName,
          last_heartbeat: new Date()
        }
      });

      await this.startProcessingStage(documentId, stageName, { retrying: true });
      return true;
    } catch (error) {
      console.error('Failed to retry stage:', error);
      return false;
    }
  }

  static async getStageMetrics(stageName: ProcessingStageType): Promise<StageMetrics | null> {
    const metrics = await db.$queryRaw<any[]>`
      SELECT 
        stage_name,
        AVG(EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) as average_duration_ms,
        COUNT(CASE WHEN error_message IS NULL THEN 1 END)::float / COUNT(*) as success_rate,
        array_agg(DISTINCT error_message) FILTER (WHERE error_message IS NOT NULL) as error_patterns,
        MAX(started_at) as last_updated
      FROM processing_stages 
      WHERE stage_name = ${stageName} 
        AND completed_at IS NOT NULL
        AND started_at > NOW() - INTERVAL '30 days'
      GROUP BY stage_name
    `;

    if (metrics.length === 0) return null;

    const metric = metrics[0];
    return {
      stage_name: metric.stage_name,
      average_duration_ms: Math.round(metric.average_duration_ms || 0),
      success_rate: Math.round((metric.success_rate || 0) * 100) / 100,
      error_patterns: metric.error_patterns || [],
      last_updated: metric.last_updated
    };
  }

  static async getActiveStages(userId: string): Promise<any[]> {
    return await db.$queryRaw`
      SELECT 
        d.id as document_id,
        d.filename,
        d.processing_stage,
        d.stage_progress_percent,
        d.estimated_completion_time,
        d.last_heartbeat,
        ps.stage_name,
        ps.progress_percent as stage_progress,
        ps.started_at as stage_started_at
      FROM documents d
      JOIN processing_stages ps ON d.id = ps.document_id
      WHERE d.user_id = ${userId} 
        AND d.processing_status = 'PROCESSING'
        AND d.processing_stage = ps.stage_name
      ORDER BY d.created_at DESC
    `;
  }

  private static async completeAllProcessing(documentId: string): Promise<void> {
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_status: 'COMPLETED',
        processing_stage: 'COMPLETED',
        processing_completed_at: new Date(),
        last_heartbeat: new Date()
      }
    });

    // Record processing history
    await this.recordProcessingHistory(documentId);

    const notification: ProgressNotification = {
      type: 'STAGE_COMPLETE',
      documentId,
      stageName: 'COMPLETED',
      message: 'Document processing completed successfully'
    };

    await this.sendNotification(notification);
  }

  private static async calculateRemainingTime(
    documentId: string, 
    currentStage: ProcessingStageType, 
    currentProgress: number
  ): Promise<number> {
    if (currentProgress >= 100) return 0;

    const stageConfig = DEFAULT_STAGE_CONFIG.find(s => s.name === currentStage);
    if (!stageConfig) return 0;

    // Get estimated time for current stage
    const stageData = await db.$queryRaw<{ estimated_duration_seconds: number }[]>`
      SELECT estimated_duration_seconds 
      FROM processing_stages 
      WHERE document_id = ${documentId} AND stage_name = ${currentStage}
    `;

    if (stageData.length === 0) return 0;

    const stageEstimate = stageData[0].estimated_duration_seconds;
    const stageRemaining = stageEstimate * (100 - currentProgress) / 100;

    // Add estimates for remaining stages
    const remainingStages = DEFAULT_STAGE_CONFIG.filter(s => s.order > stageConfig.order);
    const remainingStagesTime = await db.$queryRaw<{ total_time: number }[]>`
      SELECT COALESCE(SUM(estimated_duration_seconds), 0) as total_time
      FROM processing_stages 
      WHERE document_id = ${documentId} 
        AND stage_name IN (${remainingStages.map(s => s.name).join(',')})
    `;

    const totalRemaining = stageRemaining + (remainingStagesTime[0]?.total_time || 0);
    return Math.round(totalRemaining);
  }

  private static async recordProcessingHistory(documentId: string): Promise<void> {
    const stages = await db.$queryRaw<any[]>`
      SELECT 
        stage_name,
        EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000 as duration_ms,
        CASE WHEN error_message IS NULL THEN 1 ELSE 0 END as success
      FROM processing_stages 
      WHERE document_id = ${documentId}
      ORDER BY stage_order
    `;

    const totalTime = stages.reduce((sum, s) => sum + (s.duration_ms || 0), 0);
    const errorCount = stages.filter(s => s.success === 0).length;

    await prisma.$executeRaw`
      INSERT INTO processing_history (
        document_id, total_processing_time_ms, error_occurrences, 
        completion_status, created_at, completed_at
      ) VALUES (
        ${documentId}, ${totalTime}, ${errorCount}, 
        'COMPLETED', NOW(), NOW()
      )
    `;
  }

  private static async sendNotification(notification: ProgressNotification): Promise<void> {
    const { realTimeProgressService } = await import('./real-time-progress');
    
    if (notification.error) {
      await realTimeProgressService.broadcastError(notification.documentId, notification.error);
    } else {
      await realTimeProgressService.broadcastProgressUpdate(notification.documentId, {
        type: notification.type,
        stage: notification.stageName,
        progress: notification.progress,
        message: notification.message,
        estimatedTimeRemaining: notification.estimatedTimeRemaining,
      });
    }
  }
}