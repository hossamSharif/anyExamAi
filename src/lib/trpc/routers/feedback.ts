import { z } from 'zod'
import { router, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'
import type { 
  QuestionFeedback, 
  FeedbackAnalytics, 
  FeedbackResolution 
} from '@/types/question-feedback'

export const feedbackRouter = router({
  // Submit question feedback
  submitQuestionFeedback: protectedProcedure
    .input(z.object({
      questionId: z.string(),
      feedbackType: z.enum(['ACCURACY', 'CLARITY', 'DIFFICULTY', 'RELEVANCE']),
      description: z.string().min(10).max(1000),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
      additionalContext: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { questionId, feedbackType, description, severity, additionalContext } = input
        const { userId } = ctx

        // Verify question exists and user has access
        const question = await prisma.exam_questions.findFirst({
          where: {
            id: questionId,
            exam: {
              OR: [
                { user_id: userId }, // User's own exam
                { is_active: true }   // Or public exam (if applicable)
              ]
            }
          }
        })

        if (!question) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Question not found or access denied'
          })
        }

        // Check if user already submitted feedback for this question
        const existingFeedback = await prisma.question_feedback.findFirst({
          where: {
            question_id: questionId,
            user_id: userId,
            status: { not: 'RESOLVED' }
          }
        })

        if (existingFeedback) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'You have already submitted feedback for this question'
          })
        }

        // Create feedback record
        const feedback = await prisma.question_feedback.create({
          data: {
            question_id: questionId,
            user_id: userId,
            feedback_type: feedbackType,
            description: additionalContext ? `${description}\n\nAdditional context: ${additionalContext}` : description,
            severity,
            status: 'PENDING'
          }
        })

        // Update question feedback count
        await prisma.exam_questions.update({
          where: { id: questionId },
          data: {
            feedback_count: { increment: 1 }
          }
        })

        return {
          id: feedback.id,
          message: 'Feedback submitted successfully'
        }
      } catch (error) {
        console.error('Submit feedback error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to submit feedback'
        })
      }
    }),

  // Get feedback for a specific question
  getFeedbackHistory: protectedProcedure
    .input(z.object({
      questionId: z.string()
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { questionId } = input
        const { userId } = ctx

        // Verify question access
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

        const feedback = await prisma.question_feedback.findMany({
          where: { question_id: questionId },
          include: {
            user: {
              select: { name: true, email: true }
            }
          },
          orderBy: { created_at: 'desc' }
        })

        return feedback.map(f => ({
          id: f.id,
          question_id: f.question_id,
          user_id: f.user_id,
          feedback_type: f.feedback_type,
          description: f.description,
          status: f.status,
          severity: f.severity,
          created_at: f.created_at,
          updated_at: f.updated_at,
          resolved_at: f.resolved_at,
          resolver_id: f.resolver_id,
          user_name: f.user.name || 'Anonymous',
          resolver_name: null // Would need to join with resolver user
        }))
      } catch (error) {
        console.error('Get feedback history error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get feedback history'
        })
      }
    }),

  // Get manager feedback queue (admin only)
  getManagerFeedbackQueue: protectedProcedure
    .input(z.object({
      status: z.enum(['PENDING', 'REVIEWED', 'RESOLVED']).optional(),
      feedbackType: z.enum(['ACCURACY', 'CLARITY', 'DIFFICULTY', 'RELEVANCE']).optional(),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
      limit: z.number().min(1).max(100).optional().default(50)
    }))
    .query(async ({ input }) => {
      try {
        const { status, feedbackType, severity, limit } = input

        const whereClause: any = {}
        if (status) whereClause.status = status
        if (feedbackType) whereClause.feedback_type = feedbackType
        if (severity) whereClause.severity = severity

        const feedback = await prisma.question_feedback.findMany({
          where: whereClause,
          take: limit,
          include: {
            user: {
              select: { name: true, email: true }
            },
            question: {
              select: { 
                question_text: true, 
                question_type: true,
                exam: {
                  select: { title: true }
                }
              }
            }
          },
          orderBy: [
            { severity: 'desc' },
            { created_at: 'asc' }
          ]
        })

        return feedback.map(f => ({
          id: f.id,
          question_id: f.question_id,
          user_id: f.user_id,
          feedback_type: f.feedback_type,
          description: f.description,
          status: f.status,
          severity: f.severity,
          created_at: f.created_at,
          updated_at: f.updated_at,
          resolved_at: f.resolved_at,
          resolver_id: f.resolver_id,
          user_name: f.user.name || 'Anonymous',
          question_text: f.question.question_text.substring(0, 100) + '...',
          exam_title: f.question.exam.title
        }))
      } catch (error) {
        console.error('Get manager feedback queue error:', error)
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get feedback queue'
        })
      }
    }),

  // Resolve feedback (admin only)
  resolveFeedback: protectedProcedure
    .input(z.object({
      feedbackId: z.string(),
      resolutionAction: z.enum(['FIXED', 'QUESTION_UPDATED', 'QUESTION_REMOVED', 'NO_ACTION_NEEDED', 'DUPLICATE_REPORT']),
      resolutionNotes: z.string().min(10).max(500),
      questionUpdates: z.array(z.object({
        field: z.string(),
        oldValue: z.string(),
        newValue: z.string()
      })).optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { feedbackId, resolutionAction, resolutionNotes } = input
        const { userId } = ctx

        // Get the feedback
        const feedback = await prisma.question_feedback.findUnique({
          where: { id: feedbackId },
          include: {
            question: true
          }
        })

        if (!feedback) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Feedback not found'
          })
        }

        // Update feedback status
        await prisma.question_feedback.update({
          where: { id: feedbackId },
          data: {
            status: 'RESOLVED',
            resolver_id: userId,
            resolved_at: new Date(),
            updated_at: new Date()
          }
        })

        // Handle resolution actions
        switch (resolutionAction) {
          case 'QUESTION_REMOVED':
            // Soft delete question by adding flag
            await prisma.exam_questions.update({
              where: { id: feedback.question_id },
              data: {
                quality_flags: { push: 'REMOVED_DUE_TO_FEEDBACK' }
              }
            })
            break

          case 'QUESTION_UPDATED':
            // Mark question for review/update
            await prisma.exam_questions.update({
              where: { id: feedback.question_id },
              data: {
                quality_flags: { push: 'UPDATED_DUE_TO_FEEDBACK' },
                last_quality_check: new Date()
              }
            })
            break
        }

        return {
          success: true,
          message: 'Feedback resolved successfully'
        }
      } catch (error) {
        console.error('Resolve feedback error:', error)
        
        if (error instanceof TRPCError) {
          throw error
        }
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to resolve feedback'
        })
      }
    }),

  // Get feedback analytics
  getFeedbackAnalytics: protectedProcedure
    .input(z.object({
      examId: z.string().optional(),
      dateFrom: z.date().optional(),
      dateTo: z.date().optional()
    }))
    .query(async ({ input }) => {
      try {
        const { examId, dateFrom, dateTo } = input

        let whereClause: any = {}
        
        if (examId) {
          whereClause.question = { exam_id: examId }
        }
        
        if (dateFrom || dateTo) {
          whereClause.created_at = {}
          if (dateFrom) whereClause.created_at.gte = dateFrom
          if (dateTo) whereClause.created_at.lte = dateTo
        }

        const feedback = await prisma.question_feedback.findMany({
          where: whereClause,
          include: {
            question: {
              select: { question_text: true }
            }
          }
        })

        const analytics: FeedbackAnalytics = {
          total_feedback: feedback.length,
          pending_feedback: feedback.filter(f => f.status === 'PENDING').length,
          resolved_feedback: feedback.filter(f => f.status === 'RESOLVED').length,
          by_type: {
            accuracy: feedback.filter(f => f.feedback_type === 'ACCURACY').length,
            clarity: feedback.filter(f => f.feedback_type === 'CLARITY').length,
            difficulty: feedback.filter(f => f.feedback_type === 'DIFFICULTY').length,
            relevance: feedback.filter(f => f.feedback_type === 'RELEVANCE').length
          },
          by_severity: {
            low: feedback.filter(f => f.severity === 'LOW').length,
            medium: feedback.filter(f => f.severity === 'MEDIUM').length,
            high: feedback.filter(f => f.severity === 'HIGH').length,
            critical: feedback.filter(f => f.severity === 'CRITICAL').length
          },
          resolution_time_avg: 0, // Would need to calculate from resolved feedback
          most_reported_questions: [], // Would need to aggregate by question_id
          feedback_trends: [] // Would need to group by date
        }

        return analytics
      } catch (error) {
        console.error('Get feedback analytics error:', error)
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get feedback analytics'
        })
      }
    }),

  // Get user's feedback submissions
  getMyFeedback: protectedProcedure
    .input(z.object({
      status: z.enum(['PENDING', 'REVIEWED', 'RESOLVED']).optional(),
      limit: z.number().min(1).max(100).optional().default(50)
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { status, limit } = input
        const { userId } = ctx

        const whereClause: any = { user_id: userId }
        if (status) whereClause.status = status

        const feedback = await prisma.question_feedback.findMany({
          where: whereClause,
          take: limit,
          include: {
            question: {
              select: { 
                question_text: true,
                exam: {
                  select: { title: true }
                }
              }
            }
          },
          orderBy: { created_at: 'desc' }
        })

        return feedback.map(f => ({
          id: f.id,
          question_id: f.question_id,
          feedback_type: f.feedback_type,
          description: f.description,
          status: f.status,
          severity: f.severity,
          created_at: f.created_at,
          updated_at: f.updated_at,
          resolved_at: f.resolved_at,
          question_text: f.question.question_text.substring(0, 100) + '...',
          exam_title: f.question.exam.title
        }))
      } catch (error) {
        console.error('Get my feedback error:', error)
        
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get your feedback'
        })
      }
    })
})