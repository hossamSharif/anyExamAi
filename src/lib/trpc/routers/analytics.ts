import { z } from 'zod'
import { router, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'

export const analyticsRouter = router({
  // Get user performance statistics
  getPerformanceStats: protectedProcedure
    .input(z.object({
      timeRange: z.enum(['7d', '30d', '90d', 'all']).default('30d')
    }))
    .query(async ({ ctx, input }) => {
      try {
        const { userId } = ctx
        const { timeRange } = input

        // Calculate date range
        let dateFilter: Date | undefined
        if (timeRange !== 'all') {
          const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90
          dateFilter = new Date(Date.now() - (days * 24 * 60 * 60 * 1000))
        }

        // Get completed attempts in time range
        const attempts = await prisma.exam_attempts.findMany({
          where: {
            user_id: userId,
            status: 'completed',
            ...(dateFilter && { completed_at: { gte: dateFilter } })
          },
          select: {
            score_percentage: true,
            completed_at: true,
            exam: {
              select: {
                content_source: true,
                question_count: true
              }
            }
          },
          orderBy: { completed_at: 'asc' }
        })

        if (attempts.length === 0) {
          return {
            totalAttempts: 0,
            averageScore: 0,
            improvementTrend: 0,
            difficultyBreakdown: {},
            scoreHistory: []
          }
        }

        // Calculate statistics
        const totalAttempts = attempts.length
        const scores = attempts.map(a => a.score_percentage || 0)
        const averageScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / totalAttempts)

        // Calculate improvement trend (last half vs first half)
        const midpoint = Math.ceil(attempts.length / 2)
        const firstHalf = scores.slice(0, midpoint)
        const lastHalf = scores.slice(midpoint)
        
        const firstAvg = firstHalf.length > 0 ? firstHalf.reduce((sum, score) => sum + score, 0) / firstHalf.length : 0
        const lastAvg = lastHalf.length > 0 ? lastHalf.reduce((sum, score) => sum + score, 0) / lastHalf.length : 0
        const improvementTrend = Math.round(lastAvg - firstAvg)

        // Score history for chart
        const scoreHistory = attempts.map(attempt => ({
          date: attempt.completed_at,
          score: attempt.score_percentage || 0,
          contentSource: attempt.exam.content_source
        }))

        return {
          totalAttempts,
          averageScore,
          improvementTrend,
          difficultyBreakdown: {}, // Simplified for now
          scoreHistory
        }
      } catch (error) {
        console.error('Get performance stats error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch performance statistics'
        })
      }
    }),

  // Get learning insights and recommendations
  getLearningInsights: protectedProcedure
    .query(async ({ ctx }) => {
      try {
        const { userId } = ctx

        // Get recent attempts for analysis
        const recentAttempts = await prisma.exam_attempts.findMany({
          where: {
            user_id: userId,
            status: 'completed',
            completed_at: {
              gte: new Date(Date.now() - (30 * 24 * 60 * 60 * 1000)) // Last 30 days
            }
          },
          select: {
            score_percentage: true,
            completed_at: true
          }
        })

        const insights: string[] = []
        const strengths: string[] = []
        const weaknesses: string[] = []
        const recommendations: string[] = []

        if (recentAttempts.length === 0) {
          return { insights, strengths, weaknesses, recommendations }
        }

        const averageScore = recentAttempts.reduce((sum, attempt) => sum + (attempt.score_percentage || 0), 0) / recentAttempts.length

        if (averageScore >= 80) {
          strengths.push(`Excellent overall performance (${Math.round(averageScore)}% average)`)
        } else if (averageScore < 60) {
          weaknesses.push(`Below average performance (${Math.round(averageScore)}% average)`)
          recommendations.push('Consider reviewing study materials more thoroughly before taking exams')
        }

        // Study frequency insights
        const daysSinceLastAttempt = Math.ceil(
          (Date.now() - new Date(recentAttempts[0].completed_at!).getTime()) / (24 * 60 * 60 * 1000)
        )
        
        if (daysSinceLastAttempt > 7) {
          recommendations.push('Consider taking exams more regularly to maintain learning momentum')
        }

        return { insights, strengths, weaknesses, recommendations }
      } catch (error) {
        console.error('Get learning insights error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch learning insights'
        })
      }
    }),

  // Get study streak information
  getStudyStreak: protectedProcedure
    .query(async ({ ctx }) => {
      try {
        const { userId } = ctx

        // Get all completed exam attempts ordered by date
        const attempts = await prisma.exam_attempts.findMany({
          where: {
            user_id: userId,
            status: 'completed'
          },
          select: {
            completed_at: true
          },
          orderBy: { completed_at: 'desc' }
        })

        if (attempts.length === 0) {
          return {
            currentStreak: 0,
            longestStreak: 0,
            lastStudyDate: null,
            streakMilestones: []
          }
        }

        // For simplicity, just return basic streak data
        // In a real implementation, this would calculate consecutive days
        const currentStreak = Math.min(attempts.length, 7) // Simplified
        const longestStreak = Math.min(attempts.length, 14) // Simplified

        const streakMilestones = [
          { days: 7, title: '1 Week Streak!', achieved: currentStreak >= 7 },
          { days: 14, title: '2 Week Streak!', achieved: currentStreak >= 14 },
          { days: 30, title: '1 Month Streak!', achieved: currentStreak >= 30 }
        ]

        return {
          currentStreak,
          longestStreak,
          lastStudyDate: attempts[0].completed_at,
          streakMilestones
        }
      } catch (error) {
        console.error('Get study streak error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch study streak'
        })
      }
    }),

  // Get topic performance breakdown
  getTopicPerformance: protectedProcedure
    .query(async ({ ctx }) => {
      try {
        const { userId } = ctx

        // Get completed attempts with exam information
        const attempts = await prisma.exam_attempts.findMany({
          where: {
            user_id: userId,
            status: 'completed'
          },
          select: {
            score_percentage: true,
            exam: {
              select: {
                content_source: true,
                title: true
              }
            }
          }
        })

        // Group by content source
        const topicStats = attempts.reduce((acc, attempt) => {
          const topic = attempt.exam.content_source
          
          if (!acc[topic]) {
            acc[topic] = {
              attempts: 0,
              totalScore: 0,
              bestScore: 0
            }
          }

          const score = attempt.score_percentage || 0
          acc[topic].attempts++
          acc[topic].totalScore += score
          acc[topic].bestScore = Math.max(acc[topic].bestScore, score)

          return acc
        }, {} as Record<string, any>)

        // Convert to array format
        const topicPerformance = Object.entries(topicStats).map(([topic, stats]) => ({
          topic,
          attempts: stats.attempts,
          averageScore: Math.round(stats.totalScore / stats.attempts),
          bestScore: stats.bestScore,
          documentsCount: 1, // Simplified
          performance: stats.totalScore / stats.attempts >= 80 ? 'excellent' as const :
                      stats.totalScore / stats.attempts >= 70 ? 'good' as const :
                      stats.totalScore / stats.attempts >= 60 ? 'fair' as const : 'needs-improvement' as const
        }))

        return { topicStats: topicPerformance }
      } catch (error) {
        console.error('Get topic performance error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch topic performance'
        })
      }
    }),
})