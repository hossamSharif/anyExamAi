import { PrismaClient } from '@prisma/client'
import { searchSimilarContent } from './vector-search'
import {
  DuplicateQuestionPair,
  DuplicateDetectionResult,
  SimilarityAnalysis,
  DuplicateDetectionConfig,
  DuplicateManagementAction,
  DuplicateStats
} from '@/types/duplicate-detection'

const prisma = new PrismaClient()

export class DuplicateDetectionService {
  private readonly defaultConfig: DuplicateDetectionConfig = {
    similarity_threshold: 0.7,
    high_threshold: 0.9,
    medium_threshold: 0.7,
    include_cross_exam: true,
    ignore_question_types: [],
    batch_size: 50,
    use_vector_search: true
  }

  async detectDuplicates(
    exam_id?: string,
    config: Partial<DuplicateDetectionConfig> = {}
  ): Promise<DuplicateDetectionResult> {
    const detectionConfig = { ...this.defaultConfig, ...config }
    
    // Get questions to analyze
    const whereClause = exam_id 
      ? { exam_id } 
      : detectionConfig.include_cross_exam 
        ? {} 
        : { exam_id }
    
    const questions = await prisma.exam_questions.findMany({
      where: {
        ...whereClause,
        ...(detectionConfig.ignore_question_types.length > 0 && {
          question_type: {
            notIn: detectionConfig.ignore_question_types
          }
        })
      },
      include: {
        exam: true
      },
      orderBy: { created_at: 'desc' }
    })

    const result: DuplicateDetectionResult = {
      total_questions_analyzed: questions.length,
      duplicate_pairs_found: 0,
      high_similarity_pairs: 0,
      medium_similarity_pairs: 0,
      low_similarity_pairs: 0,
      detection_method: detectionConfig.use_vector_search ? 'VECTOR_SIMILARITY' : 'AUTOMATED',
      analysis_timestamp: new Date(),
      duplicate_pairs: []
    }

    if (questions.length < 2) {
      return result
    }

    // Process in batches to avoid memory issues
    const batches = this.createBatches(questions, detectionConfig.batch_size)
    
    for (const batch of batches) {
      const batchDuplicates = await this.detectDuplicatesInBatch(
        batch,
        questions,
        detectionConfig
      )
      result.duplicate_pairs.push(...batchDuplicates)
    }

    // Categorize results
    result.duplicate_pairs_found = result.duplicate_pairs.length
    
    for (const pair of result.duplicate_pairs) {
      if (pair.similarity_score >= detectionConfig.high_threshold) {
        result.high_similarity_pairs++
      } else if (pair.similarity_score >= detectionConfig.medium_threshold) {
        result.medium_similarity_pairs++
      } else {
        result.low_similarity_pairs++
      }
    }

    // Store results in database
    await this.storeDuplicateResults(result.duplicate_pairs, result.detection_method)

    return result
  }

  private async detectDuplicatesInBatch(
    batch: any[],
    allQuestions: any[],
    config: DuplicateDetectionConfig
  ): Promise<DuplicateQuestionPair[]> {
    const duplicates: DuplicateQuestionPair[] = []

    for (const question1 of batch) {
      // Find similar questions
      let similarQuestions: any[] = []

      if (config.use_vector_search) {
        // Use vector search for similarity
        similarQuestions = await this.findSimilarQuestionsVector(
          question1,
          allQuestions,
          config.similarity_threshold
        )
      } else {
        // Use text-based similarity
        similarQuestions = this.findSimilarQuestionsText(
          question1,
          allQuestions,
          config.similarity_threshold
        )
      }

      for (const question2 of similarQuestions) {
        // Skip self-comparison and already processed pairs
        if (question1.id >= question2.id) continue

        // Check if this pair already exists
        const existingPair = duplicates.find(d => 
          (d.question_id_1 === question1.id && d.question_id_2 === question2.id) ||
          (d.question_id_1 === question2.id && d.question_id_2 === question1.id)
        )
        
        if (existingPair) continue

        const similarity = await this.calculateDetailedSimilarity(question1, question2)
        
        if (similarity.overall_similarity >= config.similarity_threshold) {
          duplicates.push({
            id: `dup-${question1.id}-${question2.id}`,
            question_id_1: question1.id,
            question_id_2: question2.id,
            similarity_score: similarity.overall_similarity,
            detection_method: config.use_vector_search ? 'VECTOR_SIMILARITY' : 'AUTOMATED',
            status: 'PENDING',
            created_at: new Date(),
            updated_at: new Date(),
            question_1: {
              id: question1.id,
              question_text: question1.question_text,
              correct_answer: question1.correct_answer,
              question_type: question1.question_type,
              exam_id: question1.exam_id
            },
            question_2: {
              id: question2.id,
              question_text: question2.question_text,
              correct_answer: question2.correct_answer,
              question_type: question2.question_type,
              exam_id: question2.exam_id
            }
          })
        }
      }
    }

    return duplicates
  }

  private async findSimilarQuestionsVector(
    targetQuestion: any,
    allQuestions: any[],
    threshold: number
  ): Promise<any[]> {
    try {
      // Use the existing vector search functionality
      const searchResults = await searchSimilarContent(
        targetQuestion.question_text,
        { limit: 20, similarityThreshold: threshold }
      )
      
      // Filter to questions only and exclude self
      return allQuestions.filter(q => 
        q.id !== targetQuestion.id &&
        searchResults.some(r => r.content_text.includes(q.question_text.substring(0, 50)))
      )
    } catch (error) {
      console.error('Vector search failed, falling back to text similarity:', error)
      return this.findSimilarQuestionsText(targetQuestion, allQuestions, threshold)
    }
  }

  private findSimilarQuestionsText(
    targetQuestion: any,
    allQuestions: any[],
    threshold: number
  ): any[] {
    return allQuestions
      .filter(q => q.id !== targetQuestion.id)
      .map(q => ({
        question: q,
        similarity: this.calculateTextSimilarity(
          targetQuestion.question_text,
          q.question_text
        )
      }))
      .filter(item => item.similarity >= threshold)
      .map(item => item.question)
  }

  private async calculateDetailedSimilarity(
    question1: any,
    question2: any
  ): Promise<SimilarityAnalysis> {
    // Calculate different types of similarity
    const text_similarity = this.calculateTextSimilarity(
      question1.question_text,
      question2.question_text
    )
    
    const answer_similarity = this.calculateTextSimilarity(
      question1.correct_answer,
      question2.correct_answer
    )
    
    const concept_similarity = this.calculateConceptSimilarity(question1, question2)
    
    // Check similarity factors
    const similarity_factors = {
      exact_match: question1.question_text.toLowerCase() === question2.question_text.toLowerCase(),
      high_word_overlap: text_similarity > 0.8,
      similar_concepts: concept_similarity > 0.6,
      same_answer_pattern: answer_similarity > 0.7,
      same_difficulty_level: question1.difficulty_level === question2.difficulty_level
    }
    
    // Calculate overall similarity with weights
    const overall_similarity = (
      text_similarity * 0.5 +
      answer_similarity * 0.2 +
      concept_similarity * 0.2 +
      (similarity_factors.same_difficulty_level ? 0.1 : 0)
    )
    
    return {
      text_similarity,
      answer_similarity,
      concept_similarity,
      overall_similarity,
      similarity_factors
    }
  }

  private calculateTextSimilarity(text1: string, text2: string): number {
    if (!text1 || !text2) return 0
    
    const words1 = new Set(text1.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/))
    const words2 = new Set(text2.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/))
    
    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])
    
    return intersection.size / union.size
  }

  private calculateConceptSimilarity(question1: any, question2: any): number {
    // Extract key concepts from both questions
    const concepts1 = this.extractKeyConcepts(question1.question_text)
    const concepts2 = this.extractKeyConcepts(question2.question_text)
    
    if (concepts1.length === 0 || concepts2.length === 0) return 0
    
    const conceptSet1 = new Set(concepts1)
    const conceptSet2 = new Set(concepts2)
    
    const intersection = new Set([...conceptSet1].filter(x => conceptSet2.has(x)))
    const union = new Set([...conceptSet1, ...conceptSet2])
    
    return intersection.size / union.size
  }

  private extractKeyConcepts(text: string): string[] {
    // Simple concept extraction based on important terms
    const importantTerms = text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => 
        word.length > 4 && 
        !this.isStopWord(word) &&
        !this.isQuestionWord(word)
      )
    
    return [...new Set(importantTerms)]
  }

  private isStopWord(word: string): boolean {
    const stopWords = new Set([
      'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
      'from', 'about', 'into', 'through', 'during', 'before', 'after', 'above',
      'below', 'between', 'among', 'this', 'that', 'these', 'those', 'what',
      'which', 'when', 'where', 'how', 'why', 'who', 'whom', 'whose'
    ])
    return stopWords.has(word)
  }

  private isQuestionWord(word: string): boolean {
    const questionWords = new Set([
      'question', 'answer', 'following', 'correct', 'best', 'most', 'least',
      'choose', 'select', 'identify', 'determine', 'calculate', 'find'
    ])
    return questionWords.has(word)
  }

  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = []
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize))
    }
    return batches
  }

  private async storeDuplicateResults(
    duplicates: DuplicateQuestionPair[],
    detectionMethod: string
  ): Promise<void> {
    for (const duplicate of duplicates) {
      try {
        // Check if this pair already exists
        const existing = await prisma.duplicate_questions.findUnique({
          where: {
            question_id_1_question_id_2: {
              question_id_1: duplicate.question_id_1,
              question_id_2: duplicate.question_id_2
            }
          }
        })

        if (!existing) {
          await prisma.duplicate_questions.create({
            data: {
              question_id_1: duplicate.question_id_1,
              question_id_2: duplicate.question_id_2,
              similarity_score: duplicate.similarity_score,
              detection_method: detectionMethod,
              status: duplicate.status
            }
          })
        } else {
          // Update existing record if similarity score is higher
          if (duplicate.similarity_score > existing.similarity_score) {
            await prisma.duplicate_questions.update({
              where: { id: existing.id },
              data: {
                similarity_score: duplicate.similarity_score,
                detection_method: detectionMethod,
                updated_at: new Date()
              }
            })
          }
        }
      } catch (error) {
        console.error('Error storing duplicate result:', error)
      }
    }
  }

  async getDuplicateQuestions(
    status?: 'PENDING' | 'CONFIRMED' | 'DISMISSED',
    limit: number = 50
  ): Promise<DuplicateQuestionPair[]> {
    const whereClause = status ? { status } : {}
    
    const duplicates = await prisma.duplicate_questions.findMany({
      where: whereClause,
      take: limit,
      orderBy: { similarity_score: 'desc' },
      include: {
        question_1: true,
        question_2: true
      }
    })

    return duplicates.map(dup => ({
      id: dup.id,
      question_id_1: dup.question_id_1,
      question_id_2: dup.question_id_2,
      similarity_score: dup.similarity_score,
      detection_method: dup.detection_method as any,
      status: dup.status as any,
      reviewed_by: dup.reviewed_by,
      created_at: dup.created_at,
      updated_at: dup.updated_at,
      resolved_at: dup.resolved_at,
      question_1: {
        id: dup.question_1.id,
        question_text: dup.question_1.question_text,
        correct_answer: dup.question_1.correct_answer,
        question_type: dup.question_1.question_type,
        exam_id: dup.question_1.exam_id
      },
      question_2: {
        id: dup.question_2.id,
        question_text: dup.question_2.question_text,
        correct_answer: dup.question_2.correct_answer,
        question_type: dup.question_2.question_type,
        exam_id: dup.question_2.exam_id
      }
    }))
  }

  async manageDuplicate(
    duplicate_id: string,
    action: DuplicateManagementAction
  ): Promise<{ success: boolean; message: string }> {
    try {
      const duplicate = await prisma.duplicate_questions.findUnique({
        where: { id: duplicate_id }
      })

      if (!duplicate) {
        return { success: false, message: 'Duplicate not found' }
      }

      switch (action.action) {
        case 'MERGE':
          // Keep primary question, mark secondary for deletion
          if (!action.primary_question_id) {
            return { success: false, message: 'Primary question ID required for merge' }
          }
          
          const secondaryId = action.primary_question_id === duplicate.question_id_1 
            ? duplicate.question_id_2 
            : duplicate.question_id_1

          // Mark secondary question for deletion (soft delete)
          await prisma.exam_questions.update({
            where: { id: secondaryId },
            data: { 
              quality_flags: { 
                push: 'DUPLICATE_MERGED' 
              }
            }
          })
          break

        case 'DELETE':
          // Delete one of the questions
          if (!action.primary_question_id) {
            return { success: false, message: 'Question ID required for deletion' }
          }
          
          await prisma.exam_questions.delete({
            where: { id: action.primary_question_id }
          })
          break

        case 'KEEP_BOTH':
        case 'MARK_REVIEWED':
          // No action needed on questions
          break
      }

      // Update duplicate status
      const newStatus = action.action === 'KEEP_BOTH' ? 'DISMISSED' : 'CONFIRMED'
      await prisma.duplicate_questions.update({
        where: { id: duplicate_id },
        data: {
          status: newStatus,
          reviewed_by: action.reviewer_id,
          resolved_at: new Date(),
          updated_at: new Date()
        }
      })

      return { 
        success: true, 
        message: `Duplicate ${action.action.toLowerCase()} successfully` 
      }

    } catch (error) {
      console.error('Error managing duplicate:', error)
      return { 
        success: false, 
        message: 'Failed to manage duplicate' 
      }
    }
  }

  async getDuplicateStats(exam_id?: string): Promise<DuplicateStats> {
    const whereClause = exam_id ? {
      OR: [
        { question_1: { exam_id } },
        { question_2: { exam_id } }
      ]
    } : {}

    const duplicates = await prisma.duplicate_questions.findMany({
      where: whereClause
    })

    const stats: DuplicateStats = {
      total_duplicates: duplicates.length,
      pending_review: duplicates.filter(d => d.status === 'PENDING').length,
      confirmed_duplicates: duplicates.filter(d => d.status === 'CONFIRMED').length,
      dismissed_duplicates: duplicates.filter(d => d.status === 'DISMISSED').length,
      auto_resolved: 0,
      by_detection_method: {
        vector_similarity: duplicates.filter(d => d.detection_method === 'VECTOR_SIMILARITY').length,
        manual: duplicates.filter(d => d.detection_method === 'MANUAL').length,
        automated: duplicates.filter(d => d.detection_method === 'AUTOMATED').length
      },
      by_similarity_level: {
        high: duplicates.filter(d => d.similarity_score >= 0.9).length,
        medium: duplicates.filter(d => d.similarity_score >= 0.7 && d.similarity_score < 0.9).length,
        low: duplicates.filter(d => d.similarity_score < 0.7).length
      }
    }

    stats.auto_resolved = stats.confirmed_duplicates + stats.dismissed_duplicates

    return stats
  }

  async getQuestionDuplicates(question_id: string): Promise<DuplicateQuestionPair[]> {
    return await this.getDuplicateQuestions(undefined, 100).then(duplicates =>
      duplicates.filter(d => 
        d.question_id_1 === question_id || d.question_id_2 === question_id
      )
    )
  }

  getDefaultConfig(): DuplicateDetectionConfig {
    return { ...this.defaultConfig }
  }

  updateConfig(config: Partial<DuplicateDetectionConfig>): DuplicateDetectionConfig {
    Object.assign(this.defaultConfig, config)
    return { ...this.defaultConfig }
  }
}