import Anthropic from '@anthropic-ai/sdk'
import { redisCache, CacheKeyGenerator } from '@/lib/cache/redis-cache'

/**
 * Optimized Claude API service with request batching, caching, and token efficiency
 */

interface ClaudeRequestMetrics {
  requestId: string
  startTime: number
  endTime: number
  tokensUsed: number
  cacheHit: boolean
  batchSize: number
  promptTokens: number
  completionTokens: number
}

interface BatchedQuestion {
  id: string
  chunk: any
  questionType: string
  difficulty: string
  orderIndex: number
}

interface OptimizedClaudeConfig {
  enableCaching: boolean
  enableBatching: boolean
  batchSize: number
  maxRetries: number
  requestTimeout: number
  rateLimitBuffer: number // Buffer time between requests
}

class ClaudeAPIOptimizer {
  private static instance: ClaudeAPIOptimizer
  private anthropic: Anthropic
  private requestQueue: BatchedQuestion[] = []
  private processingQueue = false
  private rateLimitTracker = {
    requestsPerMinute: 0,
    tokensPerMinute: 0,
    lastResetTime: Date.now()
  }
  
  private readonly config: OptimizedClaudeConfig
  private readonly metrics: ClaudeRequestMetrics[] = []
  private readonly MAX_METRICS_HISTORY = 1000

  // Rate limits from Claude API
  private readonly RATE_LIMITS = {
    requestsPerMinute: 1000,
    tokensPerMinute: 40000
  }

  private constructor() {
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY || '',
    })

    this.config = {
      enableCaching: process.env.NODE_ENV === 'production',
      enableBatching: true,
      batchSize: parseInt(process.env.CLAUDE_BATCH_SIZE || '3'),
      maxRetries: 3,
      requestTimeout: 30000,
      rateLimitBuffer: 1000 // 1 second buffer
    }
  }

  public static getInstance(): ClaudeAPIOptimizer {
    if (!ClaudeAPIOptimizer.instance) {
      ClaudeAPIOptimizer.instance = new ClaudeAPIOptimizer()
    }
    return ClaudeAPIOptimizer.instance
  }

  /**
   * Generate questions with automatic batching and optimization
   */
  async generateQuestionsOptimized(
    questionPlans: BatchedQuestion[]
  ): Promise<any[]> {
    const startTime = Date.now()
    
    if (this.config.enableBatching && questionPlans.length > 1) {
      return await this.generateQuestionsBatched(questionPlans)
    } else {
      return await this.generateQuestionsIndividual(questionPlans)
    }
  }

  /**
   * Generate questions in optimized batches
   */
  private async generateQuestionsBatched(
    questionPlans: BatchedQuestion[]
  ): Promise<any[]> {
    const results: any[] = []
    const batches = this.createOptimalBatches(questionPlans)
    
    console.log(`Processing ${questionPlans.length} questions in ${batches.length} optimized batches`)

    for (const batch of batches) {
      try {
        // Check rate limits before processing
        await this.checkRateLimits(batch.length)
        
        const batchResults = await this.processBatch(batch)
        results.push(...batchResults)
        
        // Add delay to respect rate limits
        if (batches.indexOf(batch) < batches.length - 1) {
          await this.rateLimitDelay()
        }
        
      } catch (error) {
        console.error('Batch processing error:', error)
        
        // Fallback to individual processing for failed batch
        try {
          const fallbackResults = await this.generateQuestionsIndividual(batch)
          results.push(...fallbackResults)
        } catch (fallbackError) {
          console.error('Fallback processing also failed:', fallbackError)
        }
      }
    }

    return results
  }

  /**
   * Process a single batch of questions
   */
  private async processBatch(batch: BatchedQuestion[]): Promise<any[]> {
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const cacheKey = this.generateBatchCacheKey(batch)
    
    // Check cache first
    if (this.config.enableCaching) {
      const cached = await redisCache.get(cacheKey)
      if (cached) {
        console.log(`Cache hit for batch ${batchId}`)
        return cached
      }
    }

    // Create optimized batch prompt
    const batchPrompt = this.createOptimizedBatchPrompt(batch)
    
    const requestStart = performance.now()
    const response = await this.anthropic.messages.create({
      model: 'claude-3-haiku-20240307', // Use Haiku for better speed/cost ratio
      max_tokens: Math.min(4000, batch.length * 800), // Optimize token limits
      messages: [{
        role: 'user',
        content: batchPrompt
      }],
      temperature: 0.7,
      top_p: 0.9
    })
    const requestEnd = performance.now()

    // Track metrics
    this.recordMetrics({
      requestId: batchId,
      startTime: requestStart,
      endTime: requestEnd,
      tokensUsed: response.usage.input_tokens + response.usage.output_tokens,
      cacheHit: false,
      batchSize: batch.length,
      promptTokens: response.usage.input_tokens,
      completionTokens: response.usage.output_tokens
    })

    // Update rate limit tracking
    this.updateRateLimitTracking(1, response.usage.input_tokens + response.usage.output_tokens)

    // Parse batch response
    const questions = this.parseBatchResponse(response.content[0].text, batch)
    
    // Cache the result
    if (this.config.enableCaching && questions.length > 0) {
      await redisCache.set(cacheKey, questions, 3600) // 1 hour TTL
    }

    return questions
  }

  /**
   * Create optimized batch prompt that minimizes tokens while maintaining quality
   */
  private createOptimizedBatchPrompt(batch: BatchedQuestion[]): string {
    // Optimized prompt template that reduces token usage
    const baseInstructions = `Generate ${batch.length} exam questions using the format below. Be concise but clear.

Output JSON only:
{"questions": [
  {
    "id": "q1",
    "question_text": "question here",
    "correct_answer": "answer here",
    "multiple_choice_options": ["A) option1", "B) option2", "C) option3", "D) option4"],
    "explanation": "brief explanation",
    "difficulty_level": "EASY|MEDIUM|HARD",
    "quality_score": 0.85
  }
]}

Questions to generate:`

    let prompt = baseInstructions

    // Add content chunks with minimal context
    batch.forEach((item, index) => {
      const contentPreview = item.chunk.content_text.length > 300 
        ? item.chunk.content_text.substring(0, 300) + '...'
        : item.chunk.content_text

      prompt += `

${index + 1}. Type: ${item.questionType}, Difficulty: ${item.difficulty}
Content: "${contentPreview}"
Topic: ${item.chunk.topic || 'General'}`
    })

    return prompt
  }

  /**
   * Parse batch response and map to individual questions
   */
  private parseBatchResponse(responseText: string, batch: BatchedQuestion[]): any[] {
    try {
      // Extract JSON from response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        console.error('No JSON found in batch response')
        return []
      }

      const parsed = JSON.parse(jsonMatch[0])
      
      if (!parsed.questions || !Array.isArray(parsed.questions)) {
        console.error('Invalid batch response format')
        return []
      }

      // Map parsed questions back to original batch items
      return parsed.questions.slice(0, batch.length).map((question: any, index: number) => {
        const batchItem = batch[index]
        
        return {
          ...question,
          id: `q-${Date.now()}-${batchItem.id}`,
          source_chunk_id: batchItem.chunk.id,
          order_index: batchItem.orderIndex,
          points_possible: this.getPointsForDifficulty(question.difficulty_level),
          context_used: batchItem.chunk.content_text.substring(0, 200) + '...',
          generation_method: 'batched',
          batch_size: batch.length
        }
      })
      
    } catch (error) {
      console.error('Error parsing batch response:', error)
      return []
    }
  }

  /**
   * Generate questions individually with caching
   */
  private async generateQuestionsIndividual(
    questionPlans: BatchedQuestion[]
  ): Promise<any[]> {
    const results: any[] = []
    
    for (const plan of questionPlans) {
      try {
        await this.checkRateLimits(1)
        
        const cacheKey = this.generateQuestionCacheKey(plan)
        
        // Check cache
        if (this.config.enableCaching) {
          const cached = await redisCache.get(cacheKey)
          if (cached) {
            results.push(cached)
            continue
          }
        }

        const question = await this.generateSingleQuestion(plan)
        if (question) {
          results.push(question)
          
          // Cache individual result
          if (this.config.enableCaching) {
            await redisCache.set(cacheKey, question, 1800) // 30 minutes TTL
          }
        }
        
        // Rate limit delay
        await this.rateLimitDelay()
        
      } catch (error) {
        console.error(`Failed to generate question for ${plan.id}:`, error)
      }
    }

    return results
  }

  /**
   * Generate a single question with optimized prompt
   */
  private async generateSingleQuestion(plan: BatchedQuestion): Promise<any | null> {
    const requestId = `single_${Date.now()}_${plan.id}`
    const contentPreview = plan.chunk.content_text.length > 400 
      ? plan.chunk.content_text.substring(0, 400) + '...'
      : plan.chunk.content_text

    // Optimized single question prompt
    const prompt = `Create 1 ${plan.difficulty.toLowerCase()} ${plan.questionType.toLowerCase().replace('_', ' ')} question.

Content: "${contentPreview}"

JSON output only:
{
  "question_text": "question here",
  "correct_answer": "answer here",
  ${plan.questionType === 'MULTIPLE_CHOICE' ? '"multiple_choice_options": ["A) opt1", "B) opt2", "C) opt3", "D) opt4"],' : ''}
  "explanation": "brief explanation",
  "quality_score": 0.85
}`

    const requestStart = performance.now()
    
    const response = await this.anthropic.messages.create({
      model: 'claude-3-haiku-20240307',
      max_tokens: 600,
      messages: [{
        role: 'user',
        content: prompt
      }],
      temperature: 0.7
    })
    
    const requestEnd = performance.now()

    // Track metrics
    this.recordMetrics({
      requestId,
      startTime: requestStart,
      endTime: requestEnd,
      tokensUsed: response.usage.input_tokens + response.usage.output_tokens,
      cacheHit: false,
      batchSize: 1,
      promptTokens: response.usage.input_tokens,
      completionTokens: response.usage.output_tokens
    })

    this.updateRateLimitTracking(1, response.usage.input_tokens + response.usage.output_tokens)

    return this.parseSingleResponse(response.content[0].text, plan)
  }

  /**
   * Parse single question response
   */
  private parseSingleResponse(responseText: string, plan: BatchedQuestion): any | null {
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/)
      if (!jsonMatch) return null

      const questionData = JSON.parse(jsonMatch[0])
      
      return {
        ...questionData,
        id: `q-${Date.now()}-${plan.id}`,
        question_type: plan.questionType,
        difficulty_level: plan.difficulty,
        source_chunk_id: plan.chunk.id,
        order_index: plan.orderIndex,
        points_possible: this.getPointsForDifficulty(plan.difficulty),
        context_used: plan.chunk.content_text.substring(0, 200) + '...',
        generation_method: 'individual'
      }
      
    } catch (error) {
      console.error('Error parsing single response:', error)
      return null
    }
  }

  /**
   * Create optimal batches based on content similarity and complexity
   */
  private createOptimalBatches(questionPlans: BatchedQuestion[]): BatchedQuestion[][] {
    const batches: BatchedQuestion[][] = []
    const sortedPlans = [...questionPlans].sort((a, b) => {
      // Group by difficulty and question type for better context
      if (a.difficulty !== b.difficulty) {
        return a.difficulty.localeCompare(b.difficulty)
      }
      return a.questionType.localeCompare(b.questionType)
    })

    for (let i = 0; i < sortedPlans.length; i += this.config.batchSize) {
      const batch = sortedPlans.slice(i, i + this.config.batchSize)
      batches.push(batch)
    }

    return batches
  }

  /**
   * Rate limit management
   */
  private async checkRateLimits(requestCount: number): Promise<void> {
    this.resetRateLimitIfNeeded()
    
    if (this.rateLimitTracker.requestsPerMinute + requestCount >= this.RATE_LIMITS.requestsPerMinute) {
      const waitTime = 60000 - (Date.now() - this.rateLimitTracker.lastResetTime)
      console.log(`Rate limit reached, waiting ${waitTime}ms`)
      await new Promise(resolve => setTimeout(resolve, waitTime))
      this.resetRateLimitTracking()
    }
  }

  private async rateLimitDelay(): Promise<void> {
    // Intelligent delay based on current usage
    const usageRatio = this.rateLimitTracker.requestsPerMinute / this.RATE_LIMITS.requestsPerMinute
    const baseDelay = 1000 // 1 second base
    const dynamicDelay = Math.max(baseDelay * usageRatio, 500)
    
    await new Promise(resolve => setTimeout(resolve, dynamicDelay))
  }

  private resetRateLimitIfNeeded(): void {
    const now = Date.now()
    if (now - this.rateLimitTracker.lastResetTime >= 60000) {
      this.resetRateLimitTracking()
    }
  }

  private resetRateLimitTracking(): void {
    this.rateLimitTracker = {
      requestsPerMinute: 0,
      tokensPerMinute: 0,
      lastResetTime: Date.now()
    }
  }

  private updateRateLimitTracking(requests: number, tokens: number): void {
    this.rateLimitTracker.requestsPerMinute += requests
    this.rateLimitTracker.tokensPerMinute += tokens
  }

  /**
   * Cache key generation
   */
  private generateBatchCacheKey(batch: BatchedQuestion[]): string {
    const batchSignature = batch.map(item => ({
      contentHash: this.simpleHash(item.chunk.content_text),
      type: item.questionType,
      difficulty: item.difficulty
    }))
    
    return `claude_batch:${this.simpleHash(JSON.stringify(batchSignature))}`
  }

  private generateQuestionCacheKey(plan: BatchedQuestion): string {
    return `claude_question:${this.simpleHash(plan.chunk.content_text)}:${plan.questionType}:${plan.difficulty}`
  }

  private simpleHash(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash
    }
    return Math.abs(hash).toString(36)
  }

  /**
   * Metrics and monitoring
   */
  private recordMetrics(metrics: ClaudeRequestMetrics): void {
    this.metrics.push(metrics)
    if (this.metrics.length > this.MAX_METRICS_HISTORY) {
      this.metrics.shift()
    }
  }

  public getMetrics() {
    const recentMetrics = this.metrics.slice(-100) // Last 100 requests
    
    return {
      totalRequests: this.metrics.length,
      recentRequests: recentMetrics.length,
      averageResponseTime: recentMetrics.reduce((sum, m) => sum + (m.endTime - m.startTime), 0) / recentMetrics.length,
      totalTokensUsed: recentMetrics.reduce((sum, m) => sum + m.tokensUsed, 0),
      averageTokensPerRequest: recentMetrics.reduce((sum, m) => sum + m.tokensUsed, 0) / recentMetrics.length,
      cacheHitRate: (recentMetrics.filter(m => m.cacheHit).length / recentMetrics.length) * 100,
      averageBatchSize: recentMetrics.reduce((sum, m) => sum + m.batchSize, 0) / recentMetrics.length,
      rateLimitStatus: this.rateLimitTracker
    }
  }

  private getPointsForDifficulty(difficulty: string): number {
    const points = { 'EASY': 1, 'MEDIUM': 2, 'HARD': 3 }
    return points[difficulty as keyof typeof points] || 1
  }
}

// Export singleton instance
export const claudeAPIOptimizer = ClaudeAPIOptimizer.getInstance()

// Export convenience functions
export async function generateOptimizedQuestions(questionPlans: BatchedQuestion[]): Promise<any[]> {
  return await claudeAPIOptimizer.generateQuestionsOptimized(questionPlans)
}

export function getClaudeAPIMetrics() {
  return claudeAPIOptimizer.getMetrics()
}