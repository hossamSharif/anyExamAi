import { ContentChunkingService } from './chunking-service';
import { EmbeddingGenerationService } from './embedding-service';
import { ContentQualityService } from './quality-assessment';
import { DeduplicationService } from './deduplication-service';
import { vectorRepository } from '@/lib/repositories/vector';
import { logger } from '@/lib/monitoring/logger';
import { prisma } from '@/lib/prisma';

export interface ProcessingConfig {
  enableChunking: boolean;
  enableEmbedding: boolean;
  enableQualityAssessment: boolean;
  enableDeduplication: boolean;
  parallelProcessing: boolean;
  maxParallelTasks: number;
  targetProcessingTime: number; // milliseconds
  chunkBatchSize: number;
  embeddingBatchSize: number;
  qualityBatchSize: number;
}

export interface ProcessingProgress {
  stage: 'INITIALIZING' | 'CHUNKING' | 'EMBEDDING' | 'QUALITY_ASSESSMENT' | 'DEDUPLICATION' | 'OPTIMIZING' | 'COMPLETED' | 'FAILED';
  progress: number; // 0-100
  currentTask?: string;
  estimatedTimeRemaining: number; // milliseconds
  chunksProcessed: number;
  totalChunks: number;
  errors: string[];
  performance: {
    chunkingTimeMs: number;
    embeddingTimeMs: number;
    qualityAssessmentTimeMs: number;
    deduplicationTimeMs: number;
    totalTimeMs: number;
  };
}

export interface ProcessingResult {
  documentId: string;
  success: boolean;
  totalProcessingTime: number;
  chunksCreated: number;
  chunksWithEmbeddings: number;
  highQualityChunks: number;
  duplicatesFound: number;
  duplicatesRemoved: number;
  finalChunkCount: number;
  performanceMetrics: {
    targetTime: number;
    actualTime: number;
    performanceRatio: number;
    bottlenecks: string[];
    optimizationsSuggested: string[];
  };
  errors: string[];
}

export class ProcessingOrchestrator {
  private static readonly DEFAULT_CONFIG: ProcessingConfig = {
    enableChunking: true,
    enableEmbedding: true,
    enableQualityAssessment: true,
    enableDeduplication: true,
    parallelProcessing: true,
    maxParallelTasks: 4,
    targetProcessingTime: 30000, // 30 seconds
    chunkBatchSize: 50,
    embeddingBatchSize: 100,
    qualityBatchSize: 25
  };

  private chunkingService: ContentChunkingService;
  private embeddingService: EmbeddingGenerationService;
  private qualityService: ContentQualityService;
  private deduplicationService: DeduplicationService;
  private config: ProcessingConfig;

  constructor(config?: Partial<ProcessingConfig>) {
    this.config = { ...ProcessingOrchestrator.DEFAULT_CONFIG, ...config };
    this.chunkingService = new ContentChunkingService();
    this.embeddingService = new EmbeddingGenerationService();
    this.qualityService = new ContentQualityService();
    this.deduplicationService = new DeduplicationService();
  }

  /**
   * Orchestrates complete document processing with performance optimization
   */
  async processDocument(
    documentId: string,
    content: string,
    documentType: 'PDF' | 'TXT' | 'DOCX' | 'HTML' | 'MARKDOWN',
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<ProcessingResult> {
    const startTime = Date.now();
    const progress: ProcessingProgress = {
      stage: 'INITIALIZING',
      progress: 0,
      estimatedTimeRemaining: this.config.targetProcessingTime,
      chunksProcessed: 0,
      totalChunks: 0,
      errors: [],
      performance: {
        chunkingTimeMs: 0,
        embeddingTimeMs: 0,
        qualityAssessmentTimeMs: 0,
        deduplicationTimeMs: 0,
        totalTimeMs: 0
      }
    };

    try {
      logger.info('Starting optimized document processing', {
        documentId,
        documentType,
        contentLength: content.length,
        config: this.config
      });

      // Update document status
      await this.updateDocumentStatus(documentId, 'processing');

      // Stage 1: Content Chunking (15% of total time budget)
      if (this.config.enableChunking) {
        await this.executeChunkingStage(documentId, content, documentType, progress, onProgress);
      }

      // Stage 2: Parallel Processing (70% of total time budget)
      if (this.config.parallelProcessing) {
        await this.executeParallelProcessing(documentId, progress, onProgress);
      } else {
        await this.executeSequentialProcessing(documentId, progress, onProgress);
      }

      // Stage 3: Final Optimization (15% of total time budget)
      await this.executeOptimizationStage(documentId, progress, onProgress);

      // Complete processing
      progress.stage = 'COMPLETED';
      progress.progress = 100;
      progress.performance.totalTimeMs = Date.now() - startTime;
      progress.estimatedTimeRemaining = 0;
      onProgress?.(progress);

      const result = await this.generateProcessingResult(documentId, startTime, progress);
      await this.updateDocumentStatus(documentId, 'completed');

      logger.info('Document processing completed', {
        documentId,
        totalTime: result.totalProcessingTime,
        performanceRatio: result.performanceMetrics.performanceRatio,
        success: result.success
      });

      return result;

    } catch (error) {
      const totalTime = Date.now() - startTime;
      progress.stage = 'FAILED';
      progress.errors.push(error instanceof Error ? error.message : 'Unknown error');
      progress.performance.totalTimeMs = totalTime;
      onProgress?.(progress);

      await this.updateDocumentStatus(documentId, 'error', error instanceof Error ? error.message : 'Unknown error');

      logger.error('Document processing failed', {
        documentId,
        totalTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return {
        documentId,
        success: false,
        totalProcessingTime: totalTime,
        chunksCreated: 0,
        chunksWithEmbeddings: 0,
        highQualityChunks: 0,
        duplicatesFound: 0,
        duplicatesRemoved: 0,
        finalChunkCount: 0,
        performanceMetrics: {
          targetTime: this.config.targetProcessingTime,
          actualTime: totalTime,
          performanceRatio: totalTime / this.config.targetProcessingTime,
          bottlenecks: ['PROCESSING_FAILED'],
          optimizationsSuggested: []
        },
        errors: progress.errors
      };
    }
  }

  /**
   * Executes the content chunking stage
   */
  private async executeChunkingStage(
    documentId: string,
    content: string,
    documentType: 'PDF' | 'TXT' | 'DOCX' | 'HTML' | 'MARKDOWN',
    progress: ProcessingProgress,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<void> {
    const stageStart = Date.now();
    progress.stage = 'CHUNKING';
    progress.currentTask = 'Analyzing document structure and creating semantic chunks';
    progress.progress = 5;
    onProgress?.(progress);

    try {
      const chunkingResult = await this.chunkingService.chunkContent(
        content,
        documentId,
        documentType
      );

      // Store chunks in database
      const chunkInserts = chunkingResult.chunks.map(chunk => 
        prisma.content_chunks.create({
          data: {
            source_type: 'document',
            document_id: documentId,
            content_text: chunk.content_text,
            chunk_order: chunk.chunk_order,
            token_count: chunk.token_count,
            chunk_metadata: chunk.chunk_metadata
          }
        })
      );

      await prisma.$transaction(chunkInserts);

      progress.totalChunks = chunkingResult.chunks.length;
      progress.performance.chunkingTimeMs = Date.now() - stageStart;
      progress.progress = 15;
      
      logger.info('Chunking stage completed', {
        documentId,
        chunksCreated: chunkingResult.chunks.length,
        timeMs: progress.performance.chunkingTimeMs
      });

      onProgress?.(progress);
    } catch (error) {
      progress.errors.push(`Chunking failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    }
  }

  /**
   * Executes parallel processing of embedding generation, quality assessment, and deduplication
   */
  private async executeParallelProcessing(
    documentId: string,
    progress: ProcessingProgress,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<void> {
    const stageStart = Date.now();
    progress.stage = 'EMBEDDING';
    progress.currentTask = 'Processing embeddings, quality assessment, and deduplication in parallel';
    onProgress?.(progress);

    try {
      // Get chunks that need processing
      const chunks = await vectorRepository.getContentChunks('document', documentId);
      
      // Create parallel processing tasks
      const tasks: Promise<any>[] = [];

      // Task 1: Embedding Generation
      if (this.config.enableEmbedding) {
        const embeddingTask = this.processEmbeddingsInBatches(chunks.map(c => c.id), progress, onProgress);
        tasks.push(embeddingTask);
      }

      // Task 2: Quality Assessment
      if (this.config.enableQualityAssessment) {
        const qualityTask = this.processQualityAssessment(chunks, progress);
        tasks.push(qualityTask);
      }

      // Execute parallel tasks with progress monitoring
      const results = await Promise.allSettled(tasks);
      
      // Check for any failures
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          const taskName = index === 0 ? 'Embedding Generation' : 'Quality Assessment';
          progress.errors.push(`${taskName} failed: ${result.reason}`);
        }
      });

      // Task 3: Deduplication (after embeddings are ready)
      if (this.config.enableDeduplication) {
        await this.processDeduplication(documentId, progress);
      }

      const stageTime = Date.now() - stageStart;
      progress.performance.embeddingTimeMs = stageTime * 0.6; // Rough allocation
      progress.performance.qualityAssessmentTimeMs = stageTime * 0.3;
      progress.performance.deduplicationTimeMs = stageTime * 0.1;

    } catch (error) {
      progress.errors.push(`Parallel processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    }
  }

  /**
   * Processes embeddings in optimized batches
   */
  private async processEmbeddingsInBatches(
    chunkIds: string[],
    progress: ProcessingProgress,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<void> {
    const batchSize = this.config.embeddingBatchSize;
    const totalBatches = Math.ceil(chunkIds.length / batchSize);
    let completedBatches = 0;

    for (let i = 0; i < chunkIds.length; i += batchSize) {
      const batchChunkIds = chunkIds.slice(i, i + batchSize);
      
      try {
        await this.embeddingService.generateEmbeddings({
          chunkIds: batchChunkIds,
          model: 'text-embedding-3-small',
          batchSize: batchSize,
          priority: 'HIGH'
        });

        completedBatches++;
        progress.chunksProcessed = completedBatches * batchSize;
        progress.progress = 15 + (completedBatches / totalBatches) * 50; // 50% of remaining progress
        progress.currentTask = `Processing embeddings batch ${completedBatches}/${totalBatches}`;
        
        onProgress?.(progress);
      } catch (error) {
        logger.error('Embedding batch failed', {
          batchNumber: completedBatches + 1,
          batchSize: batchChunkIds.length,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        // Continue with next batch
      }
    }
  }

  /**
   * Processes quality assessment in batches
   */
  private async processQualityAssessment(chunks: any[], progress: ProcessingProgress): Promise<void> {
    const batchSize = this.config.qualityBatchSize;
    
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batchChunks = chunks.slice(i, i + batchSize);
      
      try {
        await this.qualityService.assessBatchQuality(batchChunks);
      } catch (error) {
        logger.error('Quality assessment batch failed', {
          batchStart: i,
          batchSize: batchChunks.length,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  }

  /**
   * Processes deduplication
   */
  private async processDeduplication(documentId: string, progress: ProcessingProgress): Promise<void> {
    try {
      progress.currentTask = 'Identifying and removing duplicate content';
      const chunks = await vectorRepository.getContentChunks('document', documentId);
      
      await this.deduplicationService.identifyDuplicates(chunks, documentId);
      
      progress.progress = 80;
    } catch (error) {
      logger.error('Deduplication failed', {
        documentId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Executes sequential processing (fallback for systems that don't support parallel processing)
   */
  private async executeSequentialProcessing(
    documentId: string,
    progress: ProcessingProgress,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<void> {
    const chunks = await vectorRepository.getContentChunks('document', documentId);

    // Sequential embedding generation
    if (this.config.enableEmbedding) {
      progress.stage = 'EMBEDDING';
      progress.currentTask = 'Generating embeddings';
      progress.progress = 20;
      onProgress?.(progress);

      await this.processEmbeddingsInBatches(chunks.map(c => c.id), progress, onProgress);
    }

    // Sequential quality assessment
    if (this.config.enableQualityAssessment) {
      progress.stage = 'QUALITY_ASSESSMENT';
      progress.currentTask = 'Assessing content quality';
      progress.progress = 60;
      onProgress?.(progress);

      await this.processQualityAssessment(chunks, progress);
    }

    // Sequential deduplication
    if (this.config.enableDeduplication) {
      progress.stage = 'DEDUPLICATION';
      progress.currentTask = 'Removing duplicates';
      progress.progress = 75;
      onProgress?.(progress);

      await this.processDeduplication(documentId, progress);
    }
  }

  /**
   * Executes final optimization stage
   */
  private async executeOptimizationStage(
    documentId: string,
    progress: ProcessingProgress,
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<void> {
    progress.stage = 'OPTIMIZING';
    progress.currentTask = 'Optimizing indexes and finalizing processing';
    progress.progress = 85;
    onProgress?.(progress);

    try {
      // Create HNSW indexes for fast similarity search
      await vectorRepository.createOrUpdateHNSWIndexes();
      
      // Update document statistics
      await this.updateDocumentStatistics(documentId);
      
      progress.progress = 95;
      onProgress?.(progress);
    } catch (error) {
      logger.error('Optimization stage failed', {
        documentId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      // Don't fail the entire process for optimization errors
    }
  }

  /**
   * Generates comprehensive processing result
   */
  private async generateProcessingResult(
    documentId: string,
    startTime: number,
    progress: ProcessingProgress
  ): Promise<ProcessingResult> {
    const totalTime = Date.now() - startTime;
    const stats = await vectorRepository.getEmbeddingStatistics(documentId);
    
    // Identify bottlenecks
    const bottlenecks: string[] = [];
    const { performance } = progress;
    
    if (performance.chunkingTimeMs > totalTime * 0.2) {
      bottlenecks.push('CHUNKING_SLOW');
    }
    if (performance.embeddingTimeMs > totalTime * 0.5) {
      bottlenecks.push('EMBEDDING_SLOW');
    }
    if (performance.qualityAssessmentTimeMs > totalTime * 0.3) {
      bottlenecks.push('QUALITY_ASSESSMENT_SLOW');
    }

    // Generate optimization suggestions
    const optimizationsSuggested: string[] = [];
    if (totalTime > this.config.targetProcessingTime) {
      optimizationsSuggested.push('INCREASE_PARALLEL_TASKS');
      optimizationsSuggested.push('OPTIMIZE_BATCH_SIZES');
    }
    if (stats.embeddingCoverage < 0.95) {
      optimizationsSuggested.push('IMPROVE_EMBEDDING_RELIABILITY');
    }

    return {
      documentId,
      success: progress.stage === 'COMPLETED',
      totalProcessingTime: totalTime,
      chunksCreated: stats.totalChunks,
      chunksWithEmbeddings: stats.chunksWithEmbeddings,
      highQualityChunks: stats.qualityDistribution.high || 0,
      duplicatesFound: 0, // Would come from deduplication service
      duplicatesRemoved: 0,
      finalChunkCount: stats.totalChunks,
      performanceMetrics: {
        targetTime: this.config.targetProcessingTime,
        actualTime: totalTime,
        performanceRatio: totalTime / this.config.targetProcessingTime,
        bottlenecks,
        optimizationsSuggested
      },
      errors: progress.errors
    };
  }

  /**
   * Updates document processing status
   */
  private async updateDocumentStatus(
    documentId: string,
    status: string,
    errorMessage?: string
  ): Promise<void> {
    try {
      await prisma.documents.update({
        where: { id: documentId },
        data: {
          processing_status: status,
          ...(status === 'completed' && { processing_completed_at: new Date() }),
          ...(status === 'error' && { error_message: errorMessage })
        }
      });
    } catch (error) {
      logger.error('Failed to update document status', {
        documentId,
        status,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Updates document statistics after processing
   */
  private async updateDocumentStatistics(documentId: string): Promise<void> {
    try {
      const stats = await vectorRepository.getEmbeddingStatistics(documentId);
      
      await prisma.documents.update({
        where: { id: documentId },
        data: {
          content_chunks: stats.totalChunks
        }
      });
    } catch (error) {
      logger.error('Failed to update document statistics', {
        documentId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Estimates processing time based on content size and configuration
   */
  estimateProcessingTime(contentLength: number, documentType: string): number {
    // Base estimation factors (milliseconds per character)
    const baseFactors: Record<string, number> = {
      'TXT': 0.1,
      'PDF': 0.15,
      'DOCX': 0.12,
      'HTML': 0.08,
      'MARKDOWN': 0.08
    };

    const baseFactor = baseFactors[documentType] || 0.12;
    let estimatedTime = contentLength * baseFactor;

    // Adjust for enabled features
    if (this.config.enableEmbedding) estimatedTime *= 1.5;
    if (this.config.enableQualityAssessment) estimatedTime *= 1.3;
    if (this.config.enableDeduplication) estimatedTime *= 1.2;

    // Adjust for parallel processing
    if (this.config.parallelProcessing) {
      estimatedTime *= (1 - (this.config.maxParallelTasks - 1) * 0.15);
    }

    return Math.max(estimatedTime, 5000); // Minimum 5 seconds
  }

  /**
   * Updates processing configuration for optimization
   */
  updateConfig(newConfig: Partial<ProcessingConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('Processing configuration updated', { config: this.config });
  }
}