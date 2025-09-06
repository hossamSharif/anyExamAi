import { z } from 'zod'
import { router, publicProcedure, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'
import { performHealthCheck, getDetailedSystemHealth } from '@/lib/health-check'

export const systemRouter = router({
  // Health check endpoint
  health: publicProcedure
    .query(async () => {
      return await performHealthCheck()
    }),

  // Detailed health check for internal monitoring
  detailedHealth: publicProcedure
    .query(async () => {
      return await getDetailedSystemHealth()
    }),

  // Get system statistics (protected - admin only in future)
  getStats: protectedProcedure
    .query(async ({ ctx }) => {
      try {
        const { userId } = ctx

        // For now, only return user-specific stats
        // In the future, this could be admin-only for system-wide stats
        
        const [
          totalDocuments,
          totalExams,
          totalAttempts,
          totalUsers
        ] = await Promise.all([
          prisma.documents.count({ where: { user_id: userId } }),
          prisma.exams.count({ where: { user_id: userId } }),
          prisma.exam_attempts.count({ where: { user_id: userId } }),
          prisma.users.count() // Global count for general stats
        ])

        const recentActivity = await prisma.exam_attempts.findMany({
          where: { user_id: userId },
          select: {
            completed_at: true,
            score_percentage: true
          },
          orderBy: { completed_at: 'desc' },
          take: 7
        })

        return {
          userStats: {
            totalDocuments,
            totalExams,
            totalAttempts,
            recentActivity: recentActivity.map(activity => ({
              date: activity.completed_at,
              score: activity.score_percentage
            }))
          },
          systemStats: {
            totalUsers,
            systemUptime: process.uptime(),
            timestamp: new Date().toISOString()
          }
        }
      } catch (error) {
        console.error('Get system stats error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch system statistics'
        })
      }
    }),

  // Monitor processing queue status
  getQueueStatus: protectedProcedure
    .query(async ({ ctx }) => {
      try {
        const { userId } = ctx

        // Get documents in various processing states for the user
        const processingCounts = await prisma.documents.groupBy({
          by: ['processing_status'],
          where: { user_id: userId },
          _count: {
            processing_status: true
          }
        })

        // Get recent processing activity
        const recentProcessing = await prisma.documents.findMany({
          where: { 
            user_id: userId,
            processing_status: { in: ['PROCESSING', 'COMPLETED', 'FAILED'] }
          },
          select: {
            id: true,
            filename: true,
            processing_status: true,
            processing_started_at: true,
            processing_completed_at: true,
            error_message: true
          },
          orderBy: { processing_started_at: 'desc' },
          take: 10
        })

        // Calculate processing metrics
        const statusCounts = processingCounts.reduce((acc, item) => {
          acc[item.processing_status] = item._count.processing_status
          return acc
        }, {} as Record<string, number>)

        return {
          queueStatus: {
            pending: statusCounts.PENDING || 0,
            processing: statusCounts.PROCESSING || 0,
            completed: statusCounts.COMPLETED || 0,
            failed: statusCounts.FAILED || 0
          },
          recentProcessing: recentProcessing.map(doc => ({
            id: doc.id,
            filename: doc.filename,
            status: doc.processing_status,
            startedAt: doc.processing_started_at,
            completedAt: doc.processing_completed_at,
            errorMessage: doc.error_message,
            duration: doc.processing_started_at && doc.processing_completed_at 
              ? Math.round((new Date(doc.processing_completed_at).getTime() - new Date(doc.processing_started_at).getTime()) / 1000)
              : null
          }))
        }
      } catch (error) {
        console.error('Get queue status error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch queue status'
        })
      }
    }),

  // Get application configuration (public settings only)
  getConfig: publicProcedure
    .query(async () => {
      try {
        return {
          features: {
            fileUpload: true,
            examGeneration: true,
            analytics: true,
            multipleChoice: true,
            trueFalse: true,
            shortAnswer: true
          },
          limits: {
            maxFileSize: 50, // MB
            maxFilesPerUser: 100,
            maxExamsPerDocument: 10,
            maxQuestionsPerExam: 50
          },
          supportedFileTypes: [
            'pdf',
            'docx', 
            'txt',
            'md'
          ],
          version: process.env.npm_package_version || '1.0.0',
          environment: process.env.NODE_ENV || 'development'
        }
      } catch (error) {
        console.error('Get config error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch configuration'
        })
      }
    }),

  // Report system issues or feedback
  reportIssue: protectedProcedure
    .input(z.object({
      type: z.enum(['bug', 'feature_request', 'performance', 'other']),
      title: z.string().min(5).max(100),
      description: z.string().min(10).max(1000),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
      userAgent: z.string().optional(),
      url: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { userId } = ctx
        const { type, title, description, priority, userAgent, url } = input

        // In a real app, this would typically send to an issue tracking system
        // For now, we'll just log it and store basic info
        
        console.log('Issue reported:', {
          userId,
          type,
          title,
          description,
          priority,
          userAgent,
          url,
          timestamp: new Date().toISOString()
        })

        // Could store in a separate issues table or send to external service
        // await prisma.issues.create({ data: { ... } })
        
        return {
          success: true,
          message: 'Issue reported successfully. Thank you for your feedback!',
          ticketId: `ISSUE-${Date.now()}-${userId?.slice(-4)}` // Simple ticket ID
        }
      } catch (error) {
        console.error('Report issue error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to report issue'
        })
      }
    }),
})