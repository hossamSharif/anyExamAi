import { z } from 'zod'
import { router, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'
import { ExamGenerationService } from '@/lib/services/exam-generator'
import { QuestionQualityService } from '@/lib/services/question-quality'
import { DuplicateDetectionService } from '@/lib/services/duplicate-detection'
import { searchSimilarContent } from '@/lib/services/vector-search'
import type { ExamConfiguration } from '@/types/exam-configuration'

export const examsRouter = router({
  // Generate exam from document
  generate: protectedProcedure
    .input(z.object({
      documentId: z.string(),
      questionCount: z.number().min(5).max(50).default(10),
      difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      questionTypes: z.array(z.enum(['multiple_choice', 'true_false', 'short_answer'])).default(['multiple_choice'])
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { documentId, questionCount, difficulty, questionTypes } = input
        const { userId } = ctx

        // Verify document exists and belongs to user
        const document = await prisma.documents.findFirst({
          where: {
            id: documentId,
            user_id: userId,
            processing_status: 'COMPLETED'
          }
        })

        if (!document) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Document not found or not fully processed'
          })
        }

        // Create exam record
        const exam = await prisma.exams.create({
          data: {
            user_id: userId,
            title: `Exam from ${document.filename}`,
            content_source: 'document',
            question_count: questionCount,
            estimated_duration_minutes: Math.ceil(questionCount * 1.5),
            source_content_ids: { documentId, difficulty, questionTypes },
            is_active: true,
          }
        })

        // TODO: Queue exam generation job
        // This would typically trigger AI processing to generate questions

        return {
          examId: exam.id,
          status: 'GENERATING',
          questionCount,
          difficulty,
          estimatedCompletionTime: exam.estimated_duration_minutes
        }
      } catch (error) {
        console.error('Generate exam error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to generate exam'
        })
      }
    }),

  // List user's exams
  list: protectedProcedure
    .input(z.object({
      limit: z.number().min(1).max(100).default(10),
      offset: z.number().min(0).default(0)
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { userId } = ctx
        const { limit, offset } = input

        const exams = await prisma.exams.findMany({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
          take: limit,
          skip: offset
        })

        const total = await prisma.exams.count({
          where: { user_id: userId }
        })

        return {
          exams: exams.map(exam => ({
            id: exam.id,
            title: exam.title,
            questionCount: exam.question_count,
            estimatedDuration: exam.estimated_duration_minutes,
            contentSource: exam.content_source,
            isActive: exam.is_active,
            createdAt: exam.created_at
          })),
          total,
          hasMore: (offset + limit) < total
        }
      } catch (error) {
        console.error('List exams error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch exams'
        })
      }
    }),

  // Get exam by ID
  getById: protectedProcedure
    .input(z.object({
      examId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { examId } = input
        const { userId } = ctx

        const exam = await prisma.exams.findFirst({
          where: {
            id: examId,
            user_id: userId
          },
          include: {
            questions: {
              select: {
                id: true,
                question_text: true,
                question_type: true,
                multiple_choice_options: true,
                correct_answer: true,
                explanation: true,
                difficulty_level: true
              }
            }
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found'
          })
        }

        return {
          id: exam.id,
          title: exam.title,
          questionCount: exam.question_count,
          estimatedDuration: exam.estimated_duration_minutes,
          contentSource: exam.content_source,
          isActive: exam.is_active,
          createdAt: exam.created_at,
          questions: exam.questions.map(q => ({
            id: q.id,
            questionText: q.question_text,
            questionType: q.question_type,
            options: q.multiple_choice_options,
            correctAnswer: q.correct_answer,
            explanation: q.explanation,
            difficulty: q.difficulty_level
          }))
        }
      } catch (error) {
        console.error('Get exam by ID error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch exam'
        })
      }
    }),

  // Delete exam
  delete: protectedProcedure
    .input(z.object({
      examId: z.string()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { examId } = input
        const { userId } = ctx

        // Verify exam exists and belongs to user
        const exam = await prisma.exams.findFirst({
          where: {
            id: examId,
            user_id: userId
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found'
          })
        }

        // Delete exam and related data
        await prisma.exams.delete({
          where: { id: examId }
        })

        return { success: true }
      } catch (error) {
        console.error('Delete exam error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to delete exam'
        })
      }
    }),

  // Create exam from curated content
  createFromCuratedContent: protectedProcedure
    .input(z.object({
      configuration: z.object({
        questionCount: z.number().min(5).max(50),
        estimatedDurationMinutes: z.number(),
        difficultyDistribution: z.object({
          easy: z.number().min(0).max(100),
          medium: z.number().min(0).max(100),
          hard: z.number().min(0).max(100)
        }),
        questionTypePreferences: z.object({
          multipleChoice: z.boolean(),
          shortAnswer: z.boolean(),
          essay: z.boolean()
        }),
        selectedTopics: z.array(z.string()).min(1)
      }),
      examTitle: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { configuration, examTitle } = input
        const { userId } = ctx

        // Validate configuration
        const totalDifficulty = 
          configuration.difficultyDistribution.easy + 
          configuration.difficultyDistribution.medium + 
          configuration.difficultyDistribution.hard
        
        if (Math.abs(totalDifficulty - 100) > 1) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Difficulty distribution must add up to 100%'
          })
        }

        const hasEnabledQuestionTypes = Object.values(configuration.questionTypePreferences).some(enabled => enabled)
        if (!hasEnabledQuestionTypes) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'At least one question type must be enabled'
          })
        }

        // Step 1: Search for relevant content chunks
        const requiredChunks = {
          easy: Math.ceil((configuration.questionCount * configuration.difficultyDistribution.easy) / 100),
          medium: Math.ceil((configuration.questionCount * configuration.difficultyDistribution.medium) / 100),
          hard: Math.ceil((configuration.questionCount * configuration.difficultyDistribution.hard) / 100)
        }

        const relevantChunks = await searchSimilarContent({
          topics: configuration.selectedTopics,
          requiredChunks,
          diversityThreshold: 0.7,
          maxChunksPerTopic: 10
        })

        if (relevantChunks.length === 0) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'No relevant content found for the selected topics'
          })
        }

        // Step 2: Generate exam title
        const finalExamTitle = examTitle || `${configuration.selectedTopics.join(' & ')} Practice Exam`

        // Step 3: Create initial exam record
        const exam = await prisma.exams.create({
          data: {
            user_id: userId,
            title: finalExamTitle,
            content_source: 'curated_content',
            question_count: configuration.questionCount,
            estimated_duration_minutes: configuration.estimatedDurationMinutes,
            source_content_ids: {
              selectedTopics: configuration.selectedTopics,
              configuration: configuration,
              chunkIds: relevantChunks.map(chunk => chunk.id),
              generatedAt: new Date().toISOString()
            },
            is_active: true,
          }
        })

        // Step 4: Generate questions using Claude AI
        const examGenerationService = new ExamGenerationService()
        const generationResult = await examGenerationService.generateExam(
          configuration,
          relevantChunks
        )

        // Step 5: Store generated questions
        if (generationResult.questions.length > 0) {
          await prisma.exam_questions.createMany({
            data: generationResult.questions.map(question => ({
              exam_id: exam.id,
              question_text: question.question_text,
              question_type: question.question_type.toLowerCase(),
              correct_answer: question.correct_answer,
              multiple_choice_options: question.multiple_choice_options ? 
                JSON.stringify(question.multiple_choice_options) : null,
              explanation: question.explanation,
              difficulty_level: question.difficulty_level.toLowerCase(),
              source_chunk_id: question.source_chunk_id,
              points_possible: question.points_possible,
              order_index: question.order_index,
            }))
          })

          // Update exam with final question count
          await prisma.exams.update({
            where: { id: exam.id },
            data: {
              question_count: generationResult.questions.length,
              generation_prompt: JSON.stringify({
                metadata: generationResult.metadata,
                configuration,
                warnings: generationResult.warnings,
                errors: generationResult.errors
              })
            }
          })
        } else {
          // If no questions were generated, mark exam as failed
          await prisma.exams.update({
            where: { id: exam.id },
            data: {
              is_active: false,
              generation_prompt: JSON.stringify({
                error: 'No questions were generated',
                warnings: generationResult.warnings,
                errors: generationResult.errors
              })
            }
          })

          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to generate questions for the exam'
          })
        }

        return {
          examId: exam.id,
          title: exam.title,
          status: 'COMPLETED',
          questionCount: generationResult.questions.length,
          estimatedDuration: exam.estimated_duration_minutes,
          metadata: {
            totalGenerated: generationResult.metadata.totalGenerated,
            averageQualityScore: generationResult.metadata.averageQualityScore,
            difficultyDistribution: generationResult.metadata.difficultyDistribution,
            typeDistribution: generationResult.metadata.typeDistribution,
            generationTime: generationResult.metadata.generationTime,
            tokensUsed: generationResult.metadata.tokensUsed
          },
          warnings: generationResult.warnings,
          sourceTopics: configuration.selectedTopics,
          contentChunksUsed: relevantChunks.length
        }

      } catch (error) {
        console.error('Create exam from curated content error:', error)
        
        // Re-throw TRPCError as-is
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Failed to create exam from curated content: ${error.message}`
        })
      }
    }),

  // Get exam generation status and progress
  getGenerationStatus: protectedProcedure
    .input(z.object({
      examId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { examId } = input
        const { userId } = ctx

        const exam = await prisma.exams.findFirst({
          where: {
            id: examId,
            user_id: userId
          },
          include: {
            _count: {
              select: {
                questions: true
              }
            }
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found'
          })
        }

        // Parse generation metadata
        let generationData = null
        if (exam.generation_prompt) {
          try {
            generationData = JSON.parse(exam.generation_prompt)
          } catch (e) {
            console.error('Error parsing generation prompt:', e)
          }
        }

        const status = !exam.is_active ? 'FAILED' : 
                      exam._count.questions > 0 ? 'COMPLETED' : 
                      'GENERATING'

        return {
          examId: exam.id,
          title: exam.title,
          status,
          questionCount: exam.question_count,
          questionsGenerated: exam._count.questions,
          estimatedDuration: exam.estimated_duration_minutes,
          contentSource: exam.content_source,
          createdAt: exam.created_at,
          metadata: generationData,
          progress: status === 'COMPLETED' ? 100 : 
                   status === 'FAILED' ? 0 : 
                   Math.round((exam._count.questions / exam.question_count) * 100)
        }
      } catch (error) {
        console.error('Get generation status error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get generation status'
        })
      }
    }),

  // Quality management procedures
  getQuestionQualityMetrics: protectedProcedure
    .input(z.object({
      examId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { examId } = input
        const { userId } = ctx

        // Verify exam belongs to user
        const exam = await prisma.exams.findFirst({
          where: {
            id: examId,
            user_id: userId
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found'
          })
        }

        const qualityService = new QuestionQualityService()
        return await qualityService.getQualityReport(examId)
      } catch (error) {
        console.error('Get quality metrics error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get quality metrics'
        })
      }
    }),

  assessQuestionQuality: protectedProcedure
    .input(z.object({
      questionId: z.string(),
      forceReassessment: z.boolean().optional(),
      includeAiFeedback: z.boolean().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { questionId, forceReassessment, includeAiFeedback } = input
        const { userId } = ctx

        // Verify question belongs to user's exam
        const question = await prisma.exam_questions.findFirst({
          where: {
            id: questionId,
            exam: {
              user_id: userId
            }
          }
        })

        if (!question) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Question not found'
          })
        }

        const qualityService = new QuestionQualityService()
        return await qualityService.assessQuestionQuality({
          question_id: questionId,
          force_reassessment: forceReassessment,
          include_ai_feedback: includeAiFeedback
        })
      } catch (error) {
        console.error('Assess question quality error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to assess question quality'
        })
      }
    }),

  regenerateLowQualityQuestions: protectedProcedure
    .input(z.object({
      examId: z.string(),
      qualityThreshold: z.number().min(0).max(1).optional().default(0.4)
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { examId, qualityThreshold } = input
        const { userId } = ctx

        // Verify exam belongs to user
        const exam = await prisma.exams.findFirst({
          where: {
            id: examId,
            user_id: userId
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found'
          })
        }

        const qualityService = new QuestionQualityService()
        return await qualityService.regenerateLowQualityQuestions(examId, qualityThreshold)
      } catch (error) {
        console.error('Regenerate low quality questions error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to regenerate low quality questions'
        })
      }
    }),

  getQualityThresholds: protectedProcedure
    .query(async () => {
      try {
        const qualityService = new QuestionQualityService()
        return qualityService.getQualityThresholds()
      } catch (error) {
        console.error('Get quality thresholds error:', error)
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get quality thresholds'
        })
      }
    }),

  // Duplicate detection procedures
  detectDuplicateQuestions: protectedProcedure
    .input(z.object({
      examId: z.string().optional(),
      similarityThreshold: z.number().min(0.5).max(1).optional().default(0.7),
      includeCrossExam: z.boolean().optional().default(false),
      useVectorSearch: z.boolean().optional().default(true)
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { examId, similarityThreshold, includeCrossExam, useVectorSearch } = input
        const { userId } = ctx

        // If examId provided, verify it belongs to user
        if (examId) {
          const exam = await prisma.exams.findFirst({
            where: { id: examId, user_id: userId }
          })

          if (!exam) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: 'Exam not found'
            })
          }
        }

        const duplicateService = new DuplicateDetectionService()
        return await duplicateService.detectDuplicates(examId, {
          similarity_threshold: similarityThreshold,
          include_cross_exam: includeCrossExam,
          use_vector_search: useVectorSearch
        })
      } catch (error) {
        console.error('Duplicate detection error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to detect duplicate questions'
        })
      }
    }),

  getDuplicateQuestions: protectedProcedure
    .input(z.object({
      status: z.enum(['PENDING', 'CONFIRMED', 'DISMISSED']).optional(),
      limit: z.number().min(1).max(100).optional().default(50)
    }))
    .query(async ({ input }) => {
      try {
        const { status, limit } = input
        const duplicateService = new DuplicateDetectionService()
        return await duplicateService.getDuplicateQuestions(status, limit)
      } catch (error) {
        console.error('Get duplicates error:', error)
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get duplicate questions'
        })
      }
    }),

  manageDuplicate: protectedProcedure
    .input(z.object({
      duplicateId: z.string(),
      action: z.enum(['MERGE', 'DELETE', 'KEEP_BOTH', 'MARK_REVIEWED']),
      primaryQuestionId: z.string().optional(),
      reason: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { duplicateId, action, primaryQuestionId, reason } = input
        const { userId } = ctx

        const duplicateService = new DuplicateDetectionService()
        return await duplicateService.manageDuplicate(duplicateId, {
          action,
          primary_question_id: primaryQuestionId,
          reason,
          reviewer_id: userId
        })
      } catch (error) {
        console.error('Manage duplicate error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to manage duplicate'
        })
      }
    }),

  getDuplicateStats: protectedProcedure
    .input(z.object({
      examId: z.string().optional()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { examId } = input
        const { userId } = ctx

        // If examId provided, verify it belongs to user
        if (examId) {
          const exam = await prisma.exams.findFirst({
            where: { id: examId, user_id: userId }
          })

          if (!exam) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: 'Exam not found'
            })
          }
        }

        const duplicateService = new DuplicateDetectionService()
        return await duplicateService.getDuplicateStats(examId)
      } catch (error) {
        console.error('Get duplicate stats error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get duplicate statistics'
        })
      }
    }),

  getQuestionDuplicates: protectedProcedure
    .input(z.object({
      questionId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { questionId } = input
        const { userId } = ctx

        // Verify question belongs to user's exam
        const question = await prisma.exam_questions.findFirst({
          where: {
            id: questionId,
            exam: { user_id: userId }
          }
        })

        if (!question) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Question not found'
          })
        }

        const duplicateService = new DuplicateDetectionService()
        return await duplicateService.getQuestionDuplicates(questionId)
      } catch (error) {
        console.error('Get question duplicates error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get question duplicates'
        })
      }
    })
})