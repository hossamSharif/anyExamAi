import { z } from 'zod'
import { router, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'

export const attemptsRouter = router({
  // Start an exam attempt
  start: protectedProcedure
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
            user_id: userId,
            is_active: true
          },
          include: {
            questions: {
              select: {
                id: true,
                question_text: true,
                question_type: true,
                multiple_choice_options: true,
                // Don't include correct_answer or explanation until after submission
              }
            }
          }
        })

        if (!exam) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam not found or not ready'
          })
        }

        // Check if there's already an active attempt
        const existingAttempt = await prisma.exam_attempts.findFirst({
          where: {
            user_id: userId,
            exam_id: examId,
            status: 'in_progress'
          }
        })

        if (existingAttempt) {
          return {
            attemptId: existingAttempt.id,
            status: 'in_progress',
            startedAt: existingAttempt.started_at,
            questions: exam.questions
          }
        }

        // Create new attempt
        const attempt = await prisma.exam_attempts.create({
          data: {
            user_id: userId,
            exam_id: examId,
            status: 'in_progress',
            started_at: new Date()
          }
        })

        return {
          attemptId: attempt.id,
          status: 'in_progress',
          startedAt: attempt.started_at,
          questions: exam.questions
        }
      } catch (error) {
        console.error('Start exam attempt error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to start exam attempt'
        })
      }
    }),

  // Submit answer for a question
  submitAnswer: protectedProcedure
    .input(z.object({
      attemptId: z.string(),
      questionId: z.string(),
      answer: z.string()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { attemptId, questionId, answer } = input
        const { userId } = ctx

        // Verify attempt exists and belongs to user
        const attempt = await prisma.exam_attempts.findFirst({
          where: {
            id: attemptId,
            user_id: userId,
            status: 'in_progress'
          }
        })

        if (!attempt) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam attempt not found or already completed'
          })
        }

        // Create or update student answer
        const studentAnswer = await prisma.student_answers.upsert({
          where: {
            exam_attempt_id_question_id: {
              exam_attempt_id: attemptId,
              question_id: questionId
            }
          },
          update: {
            user_answer: answer,
            answered_at: new Date()
          },
          create: {
            exam_attempt_id: attemptId,
            question_id: questionId,
            user_answer: answer,
            answered_at: new Date()
          }
        })

        // Count total answers for this attempt
        const totalAnswers = await prisma.student_answers.count({
          where: { exam_attempt_id: attemptId }
        })

        return { success: true, answersCount: totalAnswers }
      } catch (error) {
        console.error('Submit answer error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to submit answer'
        })
      }
    }),

  // Complete exam attempt and calculate score
  complete: protectedProcedure
    .input(z.object({
      attemptId: z.string()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { attemptId } = input
        const { userId } = ctx

        // Get attempt with exam and questions
        const attempt = await prisma.exam_attempts.findFirst({
          where: {
            id: attemptId,
            user_id: userId,
            status: 'in_progress'
          },
          include: {
            exam: {
              include: {
                questions: {
                  select: {
                    id: true,
                    correct_answer: true
                  }
                }
              }
            }
          }
        })

        if (!attempt) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Exam attempt not found'
          })
        }

        // Get student answers for this attempt
        const studentAnswers = await prisma.student_answers.findMany({
          where: { exam_attempt_id: attemptId },
          select: {
            question_id: true,
            user_answer: true
          }
        })

        // Calculate score
        const questions = attempt.exam.questions
        let correctAnswers = 0

        for (const question of questions) {
          const studentAnswer = studentAnswers.find(a => a.question_id === question.id)
          if (studentAnswer?.user_answer === question.correct_answer) {
            correctAnswers++
          }
        }

        const totalQuestions = questions.length
        const scorePercentage = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0

        // Update attempt with completion data
        const completedAttempt = await prisma.exam_attempts.update({
          where: { id: attemptId },
          data: {
            status: 'completed',
            completed_at: new Date(),
            score_percentage: scorePercentage,
            points_earned: correctAnswers,
            points_possible: totalQuestions
          }
        })

        return {
          attemptId: completedAttempt.id,
          status: 'completed',
          scorePercentage,
          correctAnswers,
          totalQuestions,
          completedAt: completedAttempt.completed_at
        }
      } catch (error) {
        console.error('Complete exam attempt error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to complete exam attempt'
        })
      }
    }),

  // Get attempt results with detailed breakdown
  getResults: protectedProcedure
    .input(z.object({
      attemptId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { attemptId } = input
        const { userId } = ctx

        const attempt = await prisma.exam_attempts.findFirst({
          where: {
            id: attemptId,
            user_id: userId,
            status: 'completed'
          },
          include: {
            exam: {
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
            }
          }
        })

        if (!attempt) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Completed exam attempt not found'
          })
        }

        // Get student answers for this attempt
        const studentAnswers = await prisma.student_answers.findMany({
          where: { exam_attempt_id: attemptId },
          select: {
            question_id: true,
            user_answer: true
          }
        })

        const questionResults = attempt.exam.questions.map((question: any) => {
          const studentAnswer = studentAnswers.find(a => a.question_id === question.id)
          const userAnswer = studentAnswer?.user_answer || null
          
          return {
            id: question.id,
            questionText: question.question_text,
            questionType: question.question_type,
            options: question.multiple_choice_options,
            userAnswer,
            correctAnswer: question.correct_answer,
            isCorrect: userAnswer === question.correct_answer,
            explanation: question.explanation,
            difficulty: question.difficulty_level
          }
        })

        return {
          attemptId: attempt.id,
          scorePercentage: attempt.score_percentage,
          correctAnswers: attempt.points_earned,
          totalQuestions: attempt.points_possible,
          completedAt: attempt.completed_at,
          questionResults
        }
      } catch (error) {
        console.error('Get attempt results error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch attempt results'
        })
      }
    }),

  // List user's exam attempts
  list: protectedProcedure
    .input(z.object({
      limit: z.number().min(1).max(50).default(10),
      offset: z.number().min(0).default(0)
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { userId } = ctx
        const { limit, offset } = input

        const attempts = await prisma.exam_attempts.findMany({
          where: { user_id: userId },
          include: {
            exam: {
              select: {
                question_count: true,
                title: true,
                content_source: true
              }
            }
          },
          orderBy: { started_at: 'desc' },
          take: limit,
          skip: offset
        })

        const total = await prisma.exam_attempts.count({
          where: { user_id: userId }
        })

        return {
          attempts: attempts.map((attempt: any) => ({
            id: attempt.id,
            status: attempt.status,
            scorePercentage: attempt.score_percentage,
            startedAt: attempt.started_at,
            completedAt: attempt.completed_at,
            exam: {
              questionCount: attempt.exam.question_count,
              title: attempt.exam.title,
              contentSource: attempt.exam.content_source
            }
          })),
          total,
          hasMore: (offset + limit) < total
        }
      } catch (error) {
        console.error('List attempts error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch attempts'
        })
      }
    }),
})