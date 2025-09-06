import { 
  EmbeddingGenerationRequest,
  EmbeddingGenerationResult,
  EmbeddingBatch,
  OpenAIEmbeddingRequest,
  OpenAIEmbeddingResponse,
  EmbeddingCostCalculation,
  BatchProcessingStatus
} from '@/types/embedding-batch';
import { ContentChunkExtended } from '@/types/content-analysis';
import { logger } from '@/lib/monitoring/logger';
import { prisma } from '@/lib/prisma';

export class EmbeddingGenerationService {
  private static readonly OPENAI_API_BASE = 'https://api.openai.com/v1';
  private static readonly DEFAULT_MODEL = 'text-embedding-3-small';
  private static readonly MAX_BATCH_SIZE = 2048;
  private static readonly MAX_INPUT_LENGTH = 8191; // tokens
  private static readonly RATE_LIMIT_DELAY = 1000; // ms between requests
  private static readonly MAX_RETRIES = 3;

  private apiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
    if (!this.apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
  }

  /**
   * Generates embeddings for chunks in batches with retry logic
   */
  async generateEmbeddings(request: EmbeddingGenerationRequest): Promise<EmbeddingGenerationResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting embedding generation', {
        chunkCount: request.chunkIds.length,
        model: request.model,
        batchSize: request.batchSize,
        priority: request.priority
      });

      // Validate request
      this.validateRequest(request);

      // Get chunk contents
      const chunks = await this.fetchChunkContents(request.chunkIds);
      
      // Create batches
      const batches = this.createBatches(chunks, request);
      
      // Process batches
      const results = await this.processBatches(batches, request);
      
      // Aggregate results
      const aggregatedResult = this.aggregateResults(results, startTime);
      
      logger.info('Embedding generation completed', {
        batchCount: batches.length,
        successfulChunks: aggregatedResult.successfulChunks,
        failedChunks: aggregatedResult.failedChunks,
        totalCostCents: aggregatedResult.totalCostCents,
        processingTimeMs: aggregatedResult.processingTimeMs
      });

      return aggregatedResult;
    } catch (error) {
      const processingTimeMs = Date.now() - startTime;
      logger.error('Embedding generation failed', {
        chunkCount: request.chunkIds.length,
        processingTimeMs,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Embedding generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Validates the embedding generation request
   */
  private validateRequest(request: EmbeddingGenerationRequest): void {
    if (!request.chunkIds || request.chunkIds.length === 0) {
      throw new Error('At least one chunk ID is required');
    }

    if (request.chunkIds.length > EmbeddingGenerationService.MAX_BATCH_SIZE * 10) {
      throw new Error(`Too many chunks requested. Maximum: ${EmbeddingGenerationService.MAX_BATCH_SIZE * 10}`);
    }

    if (request.batchSize > EmbeddingGenerationService.MAX_BATCH_SIZE) {
      throw new Error(`Batch size too large. Maximum: ${EmbeddingGenerationService.MAX_BATCH_SIZE}`);
    }
  }

  /**
   * Fetches chunk contents from database
   */
  private async fetchChunkContents(chunkIds: string[]): Promise<ContentChunkExtended[]> {
    const chunks = await prisma.content_chunks.findMany({
      where: {
        id: {
          in: chunkIds
        }
      },
      select: {
        id: true,
        content_text: true,
        token_count: true,
        document_id: true,
        source_type: true,
        chunk_order: true,
        created_at: true
      }
    });

    if (chunks.length !== chunkIds.length) {
      const foundIds = chunks.map(c => c.id);
      const missingIds = chunkIds.filter(id => !foundIds.includes(id));
      throw new Error(`Chunks not found: ${missingIds.join(', ')}`);
    }

    return chunks.map(chunk => ({
      ...chunk,
      embedding: undefined,
      chunk_metadata: {} as any // Will be populated from database if needed
    }));
  }

  /**
   * Creates optimized batches for API requests
   */
  private createBatches(
    chunks: ContentChunkExtended[], 
    request: EmbeddingGenerationRequest
  ): EmbeddingBatch[] {
    const batches: EmbeddingBatch[] = [];
    const batchSize = Math.min(request.batchSize, EmbeddingGenerationService.MAX_BATCH_SIZE);
    
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batchChunks = chunks.slice(i, i + batchSize);
      
      // Filter out chunks that are too long
      const validChunks = batchChunks.filter(chunk => {
        const estimatedTokens = this.estimateTokenCount(chunk.content_text);
        return estimatedTokens <= EmbeddingGenerationService.MAX_INPUT_LENGTH;
      });

      if (validChunks.length > 0) {
        batches.push({
          batch_id: this.generateBatchId(),
          chunk_ids: validChunks.map(c => c.id),
          embedding_model: request.model || EmbeddingGenerationService.DEFAULT_MODEL,
          api_cost_cents: 0, // Will be calculated after processing
          processing_time_ms: 0,
          status: 'PENDING',
          created_at: new Date(),
          retry_count: 0
        });
      }
    }

    return batches;
  }

  /**
   * Processes all batches with retry logic and rate limiting
   */
  private async processBatches(
    batches: EmbeddingBatch[], 
    request: EmbeddingGenerationRequest
  ): Promise<EmbeddingGenerationResult[]> {
    const results: EmbeddingGenerationResult[] = [];
    
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      
      try {
        // Rate limiting
        if (i > 0) {
          await this.delay(EmbeddingGenerationService.RATE_LIMIT_DELAY);
        }

        const result = await this.processBatchWithRetry(batch, request);
        results.push(result);
        
        // Update batch status in database
        await this.updateBatchStatus(batch, 'COMPLETED');
        
      } catch (error) {
        logger.error('Batch processing failed', {
          batchId: batch.batch_id,
          chunkCount: batch.chunk_ids.length,
          error: error instanceof Error ? error.message : 'Unknown error'
        });

        // Update batch status in database
        await this.updateBatchStatus(batch, 'FAILED', error instanceof Error ? error.message : 'Unknown error');
        
        // Create failed result
        results.push({
          batchId: batch.batch_id,
          successfulChunks: 0,
          failedChunks: batch.chunk_ids.length,
          totalCostCents: 0,
          processingTimeMs: 0,
          embeddings: [],
          errors: batch.chunk_ids.map(chunkId => ({
            chunkId,
            error: error instanceof Error ? error.message : 'Unknown error'
          }))
        });
      }
    }

    return results;
  }

  /**
   * Processes a single batch with exponential backoff retry
   */
  private async processBatchWithRetry(
    batch: EmbeddingBatch, 
    request: EmbeddingGenerationRequest
  ): Promise<EmbeddingGenerationResult> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < EmbeddingGenerationService.MAX_RETRIES; attempt++) {
      try {
        if (attempt > 0) {
          const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
          logger.info(`Retrying batch processing (attempt ${attempt + 1})`, {
            batchId: batch.batch_id,
            delayMs: delay
          });
          await this.delay(delay);
        }

        return await this.processSingleBatch(batch, request);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown error');
        
        if (this.isRateLimitError(error)) {
          // For rate limit errors, wait longer
          const rateLimitDelay = Math.pow(2, attempt + 2) * 1000;
          logger.warn('Rate limit encountered, waiting longer', {
            batchId: batch.batch_id,
            delayMs: rateLimitDelay
          });
          await this.delay(rateLimitDelay);
        }
      }
    }

    throw lastError || new Error('Max retries exceeded');
  }

  /**
   * Processes a single batch by calling OpenAI API
   */
  private async processSingleBatch(
    batch: EmbeddingBatch,
    request: EmbeddingGenerationRequest
  ): Promise<EmbeddingGenerationResult> {
    const startTime = Date.now();
    
    // Get chunk contents for this batch
    const chunks = await this.fetchChunkContents(batch.chunk_ids);
    const inputTexts = chunks.map(c => c.content_text);

    // Prepare OpenAI request
    const openaiRequest: OpenAIEmbeddingRequest = {
      input: inputTexts,
      model: batch.embedding_model,
      encoding_format: 'float',
      user: request.userId
    };

    // Call OpenAI API
    const response = await this.callOpenAIEmbeddingAPI(openaiRequest);
    
    // Calculate cost
    const costCalculation = this.calculateEmbeddingCost(
      batch.embedding_model,
      response.usage.total_tokens
    );

    // Store embeddings in database
    await this.storeEmbeddings(chunks, response.data, batch.batch_id, costCalculation.totalCostCents);
    
    const processingTimeMs = Date.now() - startTime;

    return {
      batchId: batch.batch_id,
      successfulChunks: response.data.length,
      failedChunks: 0,
      totalCostCents: costCalculation.totalCostCents,
      processingTimeMs,
      embeddings: response.data.map((embedding, index) => ({
        chunkId: chunks[index].id,
        embedding: embedding.embedding,
        tokenCount: this.estimateTokenCount(chunks[index].content_text)
      })),
      errors: []
    };
  }

  /**
   * Calls OpenAI Embedding API
   */
  private async callOpenAIEmbeddingAPI(request: OpenAIEmbeddingRequest): Promise<OpenAIEmbeddingResponse> {
    const response = await fetch(`${EmbeddingGenerationService.OPENAI_API_BASE}/embeddings`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    return await response.json();
  }

  /**
   * Stores embeddings in database
   */
  private async storeEmbeddings(
    chunks: ContentChunkExtended[],
    embeddings: Array<{ embedding: number[]; index: number }>,
    batchId: string,
    costCents: number
  ): Promise<void> {
    const updates = chunks.map((chunk, index) => {
      const embedding = embeddings.find(e => e.index === index);
      if (!embedding) {
        throw new Error(`Embedding not found for chunk ${chunk.id} at index ${index}`);
      }

      return prisma.content_chunks.update({
        where: { id: chunk.id },
        data: {
          // Note: In a real implementation, you'd need to handle the vector type properly
          // This is a simplified version
          embedding: `[${embedding.embedding.join(',')}]` as any,
          // Store batch info in metadata if needed
        }
      });
    });

    await prisma.$transaction(updates);

    // Store batch record
    await prisma.$executeRaw`
      INSERT INTO embedding_batches (batch_id, chunk_ids, embedding_model, api_cost_cents, processing_time_ms, status, created_at)
      VALUES (${batchId}, ${chunks.map(c => c.id)}, ${chunks[0]?.source_type || 'document'}, ${costCents}, ${Date.now()}, 'COMPLETED', NOW())
      ON CONFLICT (batch_id) DO UPDATE SET
        status = EXCLUDED.status,
        api_cost_cents = EXCLUDED.api_cost_cents,
        processing_time_ms = EXCLUDED.processing_time_ms
    `;
  }

  /**
   * Updates batch status in database
   */
  private async updateBatchStatus(
    batch: EmbeddingBatch, 
    status: 'COMPLETED' | 'FAILED', 
    errorMessage?: string
  ): Promise<void> {
    try {
      await prisma.$executeRaw`
        INSERT INTO embedding_batches (batch_id, chunk_ids, embedding_model, api_cost_cents, processing_time_ms, status, created_at, error_message)
        VALUES (${batch.batch_id}, ${batch.chunk_ids}, ${batch.embedding_model}, ${batch.api_cost_cents}, ${batch.processing_time_ms}, ${status}, ${batch.created_at.toISOString()}, ${errorMessage || null})
        ON CONFLICT (batch_id) DO UPDATE SET
          status = EXCLUDED.status,
          error_message = EXCLUDED.error_message,
          processing_time_ms = EXCLUDED.processing_time_ms
      `;
    } catch (error) {
      logger.error('Failed to update batch status', {
        batchId: batch.batch_id,
        status,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Calculates embedding cost based on token usage
   */
  private calculateEmbeddingCost(model: string, totalTokens: number): EmbeddingCostCalculation {
    // Pricing as of 2024 (in dollars per 1K tokens)
    const pricing: Record<string, number> = {
      'text-embedding-3-small': 0.00002,
      'text-embedding-3-large': 0.00013,
      'text-embedding-ada-002': 0.0001
    };

    const costPerThousandTokens = pricing[model] || pricing['text-embedding-3-small'];
    const totalCostDollars = (totalTokens / 1000) * costPerThousandTokens;
    const totalCostCents = Math.ceil(totalCostDollars * 100);

    return {
      model,
      totalTokens,
      costPerThousandTokens,
      totalCostCents,
      estimatedCostCents: totalCostCents
    };
  }

  /**
   * Aggregates results from multiple batches
   */
  private aggregateResults(
    results: EmbeddingGenerationResult[], 
    startTime: number
  ): EmbeddingGenerationResult {
    return {
      batchId: 'aggregated',
      successfulChunks: results.reduce((sum, r) => sum + r.successfulChunks, 0),
      failedChunks: results.reduce((sum, r) => sum + r.failedChunks, 0),
      totalCostCents: results.reduce((sum, r) => sum + r.totalCostCents, 0),
      processingTimeMs: Date.now() - startTime,
      embeddings: results.flatMap(r => r.embeddings),
      errors: results.flatMap(r => r.errors)
    };
  }

  /**
   * Gets batch processing status
   */
  async getBatchProcessingStatus(batchIds: string[]): Promise<BatchProcessingStatus> {
    const batches = await prisma.$queryRaw<EmbeddingBatch[]>`
      SELECT * FROM embedding_batches WHERE batch_id = ANY(${batchIds})
    `;

    const totalBatches = batches.length;
    const completedBatches = batches.filter(b => b.status === 'COMPLETED').length;
    const failedBatches = batches.filter(b => b.status === 'FAILED').length;
    const pendingBatches = batches.filter(b => b.status === 'PENDING' || b.status === 'PROCESSING').length;

    // Estimate time remaining based on average processing time
    const completedBatchesWithTime = batches.filter(b => b.status === 'COMPLETED' && b.processing_time_ms > 0);
    const avgProcessingTime = completedBatchesWithTime.length > 0 
      ? completedBatchesWithTime.reduce((sum, b) => sum + b.processing_time_ms, 0) / completedBatchesWithTime.length
      : 30000; // Default estimate of 30 seconds

    const estimatedTimeRemaining = pendingBatches * avgProcessingTime;

    return {
      totalBatches,
      completedBatches,
      failedBatches,
      pendingBatches,
      estimatedTimeRemaining,
      currentBatch: batches.find(b => b.status === 'PROCESSING')
    };
  }

  /**
   * Estimates token count for text (rough approximation)
   */
  private estimateTokenCount(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Generates unique batch ID
   */
  private generateBatchId(): string {
    return `batch_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }

  /**
   * Checks if error is due to rate limiting
   */
  private isRateLimitError(error: unknown): boolean {
    return error?.message?.includes('429') || 
           error?.message?.toLowerCase().includes('rate limit') ||
           error?.message?.toLowerCase().includes('too many requests');
  }

  /**
   * Utility method for delays
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}