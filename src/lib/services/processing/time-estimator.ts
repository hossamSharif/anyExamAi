import { prisma } from '@/lib/prisma';
import { ProcessingStageType, DEFAULT_STAGE_CONFIG } from '@/types/processing-progress';

export interface TimeEstimationResult {
  estimatedSeconds: number;
  confidence: number;
  breakdown: {
    stage: ProcessingStageType;
    estimatedSeconds: number;
    confidence: number;
  }[];
  factors: {
    fileSize: number;
    fileType: string;
    historicalData: boolean;
    complexity: number;
  };
}

export interface ProcessingComplexityFactors {
  fileSize: number;
  fileType: string;
  pageCount?: number;
  imageCount?: number;
  textDensity?: number;
  languageComplexity?: number;
}

export class TimeEstimatorService {
  // Main estimation method with historical data analysis
  static async estimateProcessingTime(
    fileSize: number,
    fileType: string,
    userId?: string,
    complexityFactors?: ProcessingComplexityFactors
  ): Promise<TimeEstimationResult> {
    // Get historical data for similar files
    const historicalData = await this.getHistoricalData(fileSize, fileType, userId);
    
    // Calculate base estimates
    const baseEstimates = this.getBaseTimeEstimates(fileType);
    
    // Apply complexity adjustments
    const complexityMultiplier = this.calculateComplexityMultiplier(
      fileSize, 
      fileType, 
      complexityFactors
    );

    // Generate stage-by-stage breakdown
    const breakdown = DEFAULT_STAGE_CONFIG.map(stageConfig => {
      const baseTime = baseEstimates[stageConfig.name] || 10;
      const historicalAverage = historicalData.stageAverages[stageConfig.name];
      
      let estimatedTime: number;
      let confidence: number;

      if (historicalAverage && historicalData.sampleSize > 3) {
        // Use weighted average of historical and base estimates
        const historicalWeight = Math.min(0.8, historicalData.sampleSize / 10);
        const baseWeight = 1 - historicalWeight;
        
        estimatedTime = (historicalAverage * historicalWeight + baseTime * baseWeight) 
                       * complexityMultiplier;
        confidence = 0.7 + (historicalWeight * 0.25); // Higher confidence with more data
      } else {
        // Fall back to base estimates with complexity adjustment
        estimatedTime = baseTime * complexityMultiplier;
        confidence = 0.5; // Lower confidence without historical data
      }

      return {
        stage: stageConfig.name,
        estimatedSeconds: Math.round(estimatedTime),
        confidence: Math.round(confidence * 100) / 100
      };
    });

    const totalSeconds = breakdown.reduce((sum, stage) => sum + stage.estimatedSeconds, 0);
    const averageConfidence = breakdown.reduce((sum, stage) => sum + stage.confidence, 0) / breakdown.length;

    return {
      estimatedSeconds: totalSeconds,
      confidence: Math.round(averageConfidence * 100) / 100,
      breakdown,
      factors: {
        fileSize,
        fileType,
        historicalData: historicalData.sampleSize > 0,
        complexity: Math.round(complexityMultiplier * 100) / 100
      }
    };
  }

  // Update estimates dynamically as processing progresses
  static async updateDynamicEstimate(
    documentId: string,
    currentStage: ProcessingStageType,
    currentProgress: number
  ): Promise<{ estimatedSecondsRemaining: number; updatedCompletionTime: Date }> {
    // Get current processing data
    const processingData = await prisma.$queryRaw<any[]>`
      SELECT 
        d.processing_started_at,
        d.file_size_mb,
        d.file_type,
        ps.started_at as stage_started_at,
        ps.estimated_duration_seconds as original_estimate
      FROM documents d
      LEFT JOIN processing_stages ps ON d.id = ps.document_id 
        AND ps.stage_name = ${currentStage}
      WHERE d.id = ${documentId}
    `;

    if (processingData.length === 0) {
      throw new Error('Document not found');
    }

    const data = processingData[0];
    const now = new Date();
    
    // Calculate actual time spent on current stage
    const stageStartTime = new Date(data.stage_started_at || data.processing_started_at);
    const actualStageTimeMs = now.getTime() - stageStartTime.getTime();
    const actualStageTimeSeconds = actualStageTimeMs / 1000;

    // Estimate remaining time for current stage
    let stageRemainingSeconds = 0;
    if (currentProgress < 100) {
      const progressRatio = currentProgress / 100;
      const projectedStageTime = actualStageTimeSeconds / progressRatio;
      stageRemainingSeconds = Math.max(0, projectedStageTime - actualStageTimeSeconds);
    }

    // Get estimates for remaining stages
    const currentStageConfig = DEFAULT_STAGE_CONFIG.find(s => s.name === currentStage);
    if (!currentStageConfig) {
      throw new Error('Invalid stage');
    }

    const remainingStages = DEFAULT_STAGE_CONFIG.filter(s => s.order > currentStageConfig.order);
    
    // Get updated estimates for remaining stages based on current performance
    let remainingStagesTime = 0;
    if (remainingStages.length > 0) {
      const performanceRatio = actualStageTimeSeconds / (data.original_estimate || 30);
      const adjustmentFactor = Math.max(0.5, Math.min(2.0, performanceRatio)); // Clamp between 0.5x and 2x
      
      for (const stage of remainingStages) {
        const baseEstimate = this.getBaseTimeEstimates(data.file_type)[stage.name] || 10;
        const complexityMultiplier = this.calculateComplexityMultiplier(
          data.file_size_mb * 1024 * 1024,
          data.file_type
        );
        remainingStagesTime += baseEstimate * complexityMultiplier * adjustmentFactor;
      }
    }

    const totalRemainingSeconds = stageRemainingSeconds + remainingStagesTime;
    const updatedCompletionTime = new Date(now.getTime() + totalRemainingSeconds * 1000);

    // Store the updated estimate
    await prisma.documents.update({
      where: { id: documentId },
      data: {
        estimated_completion_time: updatedCompletionTime,
        last_heartbeat: now
      }
    });

    return {
      estimatedSecondsRemaining: Math.round(totalRemainingSeconds),
      updatedCompletionTime
    };
  }

  // Analyze historical processing data to improve accuracy
  private static async getHistoricalData(
    fileSize: number, 
    fileType: string, 
    userId?: string
  ): Promise<{
    sampleSize: number;
    stageAverages: Record<string, number>;
    totalAverage: number;
  }> {
    const sizeTolerance = 0.5; // 50% tolerance for file size matching
    const minSize = fileSize * (1 - sizeTolerance);
    const maxSize = fileSize * (1 + sizeTolerance);

    // Get historical processing times for similar files
    const historicalQuery = userId 
      ? prisma.$queryRaw<any[]>`
          SELECT 
            ps.stage_name,
            AVG(EXTRACT(EPOCH FROM (ps.completed_at - ps.started_at))) as avg_duration,
            COUNT(*) as sample_count
          FROM processing_stages ps
          JOIN documents d ON ps.document_id = d.id
          WHERE d.file_type = ${fileType}
            AND d.file_size_mb * 1024 * 1024 BETWEEN ${minSize} AND ${maxSize}
            AND d.user_id = ${userId}
            AND ps.completed_at IS NOT NULL
            AND ps.started_at IS NOT NULL
            AND d.processing_status = 'COMPLETED'
            AND ps.started_at > NOW() - INTERVAL '90 days'
          GROUP BY ps.stage_name
          HAVING COUNT(*) >= 2
        `
      : prisma.$queryRaw<any[]>`
          SELECT 
            ps.stage_name,
            AVG(EXTRACT(EPOCH FROM (ps.completed_at - ps.started_at))) as avg_duration,
            COUNT(*) as sample_count
          FROM processing_stages ps
          JOIN documents d ON ps.document_id = d.id
          WHERE d.file_type = ${fileType}
            AND d.file_size_mb * 1024 * 1024 BETWEEN ${minSize} AND ${maxSize}
            AND ps.completed_at IS NOT NULL
            AND ps.started_at IS NOT NULL
            AND d.processing_status = 'COMPLETED'
            AND ps.started_at > NOW() - INTERVAL '30 days'
          GROUP BY ps.stage_name
          HAVING COUNT(*) >= 3
        `;

    const results = await historicalQuery;
    
    const stageAverages: Record<string, number> = {};
    let totalSamples = 0;
    let totalDuration = 0;

    for (const result of results) {
      stageAverages[result.stage_name] = Math.round(result.avg_duration);
      totalSamples += result.sample_count;
      totalDuration += result.avg_duration * result.sample_count;
    }

    return {
      sampleSize: results.length,
      stageAverages,
      totalAverage: totalSamples > 0 ? Math.round(totalDuration / totalSamples) : 0
    };
  }

  // Base time estimates for different file types (in seconds)
  private static getBaseTimeEstimates(fileType: string): Record<ProcessingStageType, number> {
    const baseEstimates = {
      PDF: {
        PARSING: 15,
        EMBEDDING: 25,
        ANALYSIS: 8
      },
      DOCX: {
        PARSING: 10,
        EMBEDDING: 20,
        ANALYSIS: 5
      },
      IMAGE: {
        PARSING: 30, // OCR takes longer
        EMBEDDING: 15,
        ANALYSIS: 8
      },
      WEB_LINK: {
        PARSING: 12,
        EMBEDDING: 18,
        ANALYSIS: 6
      }
    };

    return baseEstimates[fileType as keyof typeof baseEstimates] || baseEstimates.PDF;
  }

  // Calculate complexity multiplier based on file characteristics
  private static calculateComplexityMultiplier(
    fileSize: number,
    fileType: string,
    complexityFactors?: ProcessingComplexityFactors
  ): number {
    let multiplier = 1.0;

    // File size impact (logarithmic scale)
    const fileSizeMB = fileSize / (1024 * 1024);
    if (fileSizeMB > 1) {
      multiplier *= Math.pow(Math.log10(fileSizeMB), 1.2);
    }

    // File type specific adjustments
    const typeMultipliers = {
      PDF: 1.0,
      DOCX: 0.85,
      IMAGE: 1.4, // OCR complexity
      WEB_LINK: 0.9
    };

    multiplier *= typeMultipliers[fileType as keyof typeof typeMultipliers] || 1.0;

    // Additional complexity factors if provided
    if (complexityFactors) {
      if (complexityFactors.pageCount && complexityFactors.pageCount > 10) {
        multiplier *= 1 + (complexityFactors.pageCount - 10) * 0.02;
      }

      if (complexityFactors.imageCount && complexityFactors.imageCount > 0) {
        multiplier *= 1 + complexityFactors.imageCount * 0.1;
      }

      if (complexityFactors.textDensity && complexityFactors.textDensity > 0.8) {
        multiplier *= 1.15; // Dense text takes longer to process
      }

      if (complexityFactors.languageComplexity && complexityFactors.languageComplexity > 0.7) {
        multiplier *= 1.1; // Complex language patterns
      }
    }

    // Clamp multiplier to reasonable bounds
    return Math.max(0.3, Math.min(5.0, multiplier));
  }

  // Get confidence intervals for estimates
  static async getConfidenceIntervals(
    estimatedSeconds: number,
    fileType: string,
    sampleSize: number
  ): Promise<{ lower: number; upper: number; confidence: number }> {
    // Get variance data from historical processing
    const varianceData = await prisma.$queryRaw<any[]>`
      SELECT 
        STDDEV(total_processing_time_ms / 1000.0) as std_deviation,
        AVG(total_processing_time_ms / 1000.0) as avg_time,
        COUNT(*) as sample_count
      FROM processing_history ph
      JOIN documents d ON ph.document_id = d.id
      WHERE d.file_type = ${fileType}
        AND ph.completion_status = 'COMPLETED'
        AND ph.created_at > NOW() - INTERVAL '60 days'
    `;

    const variance = varianceData[0]?.std_deviation || estimatedSeconds * 0.3;
    const sampleCount = varianceData[0]?.sample_count || 0;

    // Calculate confidence based on sample size and variance
    let confidence = 0.5;
    if (sampleCount > 10) {
      confidence = Math.min(0.9, 0.5 + (sampleCount / 100));
    }

    // 80% confidence interval (approximately 1.28 standard deviations)
    const margin = 1.28 * variance / Math.sqrt(Math.max(1, sampleSize));

    return {
      lower: Math.max(estimatedSeconds * 0.3, estimatedSeconds - margin),
      upper: estimatedSeconds + margin,
      confidence
    };
  }

  // Performance analytics and model improvement
  // Alias for validation compatibility
  static async analyzeHistoricalData() {
    return await this.analyzeEstimationAccuracy();
  }

  static async analyzeEstimationAccuracy(): Promise<{
    overallAccuracy: number;
    stageAccuracy: Record<ProcessingStageType, number>;
    recommendations: string[];
  }> {
    // Compare actual vs estimated times for recent completions
    const accuracyData = await prisma.$queryRaw<any[]>`
      SELECT 
        d.file_type,
        ps.stage_name,
        ps.estimated_duration_seconds,
        EXTRACT(EPOCH FROM (ps.completed_at - ps.started_at)) as actual_duration,
        ABS(ps.estimated_duration_seconds - EXTRACT(EPOCH FROM (ps.completed_at - ps.started_at))) as error
      FROM processing_stages ps
      JOIN documents d ON ps.document_id = d.id
      WHERE ps.completed_at IS NOT NULL
        AND ps.started_at IS NOT NULL
        AND ps.estimated_duration_seconds > 0
        AND d.processing_status = 'COMPLETED'
        AND ps.started_at > NOW() - INTERVAL '30 days'
    `;

    const stageAccuracy: Record<string, number> = {};
    const stageErrors: Record<string, number[]> = {};

    for (const record of accuracyData) {
      const stageName = record.stage_name;
      if (!stageErrors[stageName]) {
        stageErrors[stageName] = [];
      }
      
      const relativeError = Math.abs(record.error) / Math.max(1, record.actual_duration);
      stageErrors[stageName].push(relativeError);
    }

    // Calculate accuracy percentages
    for (const [stage, errors] of Object.entries(stageErrors)) {
      const avgError = errors.reduce((sum, err) => sum + err, 0) / errors.length;
      stageAccuracy[stage] = Math.max(0, 100 - (avgError * 100));
    }

    const overallAccuracy = Object.values(stageAccuracy).reduce((sum, acc) => sum + acc, 0) / Object.keys(stageAccuracy).length;

    // Generate recommendations
    const recommendations: string[] = [];
    
    for (const [stage, accuracy] of Object.entries(stageAccuracy)) {
      if (accuracy < 70) {
        recommendations.push(`Improve ${stage} estimation accuracy (currently ${accuracy.toFixed(1)}%)`);
      }
    }

    if (accuracyData.length < 50) {
      recommendations.push('Collect more historical data to improve estimation accuracy');
    }

    return {
      overallAccuracy: Math.round(overallAccuracy * 10) / 10,
      stageAccuracy: stageAccuracy as Record<ProcessingStageType, number>,
      recommendations
    };
  }
}