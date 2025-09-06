import { z } from 'zod'
import { router, publicProcedure, protectedProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { prisma } from '@/lib/prisma'
import { createSubjectAnalysis, extractTopicInfo } from '@/lib/utils/topic-detection'
import { searchSimilarContent } from '@/lib/services/vector-search'
import { ContentValidationService } from '@/lib/services/content-validation'
import type { 
  TopicRecommendation, 
  PopularCombination, 
  TopicPreviewResponse 
} from '@/types/topic-refinement'

export const contentRouter = router({
  // Get content categories for public browsing
  getCategories: publicProcedure
    .query(async () => {
      try {
        // Get unique subjects from curated_content
        const subjects = await prisma.curated_content.groupBy({
          by: ['subject'],
          _count: {
            id: true
          },
          orderBy: {
            subject: 'asc'
          }
        })

        const categories = subjects.map(subject => ({
          id: subject.subject.toLowerCase().replace(/\s+/g, '-'),
          name: subject.subject,
          description: `${subject._count.id} topics available`,
          topicCount: subject._count.id
        }))

        return { categories }
      } catch (error) {
        console.error('Get categories error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch categories'
        })
      }
    }),

  // Search public content
  searchContent: publicProcedure
    .input(z.object({
      query: z.string().min(1).max(100),
      subject: z.string().optional(),
      limit: z.number().min(1).max(20).default(10)
    }))
    .query(async ({ input }) => {
      try {
        const { query, subject, limit } = input

        // Build where clause for search
        const whereClause = {
          OR: [
            { subject: { contains: query, mode: 'insensitive' as const } },
            { topic: { contains: query, mode: 'insensitive' as const } },
            { title: { contains: query, mode: 'insensitive' as const } },
            { content_text: { contains: query, mode: 'insensitive' as const } }
          ]
        }

        // Add subject filter if specified
        if (subject) {
          (whereClause as any).AND = [{ subject: { contains: subject, mode: 'insensitive' as const } }]
        }

        const content = await prisma.curated_content.findMany({
          where: whereClause,
          select: {
            id: true,
            subject: true,
            topic: true,
            title: true,
            content_text: true,
            difficulty_level: true,
            source_attribution: true
          },
          take: limit,
          orderBy: [
            { subject: 'asc' },
            { topic: 'asc' },
            { title: 'asc' }
          ]
        })

        const total = await prisma.curated_content.count({
          where: whereClause
        })

        const results = content.map(item => ({
          id: item.id,
          subject: item.subject,
          topic: item.topic,
          title: item.title,
          preview: item.content_text.substring(0, 150) + '...',
          difficulty: item.difficulty_level,
          source: item.source_attribution
        }))

        return {
          results,
          total,
          query,
          subject: subject || null
        }
      } catch (error) {
        console.error('Search content error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to search content'
        })
      }
    }),

  // Get search suggestions for auto-complete
  getSearchSuggestions: publicProcedure
    .input(z.object({
      query: z.string().min(1).max(100)
    }))
    .query(async ({ input }) => {
      try {
        const { query } = input

        // Get unique suggestions from subjects, topics, and titles
        const suggestions = await prisma.curated_content.findMany({
          where: {
            OR: [
              { subject: { contains: query, mode: 'insensitive' as const } },
              { topic: { contains: query, mode: 'insensitive' as const } },
              { title: { contains: query, mode: 'insensitive' as const } }
            ]
          },
          select: {
            subject: true,
            topic: true,
            title: true
          },
          distinct: ['subject', 'topic'],
          take: 10
        })

        const uniqueSuggestions = new Set<string>()
        
        suggestions.forEach(item => {
          // Add subject if it matches
          if (item.subject.toLowerCase().includes(query.toLowerCase())) {
            uniqueSuggestions.add(item.subject)
          }
          // Add topic if it matches
          if (item.topic.toLowerCase().includes(query.toLowerCase())) {
            uniqueSuggestions.add(item.topic)
          }
          // Add title if it matches (first 50 chars)
          if (item.title.toLowerCase().includes(query.toLowerCase())) {
            const shortTitle = item.title.length > 50 ? item.title.substring(0, 50) + '...' : item.title
            uniqueSuggestions.add(shortTitle)
          }
        })

        return {
          suggestions: Array.from(uniqueSuggestions).slice(0, 8)
        }
      } catch (error) {
        console.error('Get search suggestions error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch search suggestions'
        })
      }
    }),

  // Get topics by subject for hierarchical navigation
  getTopicsBySubject: publicProcedure
    .input(z.object({
      subject: z.string()
    }))
    .query(async ({ input }) => {
      try {
        const { subject } = input

        const topics = await prisma.curated_content.groupBy({
          by: ['topic'],
          where: {
            subject: subject
          },
          _count: {
            id: true
          },
          orderBy: {
            topic: 'asc'
          }
        })

        const topicData = topics.map(topic => ({
          id: topic.topic.toLowerCase().replace(/\s+/g, '-'),
          name: topic.topic,
          subject: subject,
          contentCount: topic._count.id
        }))

        return { topics: topicData, subject }
      } catch (error) {
        console.error('Get topics by subject error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch topics for subject'
        })
      }
    }),

  // Get content preview for topic
  getContentPreview: publicProcedure
    .input(z.object({
      subject: z.string(),
      topic: z.string()
    }))
    .query(async ({ input }) => {
      try {
        const { subject, topic } = input

        const content = await prisma.curated_content.findMany({
          where: {
            subject: subject,
            topic: topic
          },
          select: {
            id: true,
            title: true,
            difficulty_level: true,
            content_text: true
          },
          orderBy: [
            { difficulty_level: 'asc' },
            { title: 'asc' }
          ]
        })

        const difficultyBreakdown = content.reduce((acc, item) => {
          const level = item.difficulty_level || 'unknown'
          acc[level] = (acc[level] || 0) + 1
          return acc
        }, {} as Record<string, number>)

        // Estimate question count based on content length
        const estimatedQuestions = Math.floor(
          content.reduce((sum, item) => sum + item.content_text.length, 0) / 200
        )

        return {
          content: content.map(item => ({
            id: item.id,
            title: item.title,
            difficulty: item.difficulty_level,
            preview: item.content_text.substring(0, 150) + '...'
          })),
          stats: {
            totalItems: content.length,
            difficultyBreakdown,
            estimatedQuestions: Math.max(estimatedQuestions, 5) // Minimum 5 questions
          },
          subject,
          topic
        }
      } catch (error) {
        console.error('Get content preview error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch content preview'
        })
      }
    }),

  // Get trending topics (for dashboard)
  getTrendingTopics: publicProcedure
    .query(async () => {
      try {
        // This would typically aggregate data from user uploads and exam generation
        const topics = [
          { name: 'JavaScript Fundamentals', count: 150 },
          { name: 'React Hooks', count: 120 },
          { name: 'Database Design', count: 95 },
          { name: 'Machine Learning Basics', count: 80 },
          { name: 'API Development', count: 75 }
        ]

        return { topics }
      } catch (error) {
        console.error('Get trending topics error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch trending topics'
        })
      }
    }),

  // Get study recommendations based on user activity
  getRecommendations: publicProcedure
    .input(z.object({
      userId: z.string().optional(),
      limit: z.number().min(1).max(10).default(5)
    }))
    .query(async ({ input }) => {
      try {
        const { userId, limit } = input

        // Basic recommendations - could be enhanced with ML algorithms
        const recommendations = [
          {
            id: 'rec-1',
            title: 'Practice More Multiple Choice Questions',
            description: 'Improve your exam performance with targeted practice',
            type: 'practice',
            difficulty: 'medium'
          },
          {
            id: 'rec-2', 
            title: 'Review Weak Areas',
            description: 'Focus on topics where you scored below 70%',
            type: 'review',
            difficulty: 'hard'
          },
          {
            id: 'rec-3',
            title: 'Upload More Study Materials',
            description: 'Add more documents to generate comprehensive exams',
            type: 'content',
            difficulty: 'easy'
          }
        ].slice(0, limit)

        return { recommendations }
      } catch (error) {
        console.error('Get recommendations error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch recommendations'
        })
      }
    }),

  // Get topic refinement analysis for a subject
  getTopicRefinement: publicProcedure
    .input(z.object({
      subject: z.string()
    }))
    .query(async ({ input }) => {
      try {
        const { subject } = input

        // Get all curated content for analysis
        const curatedContent = await prisma.curated_content.findMany({
          where: {
            subject: {
              contains: subject,
              mode: 'insensitive'
            }
          },
          select: {
            id: true,
            subject: true,
            topic: true,
            title: true,
            difficulty_level: true,
            content_text: true,
            source_attribution: true
          }
        })

        // Extract topic information - cast to ensure proper type safety
        const availableTopics = extractTopicInfo(subject, curatedContent.map(item => ({
          ...item,
          difficulty_level: item.difficulty_level as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'
        })))
        
        // Create subject analysis
        const analysis = createSubjectAnalysis(subject, availableTopics)

        // Get basic topic recommendations (placeholder)
        const recommendations: TopicRecommendation[] = [
          {
            topics: availableTopics.slice(0, 3).map(t => t.name),
            reason: 'POPULAR_COMBINATION',
            confidence: 0.8,
            description: 'These topics are frequently studied together'
          }
        ]

        // Get popular combinations (placeholder)
        const popularCombinations: PopularCombination[] = [
          {
            topics: availableTopics.slice(0, 2).map(t => t.name),
            frequency: 85,
            description: 'Most popular combination for this subject'
          }
        ]

        return {
          analysis,
          recommendations,
          popularCombinations
        }
      } catch (error) {
        console.error('Get topic refinement error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to analyze topic refinement'
        })
      }
    }),

  // Get topic recommendations for multi-select
  getTopicRecommendations: publicProcedure
    .input(z.object({
      subject: z.string(),
      selectedTopics: z.array(z.string()).optional()
    }))
    .query(async ({ input }) => {
      try {
        const { subject, selectedTopics = [] } = input

        // Get topic statistics
        const topicStats = await prisma.curated_content.groupBy({
          by: ['topic'],
          where: {
            subject: subject
          },
          _count: {
            id: true
          },
          orderBy: {
            _count: {
              id: 'desc'
            }
          }
        })

        // Generate recommendations based on popular combinations and sequences
        const recommendations: TopicRecommendation[] = []
        
        if (selectedTopics.length === 0) {
          // Recommend starting topics
          recommendations.push({
            topics: topicStats.slice(0, 2).map(t => t.topic),
            reason: 'POPULAR_COMBINATION',
            confidence: 0.9,
            description: 'Great starting topics with comprehensive content'
          })
        } else {
          // Recommend complementary topics
          const unselectedTopics = topicStats
            .filter(t => !selectedTopics.includes(t.topic))
            .slice(0, 3)
            .map(t => t.topic)

          if (unselectedTopics.length > 0) {
            recommendations.push({
              topics: unselectedTopics,
              reason: 'CONTENT_SIMILARITY',
              confidence: 0.7,
              description: 'Topics that complement your current selection'
            })
          }
        }

        return { recommendations }
      } catch (error) {
        console.error('Get topic recommendations error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to fetch topic recommendations'
        })
      }
    }),

  // Get content preview for selected topics
  getContentPreviewForTopics: publicProcedure
    .input(z.object({
      subject: z.string(),
      selectedTopics: z.array(z.string())
    }))
    .query(async ({ input }) => {
      try {
        const { subject, selectedTopics } = input

        // Get content for selected topics
        const content = await prisma.curated_content.findMany({
          where: {
            subject: subject,
            topic: {
              in: selectedTopics
            }
          },
          select: {
            id: true,
            title: true,
            difficulty_level: true,
            content_text: true
          }
        })

        // Calculate combined metrics
        const difficultyBreakdown = content.reduce((acc, item) => {
          const level = item.difficulty_level || 'BEGINNER'
          acc[level] = (acc[level] || 0) + 1
          return acc
        }, {} as Record<string, number>)

        const totalQuestions = Math.floor(
          content.reduce((sum, item) => sum + item.content_text.length, 0) / 200
        )

        const estimatedDuration = Math.ceil(totalQuestions * 1.5) // 1.5 minutes per question

        const warnings: string[] = []
        if (content.length < 3) {
          warnings.push('Limited content available for some selected topics')
        }

        const response: TopicPreviewResponse = {
          selectedTopics,
          combinedPreview: {
            totalItems: content.length,
            estimatedQuestions: Math.max(totalQuestions, 5),
            difficultyBreakdown: difficultyBreakdown as any,
            sampleTitles: content.slice(0, 5).map(c => c.title)
          },
          estimatedExamMetrics: {
            totalQuestions: Math.max(totalQuestions, 5),
            difficultyDistribution: difficultyBreakdown as any,
            estimatedDuration
          },
          warnings: warnings.length > 0 ? warnings : undefined
        }

        return response
      } catch (error) {
        console.error('Get content preview for topics error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to generate content preview'
        })
      }
    }),

  // Get relevant content chunks using vector similarity search for exam generation
  getRelevantChunks: publicProcedure
    .input(z.object({
      selectedTopics: z.array(z.string()).min(1),
      questionCount: z.number().min(5).max(50),
      difficultyDistribution: z.object({
        easy: z.number().min(0).max(100),
        medium: z.number().min(0).max(100),
        hard: z.number().min(0).max(100)
      }),
      diversityThreshold: z.number().min(0).max(1).default(0.7),
      maxChunksPerTopic: z.number().min(1).max(20).default(10)
    }))
    .query(async ({ input }) => {
      try {
        const { 
          selectedTopics, 
          questionCount, 
          difficultyDistribution, 
          diversityThreshold,
          maxChunksPerTopic 
        } = input

        // Validate difficulty distribution adds up to 100%
        const totalDifficulty = difficultyDistribution.easy + difficultyDistribution.medium + difficultyDistribution.hard
        if (Math.abs(totalDifficulty - 100) > 1) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Difficulty distribution must add up to 100%'
          })
        }

        // Calculate required chunks per difficulty level
        const requiredChunks = {
          easy: Math.ceil((questionCount * difficultyDistribution.easy) / 100),
          medium: Math.ceil((questionCount * difficultyDistribution.medium) / 100),
          hard: Math.ceil((questionCount * difficultyDistribution.hard) / 100)
        }

        // Search for relevant content chunks using vector similarity
        const relevantChunks = await searchSimilarContent({
          topics: selectedTopics,
          requiredChunks,
          diversityThreshold,
          maxChunksPerTopic
        })

        // Group chunks by difficulty and topic for analysis
        const chunksByDifficulty = {
          easy: relevantChunks.filter(chunk => 
            chunk.difficulty_level === 'BEGINNER' || chunk.difficulty_level === 'beginner'
          ),
          medium: relevantChunks.filter(chunk => 
            chunk.difficulty_level === 'INTERMEDIATE' || chunk.difficulty_level === 'intermediate'
          ),
          hard: relevantChunks.filter(chunk => 
            chunk.difficulty_level === 'ADVANCED' || chunk.difficulty_level === 'advanced'
          )
        }

        const chunksByTopic = selectedTopics.reduce((acc, topic) => {
          acc[topic] = relevantChunks.filter(chunk => 
            chunk.topic?.toLowerCase().includes(topic.toLowerCase())
          )
          return acc
        }, {} as Record<string, typeof relevantChunks>)

        // Calculate coverage metrics
        const coverageAnalysis = {
          totalChunks: relevantChunks.length,
          difficultyDistribution: {
            easy: chunksByDifficulty.easy.length,
            medium: chunksByDifficulty.medium.length,
            hard: chunksByDifficulty.hard.length
          },
          topicCoverage: Object.entries(chunksByTopic).map(([topic, chunks]) => ({
            topic,
            chunkCount: chunks.length,
            avgSimilarity: chunks.reduce((sum, chunk) => sum + (chunk.similarity || 0), 0) / chunks.length
          })),
          qualityMetrics: {
            avgSimilarity: relevantChunks.reduce((sum, chunk) => sum + (chunk.similarity || 0), 0) / relevantChunks.length,
            diversityScore: calculateDiversityScore(relevantChunks, diversityThreshold),
            contentRichness: relevantChunks.reduce((sum, chunk) => sum + chunk.content_text.length, 0) / relevantChunks.length
          }
        }

        // Generate warnings if coverage is inadequate
        const warnings: string[] = []
        if (relevantChunks.length < questionCount * 1.5) {
          warnings.push('Limited content available - may result in fewer questions than requested')
        }
        
        Object.entries(chunksByDifficulty).forEach(([level, chunks]) => {
          const required = requiredChunks[level as keyof typeof requiredChunks]
          if (chunks.length < required) {
            warnings.push(`Insufficient ${level} content - only ${chunks.length} chunks found, ${required} needed`)
          }
        })

        selectedTopics.forEach(topic => {
          if (chunksByTopic[topic].length === 0) {
            warnings.push(`No content found for topic: ${topic}`)
          }
        })

        return {
          chunks: relevantChunks.map(chunk => ({
            id: chunk.id,
            content_text: chunk.content_text,
            source_type: chunk.source_type,
            source_id: chunk.source_id,
            difficulty_level: chunk.difficulty_level,
            topic: chunk.topic,
            title: chunk.title,
            similarity: chunk.similarity,
            token_count: chunk.token_count,
            chunk_order: chunk.chunk_order
          })),
          analysis: coverageAnalysis,
          warnings: warnings.length > 0 ? warnings : undefined,
          searchMetadata: {
            selectedTopics,
            requestedQuestions: questionCount,
            difficultyDistribution,
            searchTimestamp: new Date().toISOString()
          }
        }
      } catch (error) {
        console.error('Get relevant chunks error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to retrieve relevant content chunks'
        })
      }
    }),

  // Content validation procedures
  validateContent: protectedProcedure
    .input(z.object({
      contentId: z.string(),
      validationTypes: z.array(z.enum(['ACCURACY', 'COMPLETENESS', 'ATTRIBUTION'])),
      forceRevalidation: z.boolean().optional()
    }))
    .mutation(async ({ input }) => {
      try {
        const validationService = new ContentValidationService()
        return await validationService.validateContent({
          content_id: input.contentId,
          validation_types: input.validationTypes,
          force_revalidation: input.forceRevalidation
        })
      } catch (error) {
        console.error('Content validation error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to validate content'
        })
      }
    }),

  getValidationStatus: protectedProcedure
    .input(z.object({
      contentId: z.string()
    }))
    .query(async ({ input }) => {
      try {
        const validationService = new ContentValidationService()
        return await validationService.getValidationStatus(input.contentId)
      } catch (error) {
        console.error('Get validation status error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get validation status'
        })
      }
    }),

  updateContentValidation: protectedProcedure
    .input(z.object({
      contentId: z.string(),
      status: z.enum(['VALIDATED', 'REJECTED']),
      details: z.string()
    }))
    .mutation(async ({ input }) => {
      try {
        const validationService = new ContentValidationService()
        await validationService.updateContentValidation(
          input.contentId,
          input.status,
          input.details
        )
        return { success: true }
      } catch (error) {
        console.error('Update content validation error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to update content validation'
        })
      }
    }),

  getContentsPendingValidation: protectedProcedure
    .input(z.object({
      limit: z.number().optional().default(50)
    }))
    .query(async ({ input }) => {
      try {
        const validationService = new ContentValidationService()
        return await validationService.getContentsPendingValidation(input.limit)
      } catch (error) {
        console.error('Get pending validation error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get contents pending validation'
        })
      }
    }),

  getValidationHistory: protectedProcedure
    .input(z.object({
      contentId: z.string()
    }))
    .query(async ({ input }) => {
      try {
        const validationService = new ContentValidationService()
        return await validationService.getValidationHistory(input.contentId)
      } catch (error) {
        console.error('Get validation history error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get validation history'
        })
      }
    }),

  getValidationRules: protectedProcedure
    .query(async () => {
      try {
        const validationService = new ContentValidationService()
        return await validationService.getAllValidationRules()
      } catch (error) {
        console.error('Get validation rules error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get validation rules'
        })
      }
    })
})

// Helper function to calculate diversity score
function calculateDiversityScore(chunks: any[], threshold: number): number {
  if (chunks.length < 2) return 1.0
  
  let similarPairs = 0
  let totalPairs = 0
  
  for (let i = 0; i < chunks.length; i++) {
    for (let j = i + 1; j < chunks.length; j++) {
      totalPairs++
      // Simple diversity check based on content overlap
      const chunk1Words = new Set(chunks[i].content_text.toLowerCase().split(/\s+/))
      const chunk2Words = new Set(chunks[j].content_text.toLowerCase().split(/\s+/))
      
      const intersection = new Set([...chunk1Words].filter(x => chunk2Words.has(x)))
      const union = new Set([...chunk1Words, ...chunk2Words])
      const similarity = intersection.size / union.size
      
      if (similarity > threshold) {
        similarPairs++
      }
    }
  }
  
  return totalPairs > 0 ? 1 - (similarPairs / totalPairs) : 1.0
}