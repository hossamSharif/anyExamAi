import type { 
  ExamConfiguration, 
  QuestionType, 
  DifficultyLevel 
} from '@/types/exam-configuration'
import type { RelevantContentChunk } from './vector-search'
import { claudeAPIOptimizer, generateOptimizedQuestions } from './claude-api-optimizer'

export interface GeneratedQuestion {
  id: string
  question_text: string
  question_type: QuestionType
  correct_answer: string
  multiple_choice_options?: string[]
  explanation?: string
  difficulty_level: DifficultyLevel
  source_chunk_id: string
  points_possible: number
  order_index: number
  context_used: string
  quality_score: number
}

export interface ExamGenerationResult {
  questions: GeneratedQuestion[]
  metadata: {
    totalGenerated: number
    averageQualityScore: number
    difficultyDistribution: Record<DifficultyLevel, number>
    typeDistribution: Record<QuestionType, number>
    generationTime: number
    tokensUsed: number
  }
  warnings?: string[]
  errors?: string[]
}

export interface ExamGenerationProgress {
  currentStep: string
  stepProgress: number
  overallProgress: number
  message: string
  questionsGenerated: number
  errors: string[]
}

/**
 * Main exam generation service integrating Claude API
 */
export class ExamGenerationService {
  private progressCallback?: (progress: ExamGenerationProgress) => void
  private generationStartTime: number = 0
  private totalTokensUsed: number = 0

  constructor(progressCallback?: (progress: ExamGenerationProgress) => void) {
    this.progressCallback = progressCallback
  }

  /**
   * Generate exam questions from content chunks using Claude API
   */
  async generateExam(
    configuration: ExamConfiguration,
    relevantChunks: RelevantContentChunk[]
  ): Promise<ExamGenerationResult> {
    this.generationStartTime = Date.now()
    this.totalTokensUsed = 0
    
    const errors: string[] = []
    const warnings: string[] = []
    const generatedQuestions: GeneratedQuestion[] = []

    try {
      // Step 1: Validate inputs
      this.updateProgress('INITIALIZING', 0, 5, 'Validating configuration and content...', 0, [])
      
      if (relevantChunks.length === 0) {
        throw new Error('No content chunks provided for question generation')
      }

      if (!process.env.ANTHROPIC_API_KEY) {
        throw new Error('Claude API key not configured')
      }

      // Step 2: Distribute questions across content chunks and types
      this.updateProgress('PLANNING', 10, 15, 'Planning question distribution...', 0, [])
      
      const questionPlan = this.planQuestionDistribution(configuration, relevantChunks)
      
      // Step 3: Generate questions using optimized Claude API
      this.updateProgress('GENERATING_QUESTIONS', 15, 80, 'Generating questions with optimized Claude API...', 0, [])
      
      try {
        // Convert question plan to optimized format
        const batchedQuestions = questionPlan.map((plan, index) => ({
          id: `plan_${index}`,
          chunk: plan.chunk,
          questionType: plan.questionType,
          difficulty: plan.difficulty,
          orderIndex: plan.orderIndex
        }))

        // Generate questions using optimized API
        const optimizedQuestions = await generateOptimizedQuestions(batchedQuestions)
        generatedQuestions.push(...optimizedQuestions)
        
        const questionsGenerated = optimizedQuestions.length
        this.updateProgress(
          'GENERATING_QUESTIONS', 
          80, 
          80, 
          `Generated ${questionsGenerated}/${configuration.questionCount} questions using optimized API`,
          questionsGenerated,
          errors
        )
        
      } catch (error) {
        const errorMessage = `Optimized question generation failed: ${error.message}`
        errors.push(errorMessage)
        console.error(errorMessage, error)
        
        // Fallback to individual generation if batch fails
        try {
          console.log('Falling back to individual question generation...')
          const fallbackQuestions = await this.generateQuestionsFallback(questionPlan)
          generatedQuestions.push(...fallbackQuestions)
        } catch (fallbackError) {
          errors.push(`Fallback generation also failed: ${fallbackError.message}`)
        }
      }

      // Step 4: Validate and score questions
      this.updateProgress('VALIDATING_QUESTIONS', 80, 95, 'Validating and scoring questions...', questionsGenerated, errors)
      
      const validatedQuestions = await this.validateAndScoreQuestions(generatedQuestions)
      
      // Step 5: Final quality checks and ordering
      this.updateProgress('FINALIZING', 95, 100, 'Finalizing exam structure...', questionsGenerated, errors)
      
      const finalQuestions = this.finalizeQuestionOrder(validatedQuestions, configuration)
      
      // Calculate metadata
      const generationTime = Date.now() - this.generationStartTime
      const metadata = this.calculateMetadata(finalQuestions, generationTime)
      
      this.updateProgress('COMPLETED', 100, 100, 'Exam generation completed!', finalQuestions.length, errors)
      
      return {
        questions: finalQuestions,
        metadata,
        warnings: warnings.length > 0 ? warnings : undefined,
        errors: errors.length > 0 ? errors : undefined
      }
      
    } catch (error) {
      const errorMessage = `Exam generation failed: ${error.message}`
      errors.push(errorMessage)
      console.error(errorMessage, error)
      
      this.updateProgress('ERROR', 0, 0, errorMessage, generatedQuestions.length, errors)
      
      throw new Error(errorMessage)
    }
  }

  /**
   * Plan the distribution of questions across content chunks and types
   */
  private planQuestionDistribution(
    configuration: ExamConfiguration,
    chunks: RelevantContentChunk[]
  ) {
    const { questionCount, difficultyDistribution, questionTypePreferences } = configuration
    
    // Calculate questions per difficulty level
    const questionsPerDifficulty = {
      EASY: Math.round((questionCount * difficultyDistribution.easy) / 100),
      MEDIUM: Math.round((questionCount * difficultyDistribution.medium) / 100),
      HARD: Math.round((questionCount * difficultyDistribution.hard) / 100)
    }
    
    // Adjust for rounding errors
    const totalPlanned = Object.values(questionsPerDifficulty).reduce((sum, count) => sum + count, 0)
    const difference = questionCount - totalPlanned
    if (difference !== 0) {
      questionsPerDifficulty.MEDIUM += difference
    }
    
    // Get enabled question types
    const enabledTypes = Object.entries(questionTypePreferences)
      .filter(([_, enabled]) => enabled)
      .map(([type, _]) => type.toUpperCase() as QuestionType)
    
    // Create question plan
    const questionPlan: Array<{
      chunk: RelevantContentChunk
      questionType: QuestionType
      difficulty: DifficultyLevel
      orderIndex: number
    }> = []
    
    let orderIndex = 0
    
    // Distribute questions across difficulty levels
    Object.entries(questionsPerDifficulty).forEach(([difficulty, count]) => {
      const difficultyLevel = difficulty as DifficultyLevel
      
      // Filter chunks by difficulty
      const relevantChunks = chunks.filter(chunk => {
        const chunkDifficulty = this.normalizeDifficulty(chunk.difficulty_level)
        return chunkDifficulty === difficultyLevel
      })
      
      // If no chunks for this difficulty, use any available chunks
      const chunksToUse = relevantChunks.length > 0 ? relevantChunks : chunks
      
      for (let i = 0; i < count; i++) {
        const chunkIndex = i % chunksToUse.length
        const questionType = enabledTypes[i % enabledTypes.length]
        
        questionPlan.push({
          chunk: chunksToUse[chunkIndex],
          questionType,
          difficulty: difficultyLevel,
          orderIndex: orderIndex++
        })
      }
    })
    
    return questionPlan
  }

  /**
   * Fallback question generation using individual requests
   */
  private async generateQuestionsFallback(
    questionPlans: Array<{
      chunk: RelevantContentChunk
      questionType: QuestionType
      difficulty: DifficultyLevel
      orderIndex: number
    }>
  ): Promise<GeneratedQuestion[]> {
    const questions: GeneratedQuestion[] = []
    
    console.log(`Generating ${questionPlans.length} questions individually as fallback`)
    
    for (const plan of questionPlans) {
      try {
        const question = await this.generateSingleQuestionFallback(plan)
        if (question) {
          questions.push(question)
        }
        
        // Add delay to respect rate limits
        await new Promise(resolve => setTimeout(resolve, 1500))
        
      } catch (error) {
        console.error(`Fallback generation failed for chunk ${plan.chunk.id}:`, error)
      }
    }
    
    return questions
  }
  
  /**
   * Generate a single question as fallback
   */
  private async generateSingleQuestionFallback(plan: {
    chunk: RelevantContentChunk
    questionType: QuestionType
    difficulty: DifficultyLevel
    orderIndex: number
  }): Promise<GeneratedQuestion | null> {
    try {
      // Use the optimized prompt from the new service
      const prompt = this.buildOptimizedPrompt(plan.chunk, plan.questionType, plan.difficulty)
      
      // Initialize a basic Anthropic client for fallback
      const Anthropic = require('@anthropic-ai/sdk')
      const anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY || '',
      })
      
      const response = await anthropic.messages.create({
        model: 'claude-3-haiku-20240307', // Use faster, cheaper model for fallback
        max_tokens: 600,
        messages: [{
          role: 'user',
          content: prompt
        }],
        temperature: 0.7
      })
      
      this.totalTokensUsed += response.usage.input_tokens + response.usage.output_tokens
      
      return this.parseQuestionResponse(response.content[0].text, plan)
      
    } catch (error) {
      console.error('Single question fallback failed:', error)
      return null
    }
  }

  /**
   * Build optimized AI prompt for question generation (used by fallback)
   */
  private buildOptimizedPrompt(
    chunk: RelevantContentChunk,
    questionType: QuestionType,
    difficulty: DifficultyLevel
  ): string {
    const contentPreview = chunk.content_text.length > 400 
      ? chunk.content_text.substring(0, 400) + '...'
      : chunk.content_text

    return `Create 1 ${difficulty.toLowerCase()} ${questionType.toLowerCase().replace('_', ' ')} question.

Content: "${contentPreview}"

JSON output only:
{
  "question_text": "question here",
  "correct_answer": "answer here",
  ${questionType === 'MULTIPLE_CHOICE' ? '"multiple_choice_options": ["A) opt1", "B) opt2", "C) opt3", "D) opt4"],' : ''}
  "explanation": "brief explanation",
  "quality_score": 0.85
}`
  }

  /**
   * Build AI prompt for question generation (legacy method)
   */
  private buildPrompt(
    chunk: RelevantContentChunk,
    questionType: QuestionType,
    difficulty: DifficultyLevel
  ): string {
    const basePrompt = `
You are an expert educational content creator. Create a single, high-quality ${difficulty.toLowerCase()} ${questionType.toLowerCase().replace('_', ' ')} question based on the provided content.

Content Context:
${chunk.content_text}

Requirements:
- Difficulty: ${difficulty}
- Question Type: ${questionType}
- Focus on the key concepts from the content
- Ensure the question is clear, unambiguous, and educational
- Make sure the correct answer is definitively supported by the content
${questionType === 'MULTIPLE_CHOICE' ? '- Provide exactly 4 answer options (A, B, C, D) with only one correct answer\n- Include plausible but incorrect distractors' : ''}
${questionType === 'SHORT_ANSWER' ? '- Expected answer should be 1-3 sentences' : ''}
${questionType === 'ESSAY' ? '- Question should require analytical thinking and detailed response' : ''}

Output Format (JSON):
{
  "question_text": "Your question here",
  "correct_answer": "The correct answer",${questionType === 'MULTIPLE_CHOICE' ? '\n  "multiple_choice_options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],' : ''}
  "explanation": "Brief explanation of why this is the correct answer (2-3 sentences)",
  "key_concepts": ["concept1", "concept2"],
  "quality_notes": "Brief self-assessment of question quality"
}

Create exactly one question. Respond only with valid JSON.`

    return basePrompt.trim()
  }

  /**
   * Parse Claude's response into structured question data
   */
  private parseQuestionResponse(
    responseText: string,
    plan: {
      chunk: RelevantContentChunk
      questionType: QuestionType
      difficulty: DifficultyLevel
      orderIndex: number
    }
  ): GeneratedQuestion | null {
    try {
      // Clean the response and extract JSON
      const jsonMatch = responseText.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        console.error('No JSON found in Claude response:', responseText)
        return null
      }
      
      const questionData = JSON.parse(jsonMatch[0])
      
      // Validate required fields
      if (!questionData.question_text || !questionData.correct_answer) {
        console.error('Missing required fields in question data:', questionData)
        return null
      }
      
      // Calculate quality score based on various factors
      const qualityScore = this.calculateQuestionQuality(questionData, plan.chunk)
      
      return {
        id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        question_text: questionData.question_text,
        question_type: plan.questionType,
        correct_answer: questionData.correct_answer,
        multiple_choice_options: questionData.multiple_choice_options || null,
        explanation: questionData.explanation || null,
        difficulty_level: plan.difficulty,
        source_chunk_id: plan.chunk.id,
        points_possible: this.getPointsForDifficulty(plan.difficulty),
        order_index: plan.orderIndex,
        context_used: plan.chunk.content_text.substring(0, 200) + '...',
        quality_score: qualityScore
      }
      
    } catch (error) {
      console.error('Error parsing question response:', error, responseText)
      return null
    }
  }

  /**
   * Calculate quality score for a generated question
   */
  private calculateQuestionQuality(questionData: any, chunk: RelevantContentChunk): number {
    let score = 0.5 // Base score
    
    // Question text quality
    if (questionData.question_text.length > 20 && questionData.question_text.length < 500) {
      score += 0.1
    }
    
    // Has explanation
    if (questionData.explanation && questionData.explanation.length > 10) {
      score += 0.1
    }
    
    // Content relevance (simple keyword matching)
    const questionWords = questionData.question_text.toLowerCase().split(/\s+/)
    const chunkWords = chunk.content_text.toLowerCase().split(/\s+/)
    const overlap = questionWords.filter(word => chunkWords.includes(word)).length
    const relevanceScore = Math.min(overlap / questionWords.length, 0.3)
    score += relevanceScore
    
    // Multiple choice validation
    if (questionData.multiple_choice_options) {
      if (Array.isArray(questionData.multiple_choice_options) && 
          questionData.multiple_choice_options.length === 4) {
        score += 0.1
      }
    }
    
    return Math.min(score, 1.0)
  }

  /**
   * Validate and score all generated questions
   */
  private async validateAndScoreQuestions(
    questions: GeneratedQuestion[]
  ): Promise<GeneratedQuestion[]> {
    return questions.filter(question => {
      // Basic validation
      if (!question.question_text || !question.correct_answer) {
        return false
      }
      
      // Multiple choice validation
      if (question.question_type === 'MULTIPLE_CHOICE') {
        if (!question.multiple_choice_options || question.multiple_choice_options.length !== 4) {
          return false
        }
      }
      
      // Quality threshold
      return question.quality_score >= 0.4
    })
  }

  /**
   * Finalize question ordering and numbering
   */
  private finalizeQuestionOrder(
    questions: GeneratedQuestion[],
    configuration: ExamConfiguration
  ): GeneratedQuestion[] {
    // Sort by difficulty (easy first) then by quality score
    return questions
      .sort((a, b) => {
        const difficultyOrder = { EASY: 1, MEDIUM: 2, HARD: 3 }
        const diffDiff = difficultyOrder[a.difficulty_level] - difficultyOrder[b.difficulty_level]
        if (diffDiff !== 0) return diffDiff
        return b.quality_score - a.quality_score
      })
      .map((question, index) => ({
        ...question,
        order_index: index + 1
      }))
      .slice(0, configuration.questionCount) // Ensure exact count
  }

  /**
   * Calculate generation metadata
   */
  private calculateMetadata(
    questions: GeneratedQuestion[],
    generationTime: number
  ) {
    const difficultyDistribution = questions.reduce((acc, q) => {
      acc[q.difficulty_level] = (acc[q.difficulty_level] || 0) + 1
      return acc
    }, {} as Record<DifficultyLevel, number>)
    
    const typeDistribution = questions.reduce((acc, q) => {
      acc[q.question_type] = (acc[q.question_type] || 0) + 1
      return acc
    }, {} as Record<QuestionType, number>)
    
    const averageQualityScore = questions.reduce((sum, q) => sum + q.quality_score, 0) / questions.length
    
    return {
      totalGenerated: questions.length,
      averageQualityScore: Math.round(averageQualityScore * 100) / 100,
      difficultyDistribution,
      typeDistribution,
      generationTime,
      tokensUsed: this.totalTokensUsed
    }
  }

  /**
   * Helper methods
   */
  private normalizeDifficulty(difficulty: string | null): DifficultyLevel {
    if (!difficulty) return 'MEDIUM'
    
    const lower = difficulty.toLowerCase()
    if (lower.includes('beginner') || lower.includes('easy')) return 'EASY'
    if (lower.includes('advanced') || lower.includes('hard')) return 'HARD'
    return 'MEDIUM'
  }

  private getPointsForDifficulty(difficulty: DifficultyLevel): number {
    const points = { EASY: 1, MEDIUM: 2, HARD: 3 }
    return points[difficulty]
  }

  private updateProgress(
    step: string,
    stepProgress: number,
    overallProgress: number,
    message: string,
    questionsGenerated: number,
    errors: string[]
  ) {
    if (this.progressCallback) {
      this.progressCallback({
        currentStep: step,
        stepProgress,
        overallProgress,
        message,
        questionsGenerated,
        errors: [...errors]
      })
    }
  }
}