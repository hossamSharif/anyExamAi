import { prisma } from '@/lib/prisma';
import { 
  ProcessingProgress, 
  ProcessingStage, 
  ProcessingStageUpdate,
  DEFAULT_STAGE_CONFIG,
  type ProcessingStageType 
} from '@/types/processing-progress';
import { StageTransition, ProgressNotification } from '@/types/stage-management';
import { TimeEstimatorService } from './time-estimator';

export class ProgressTrackerService {
  static async initializeProgress(documentId: string, userId: string, fileSize: number, fileType: string): Promise<ProcessingProgress> {
    // Get intelligent time estimates
    const timeEstimation = await TimeEstimatorService.estimateProcessingTime(
      fileSize,
      fileType,
      userId
    );

    const stages: ProcessingStage[] = DEFAULT_STAGE_CONFIG.map(config => {
      const stageEstimate = timeEstimation.breakdown.find(b => b.stage === config.name);
      return {
        stage_name: config.name,
        stage_order: config.order,
        progress_percent: 0,
        started_at: new Date(),
        completed_at: null,
        error_message: null,
        stage_metadata: { 
          description: config.description,
          confidence: stageEstimate?.confidence || 0.5,
          estimation_factors: timeEstimation.factors
        },
        estimated_duration_seconds: stageEstimate?.estimatedSeconds || this.estimateStageTime(config.name, fileSize, fileType)
      };
    });

    const progress: ProcessingProgress = {
      document_id: documentId,
      current_stage: 'PARSING',
      overall_progress_percent: 0,
      stages,
      estimated_completion_time: new Date(Date.now() + timeEstimation.estimatedSeconds * 1000),
      processing_errors: [],
      can_cancel: true,
      user_id: userId
    };

    // Update document with initial progress
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_stage: 'PARSING',
        stage_progress_percent: 0,
        estimated_completion_time: progress.estimated_completion_time,
        last_heartbeat: new Date(),
        cancellation_requested: false
      }
    });

    // Create processing stages records
    for (const stage of stages) {
      await prisma.$executeRaw`
        INSERT INTO processing_stages (
          document_id, stage_name, stage_order, progress_percent,
          started_at, stage_metadata, estimated_duration_seconds
        ) VALUES (
          ${documentId}, ${stage.stage_name}, ${stage.stage_order}, ${stage.progress_percent},
          ${stage.started_at}, ${JSON.stringify(stage.stage_metadata)}, ${stage.estimated_duration_seconds}
        )
        ON CONFLICT (document_id, stage_name) DO UPDATE SET
          progress_percent = EXCLUDED.progress_percent,
          stage_metadata = EXCLUDED.stage_metadata,
          estimated_duration_seconds = EXCLUDED.estimated_duration_seconds
      `;
    }

    return progress;
  }

  static async updateStageProgress(update: ProcessingStageUpdate): Promise<void> {
    const { documentId, stageName, progressPercent, stageMetadata, errorMessage } = update;
    
    // Update processing_stages table
    await prisma.$executeRaw`
      UPDATE processing_stages 
      SET 
        progress_percent = ${progressPercent},
        stage_metadata = ${JSON.stringify(stageMetadata || {})},
        error_message = ${errorMessage || null},
        completed_at = ${progressPercent >= 100 ? new Date() : null}
      WHERE document_id = ${documentId} AND stage_name = ${stageName}
    `;

    // Calculate overall progress
    const overallProgress = await this.calculateOverallProgress(documentId);
    
    // Update dynamic time estimates if significant progress has been made
    let updatedCompletionTime: Date | undefined;
    if (progressPercent > 10 && progressPercent % 25 === 0) { // Update every 25% progress
      try {
        const dynamicEstimate = await TimeEstimatorService.updateDynamicEstimate(
          documentId,
          stageName as ProcessingStageType,
          progressPercent
        );
        updatedCompletionTime = dynamicEstimate.updatedCompletionTime;
      } catch (error) {
        console.warn('Failed to update dynamic estimate:', error);
      }
    }
    
    // Update document table
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_stage: stageName as ProcessingStageType,
        stage_progress_percent: progressPercent,
        last_heartbeat: new Date(),
        processing_errors: errorMessage ? { push: errorMessage } : undefined,
        estimated_completion_time: updatedCompletionTime || undefined
      }
    });

    // Broadcast progress update
    await this.broadcastProgressUpdate(documentId, {
      current_stage: stageName,
      overall_progress_percent: overallProgress,
      stage_progress: progressPercent,
      error_message: errorMessage
    });
  }

  static async transitionToNextStage(documentId: string, currentStage: string): Promise<string | null> {
    const currentStageConfig = DEFAULT_STAGE_CONFIG.find(s => s.name === currentStage);
    if (!currentStageConfig) return null;

    const nextStageConfig = DEFAULT_STAGE_CONFIG.find(s => s.order === currentStageConfig.order + 1);
    if (!nextStageConfig) {
      // Mark as completed
      await this.markProcessingComplete(documentId);
      return 'COMPLETED';
    }

    // Update current stage as completed
    await prisma.$executeRaw`
      UPDATE processing_stages 
      SET progress_percent = 100, completed_at = ${new Date()}
      WHERE document_id = ${documentId} AND stage_name = ${currentStage}
    `;

    // Start next stage
    await prisma.$executeRaw`
      UPDATE processing_stages 
      SET started_at = ${new Date()}
      WHERE document_id = ${documentId} AND stage_name = ${nextStageConfig.name}
    `;

    // Record stage transition
    const transition: StageTransition = {
      from: currentStage,
      to: nextStageConfig.name,
      timestamp: new Date(),
      duration_ms: await this.getStageActualDuration(documentId, currentStage),
      success: true
    };

    await this.recordStageTransition(documentId, transition);

    return nextStageConfig.name;
  }

  static async getProcessingProgress(documentId: string): Promise<ProcessingProgress | null> {
    const document = await prisma.documents.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        user_id: true,
        processing_stage: true,
        stage_progress_percent: true,
        estimated_completion_time: true,
        processing_errors: true,
        cancellation_requested: true
      }
    });

    if (!document) return null;

    const stages = await prisma.$queryRaw<ProcessingStage[]>`
      SELECT 
        stage_name,
        stage_order,
        progress_percent,
        started_at,
        completed_at,
        error_message,
        stage_metadata,
        estimated_duration_seconds
      FROM processing_stages 
      WHERE document_id = ${documentId}
      ORDER BY stage_order ASC
    `;

    const overallProgress = await this.calculateOverallProgress(documentId);

    return {
      document_id: documentId,
      current_stage: document.processing_stage || 'PARSING',
      overall_progress_percent: overallProgress,
      stages: stages.map(stage => ({
        ...stage,
        stage_metadata: typeof stage.stage_metadata === 'string' 
          ? JSON.parse(stage.stage_metadata) 
          : stage.stage_metadata
      })),
      estimated_completion_time: document.estimated_completion_time,
      processing_errors: Array.isArray(document.processing_errors) 
        ? document.processing_errors 
        : [],
      can_cancel: !document.cancellation_requested && overallProgress < 100,
      user_id: document.user_id
    };
  }

  private static async calculateOverallProgress(documentId: string): Promise<number> {
    const stages = await prisma.$queryRaw<{ stage_name: string; progress_percent: number }[]>`
      SELECT stage_name, progress_percent 
      FROM processing_stages 
      WHERE document_id = ${documentId}
    `;

    let totalWeightedProgress = 0;
    let totalWeight = 0;

    for (const stage of stages) {
      const config = DEFAULT_STAGE_CONFIG.find(c => c.name === stage.stage_name);
      if (config) {
        totalWeightedProgress += (stage.progress_percent * config.estimatedWeight) / 100;
        totalWeight += config.estimatedWeight;
      }
    }

    return totalWeight > 0 ? Math.round(totalWeightedProgress / totalWeight * 100) : 0;
  }

  private static estimateStageTime(stageName: string, fileSize: number, fileType: string): number {
    const baseTimes = {
      PARSING: 10, // base 10 seconds
      EMBEDDING: 15, // base 15 seconds
      ANALYSIS: 5   // base 5 seconds
    };

    const fileSizeMultiplier = Math.max(1, Math.log10(fileSize / (1024 * 1024))); // Log scale for MB
    const typeMultiplier = fileType === 'PDF' ? 1.2 : fileType === 'DOCX' ? 1.0 : 1.5;

    return Math.round((baseTimes[stageName as keyof typeof baseTimes] || 10) * fileSizeMultiplier * typeMultiplier);
  }

  private static calculateTotalEstimatedTime(stages: ProcessingStage[]): number {
    return stages.reduce((total, stage) => total + stage.estimated_duration_seconds, 0);
  }

  private static async markProcessingComplete(documentId: string): Promise<void> {
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        processing_stage: 'COMPLETED',
        stage_progress_percent: 100,
        processing_completed_at: new Date(),
        last_heartbeat: new Date()
      }
    });
  }

  private static async getStageActualDuration(documentId: string, stageName: string): Promise<number> {
    const stage = await prisma.$queryRaw<{ started_at: Date; completed_at: Date | null }[]>`
      SELECT started_at, completed_at 
      FROM processing_stages 
      WHERE document_id = ${documentId} AND stage_name = ${stageName}
    `;

    if (stage.length === 0 || !stage[0].started_at) return 0;
    
    const endTime = stage[0].completed_at || new Date();
    return endTime.getTime() - stage[0].started_at.getTime();
  }

  private static async recordStageTransition(documentId: string, transition: StageTransition): Promise<void> {
    // This would typically be stored in a transitions table for analytics
    console.log(`Stage transition for ${documentId}:`, transition);
  }

  private static async broadcastProgressUpdate(documentId: string, update: any): Promise<void> {
    const { realTimeProgressService } = await import('./real-time-progress');
    await realTimeProgressService.broadcastProgressUpdate(documentId, update);
  }
}