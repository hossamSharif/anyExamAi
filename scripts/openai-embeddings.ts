import { OpenAI } from 'openai'
import { config } from '../src/lib/config.js'
import { ContentChunk } from './content-chunking.js'
import { EMBEDDING_CONFIG, TOKEN_CONFIG } from './constants.js'

// Embedding request/response interfaces
export interface EmbeddingRequest {
  text: string
  chunkId: string
  metadata?: Record<string, any>
}

export interface EmbeddingResponse {
  chunkId: string
  embedding: number[]
  tokenCount: number
  success: boolean
  error?: string
}

export interface BatchProcessingResult {
  successful: EmbeddingResponse[]
  failed: Array<{ chunkId: string; error: string }>
  totalProcessed: number
  totalTokensUsed: number
  processingTimeMs: number
  cost: number
}

// Progress tracking for batch processing
export interface ProcessingProgress {
  totalBatches: number
  completedBatches: number
  totalChunks: number
  processedChunks: number
  failedChunks: number
  currentBatchSize: number
  estimatedTimeRemaining: number
  tokensUsed: number
  estimatedCost: number
}

export class OpenAIEmbeddingsService {
  private client: OpenAI
  private readonly MODEL = EMBEDDING_CONFIG.MODEL
  private readonly MAX_BATCH_SIZE = EMBEDDING_CONFIG.MAX_BATCH_SIZE
  private readonly RATE_LIMIT_RPM = EMBEDDING_CONFIG.RATE_LIMIT_RPM
  private readonly EMBEDDING_DIMENSIONS = EMBEDDING_CONFIG.DIMENSIONS
  private readonly COST_PER_TOKEN = EMBEDDING_CONFIG.COST_PER_TOKEN

  // Rate limiting variables
  private requestQueue: Array<() => Promise<any>> = []
  private isProcessing = false
  private lastRequestTime = 0
  private requestCount = 0
  private windowStartTime = Date.now()

  constructor() {
    if (!config.ai.openaiApiKey) {
      throw new Error('OpenAI API key not configured. Please set OPENAI_API_KEY environment variable.')
    }

    this.client = new OpenAI({
      apiKey: config.ai.openaiApiKey
    })
  }

  /**
   * Set up OpenAI API client with error handling and retries
   */
  async testConnection(): Promise<{ success: boolean; error?: string }> {
    try {
      // Test with a simple embedding request
      const response = await this.client.embeddings.create({
        model: this.MODEL,
        input: 'test connection',
        encoding_format: 'float'
      })

      if (response.data && response.data.length > 0) {
        return { success: true }
      } else {
        return { success: false, error: 'No embedding data received' }
      }
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  /**
   * Implement batch processing for multiple content chunks
   */
  async processBatchEmbeddings(
    requests: EmbeddingRequest[],
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<BatchProcessingResult> {
    const startTime = Date.now()
    const batches = this.createBatches(requests)
    const results: EmbeddingResponse[] = []
    const errors: Array<{ chunkId: string; error: string }> = []
    let totalTokens = 0

    console.log(`Processing ${requests.length} embeddings in ${batches.length} batches`)

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex]
      
      // Update progress
      if (onProgress) {
        const progress: ProcessingProgress = {
          totalBatches: batches.length,
          completedBatches: batchIndex,
          totalChunks: requests.length,
          processedChunks: results.length,
          failedChunks: errors.length,
          currentBatchSize: batch.length,
          estimatedTimeRemaining: this.estimateRemainingTime(batchIndex, batches.length, startTime),
          tokensUsed: totalTokens,
          estimatedCost: totalTokens * this.COST_PER_TOKEN
        }
        onProgress(progress)
      }

      try {
        // Apply rate limiting
        await this.applyRateLimit()
        
        // Process batch with retry logic
        const batchResult = await this.processSingleBatch(batch)
        
        // Separate successful and failed results
        batchResult.forEach(result => {
          if (result.success) {
            results.push(result)
            totalTokens += result.tokenCount
          } else {
            errors.push({ chunkId: result.chunkId, error: result.error || 'Unknown error' })
          }
        })

        console.log(`Batch ${batchIndex + 1}/${batches.length} completed. Success: ${batchResult.filter(r => r.success).length}, Failed: ${batchResult.filter(r => !r.success).length}`)

      } catch (error) {
        console.error(`Batch ${batchIndex + 1} failed:`, error)
        
        // Add all batch items to errors
        batch.forEach(request => {
          errors.push({ 
            chunkId: request.chunkId, 
            error: error instanceof Error ? error.message : 'Batch processing failed'
          })
        })
      }

      // Small delay between batches to be respectful to the API
      if (batchIndex < batches.length - 1) {
        await this.delay(100)
      }
    }

    const processingTime = Date.now() - startTime
    const cost = totalTokens * this.COST_PER_TOKEN

    return {
      successful: results,
      failed: errors,
      totalProcessed: results.length + errors.length,
      totalTokensUsed: totalTokens,
      processingTimeMs: processingTime,
      cost
    }
  }

  /**
   * Add embedding generation workflow with progress tracking
   */
  async generateEmbeddingsForChunks(
    chunks: ContentChunk[],
    metadata: Record<string, any> = {},
    onProgress?: (progress: ProcessingProgress) => void
  ): Promise<BatchProcessingResult> {
    // Convert chunks to embedding requests
    const requests: EmbeddingRequest[] = chunks.map(chunk => ({
      text: chunk.text,
      chunkId: chunk.chunkIndex.toString(),
      metadata: {
        ...metadata,
        tokenCount: chunk.tokenCount,
        semanticMarkers: chunk.semanticMarkers,
        preservedBoundaries: chunk.preservedBoundaries
      }
    }))

    return this.processBatchEmbeddings(requests, onProgress)
  }

  /**
   * Generate embeddings for single text with retry logic
   */
  async generateSingleEmbedding(
    text: string,
    maxRetries: number = 3
  ): Promise<EmbeddingResponse> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.applyRateLimit()
        
        const response = await this.client.embeddings.create({
          model: this.MODEL,
          input: text,
          encoding_format: 'float'
        })

        if (response.data && response.data.length > 0) {
          return {
            chunkId: 'single',
            embedding: response.data[0].embedding,
            tokenCount: response.usage?.total_tokens || this.estimateTokens(text),
            success: true
          }
        } else {
          throw new Error('No embedding data received')
        }
      } catch (error) {
        console.warn(`Embedding attempt ${attempt}/${maxRetries} failed:`, error)
        
        if (attempt === maxRetries) {
          return {
            chunkId: 'single',
            embedding: [],
            tokenCount: 0,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          }
        }
        
        // Exponential backoff
        await this.delay(Math.pow(2, attempt) * 1000)
      }
    }

    // This should never be reached, but TypeScript requires it
    return {
      chunkId: 'single',
      embedding: [],
      tokenCount: 0,
      success: false,
      error: 'Max retries exceeded'
    }
  }

  // Private helper methods

  /**
   * Create batches respecting API limits
   */
  private createBatches(requests: EmbeddingRequest[]): EmbeddingRequest[][] {
    const batches: EmbeddingRequest[][] = []
    
    for (let i = 0; i < requests.length; i += this.MAX_BATCH_SIZE) {
      batches.push(requests.slice(i, i + this.MAX_BATCH_SIZE))
    }
    
    return batches
  }

  /**
   * Process a single batch with error handling
   */
  private async processSingleBatch(batch: EmbeddingRequest[]): Promise<EmbeddingResponse[]> {
    try {
      const texts = batch.map(req => req.text)
      
      const response = await this.client.embeddings.create({
        model: this.MODEL,
        input: texts,
        encoding_format: 'float'
      })

      const results: EmbeddingResponse[] = []
      
      for (let i = 0; i < batch.length; i++) {
        const request = batch[i]
        
        if (i < response.data.length) {
          results.push({
            chunkId: request.chunkId,
            embedding: response.data[i].embedding,
            tokenCount: Math.ceil((response.usage?.total_tokens || 0) / batch.length),
            success: true
          })
        } else {
          results.push({
            chunkId: request.chunkId,
            embedding: [],
            tokenCount: 0,
            success: false,
            error: 'No embedding data for this index'
          })
        }
      }
      
      return results
    } catch (error) {
      // Return errors for all items in the batch
      return batch.map(request => ({
        chunkId: request.chunkId,
        embedding: [],
        tokenCount: 0,
        success: false,
        error: error instanceof Error ? error.message : 'Batch processing error'
      }))
    }
  }

  /**
   * Apply rate limiting based on OpenAI limits
   */
  private async applyRateLimit(): Promise<void> {
    const now = Date.now()
    
    // Reset window if more than 1 minute has passed
    if (now - this.windowStartTime >= 60000) {
      this.requestCount = 0
      this.windowStartTime = now
    }
    
    // If we're at the rate limit, wait
    if (this.requestCount >= this.RATE_LIMIT_RPM) {
      const waitTime = 60000 - (now - this.windowStartTime)
      if (waitTime > 0) {
        console.log(`Rate limit reached. Waiting ${waitTime}ms...`)
        await this.delay(waitTime)
        this.requestCount = 0
        this.windowStartTime = Date.now()
      }
    }
    
    // Minimum delay between requests
    const timeSinceLastRequest = now - this.lastRequestTime
    const minInterval = 60000 / this.RATE_LIMIT_RPM // Spread requests evenly
    
    if (timeSinceLastRequest < minInterval) {
      await this.delay(minInterval - timeSinceLastRequest)
    }
    
    this.requestCount++
    this.lastRequestTime = Date.now()
  }

  /**
   * Estimate remaining processing time
   */
  private estimateRemainingTime(
    currentBatch: number,
    totalBatches: number,
    startTime: number
  ): number {
    if (currentBatch === 0) return 0
    
    const elapsed = Date.now() - startTime
    const avgTimePerBatch = elapsed / currentBatch
    const remainingBatches = totalBatches - currentBatch
    
    return remainingBatches * avgTimePerBatch
  }

  /**
   * Estimate token count for text using standardized ratio
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.split(/\s+/).length * TOKEN_CONFIG.WORDS_TO_TOKENS_RATIO)
  }

  /**
   * Simple delay utility
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Get service statistics
   */
  getServiceStats(): {
    model: string
    maxBatchSize: number
    rateLimitRPM: number
    costPerToken: number
    embeddingDimensions: number
  } {
    return {
      model: this.MODEL,
      maxBatchSize: this.MAX_BATCH_SIZE,
      rateLimitRPM: this.RATE_LIMIT_RPM,
      costPerToken: this.COST_PER_TOKEN,
      embeddingDimensions: this.EMBEDDING_DIMENSIONS
    }
  }
}

export default OpenAIEmbeddingsService