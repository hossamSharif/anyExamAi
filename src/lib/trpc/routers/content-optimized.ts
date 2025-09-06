import { z } from 'zod'
import { router, protectedProcedure, publicProcedure } from '../init'
import { TRPCError } from '@trpc/server'
import { searchSimilarContentOptimized } from '@/lib/services/vector-search-optimized'
import { redisCache, CacheKeyGenerator, CacheInvalidationTags } from '@/lib/cache/redis-cache'
import { executeMonitoredVectorSearch } from '@/lib/services/query-performance-monitor'
import { vectorSearchPool } from '@/lib/services/connection-pool'
import { prisma } from '@/lib/prisma'

export const contentOptimizedRouter = router({
  /**
   * Get category hierarchy with caching
   */
  getCategoryHierarchy: publicProcedure
    .input(z.object({
      subject: z.string().optional(),
      includeStats: z.boolean().default(false)
    }))
    .query(async ({ input }) => {
      const { subject, includeStats } = input
      const cacheKey = CacheKeyGenerator.categoryHierarchy(subject)
      
      return await redisCache.getOrSet(
        cacheKey,
        async () => {
          console.log(`Fetching category hierarchy for subject: ${subject || 'all'}`)
          
          return await executeMonitoredVectorSearch(
            'category_hierarchy',
            async () => {
              // Get unique subjects
              const subjects = await prisma.curated_content.findMany({
                where: subject ? { subject } : {},
                select: { 
                  subject: true, 
                  topic: true,
                  difficulty_level: true,
                  validation_status: true
                },
                distinct: ['subject', 'topic'],
                orderBy: [
                  { subject: 'asc' },
                  { topic: 'asc' }
                ]
              })

              // Group by subject and topic
              const hierarchy = subjects.reduce((acc, item) => {
                if (!acc[item.subject]) {
                  acc[item.subject] = {
                    subject: item.subject,
                    topics: [],
                    totalContent: 0,
                    validatedContent: 0
                  }
                }

                const existingTopic = acc[item.subject].topics.find(t => t.topic === item.topic)
                if (!existingTopic) {
                  acc[item.subject].topics.push({
                    topic: item.topic,
                    difficulty_levels: [item.difficulty_level],
                    contentCount: 1,
                    validatedCount: item.validation_status === 'VALIDATED' ? 1 : 0
                  })
                } else {
                  if (!existingTopic.difficulty_levels.includes(item.difficulty_level)) {
                    existingTopic.difficulty_levels.push(item.difficulty_level)
                  }
                  existingTopic.contentCount++
                  if (item.validation_status === 'VALIDATED') {
                    existingTopic.validatedCount++
                  }
                }

                acc[item.subject].totalContent++
                if (item.validation_status === 'VALIDATED') {
                  acc[item.subject].validatedContent++
                }

                return acc
              }, {} as Record<string, any>)

              // Add statistics if requested
              if (includeStats) {
                for (const subjectData of Object.values(hierarchy) as any[]) {
                  subjectData.stats = {
                    validationRate: subjectData.totalContent > 0 
                      ? (subjectData.validatedContent / subjectData.totalContent) * 100 
                      : 0,
                    topicCount: subjectData.topics.length,
                    avgContentPerTopic: subjectData.topics.length > 0 
                      ? Math.round(subjectData.totalContent / subjectData.topics.length) 
                      : 0
                  }
                }
              }

              return {
                subjects: Object.values(hierarchy),
                totalSubjects: Object.keys(hierarchy).length,
                fetchedAt: new Date().toISOString()
              }
            }
          )
        },
        300 // 5 minutes TTL
      )
    }),

  /**
   * Get topics for a subject with caching and prefetching
   */
  getTopics: publicProcedure
    .input(z.object({
      subject: z.string(),
      difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
      limit: z.number().min(1).max(100).default(50)
    }))
    .query(async ({ input }) => {
      const { subject, difficulty, limit } = input
      const cacheKey = CacheKeyGenerator.topicContent(subject, difficulty)
      
      return await redisCache.getOrSet(
        cacheKey,
        async () => {
          return await executeMonitoredVectorSearch(
            'get_topics',
            async () => {
              const where: any = { subject }
              if (difficulty) {
                where.difficulty_level = difficulty
              }

              const topics = await prisma.curated_content.findMany({
                where,
                select: {
                  topic: true,
                  difficulty_level: true,
                  title: true,
                  validation_status: true,
                  quality_score: true
                },
                distinct: ['topic', 'difficulty_level'],
                take: limit,
                orderBy: [
                  { quality_score: 'desc' },
                  { topic: 'asc' }
                ]
              })

              // Group and enrich topics
              const topicGroups = topics.reduce((acc, item) => {
                const key = item.topic
                if (!acc[key]) {
                  acc[key] = {
                    topic: item.topic,
                    difficulties: [],
                    avgQualityScore: 0,
                    validatedContent: 0,
                    totalContent: 0
                  }
                }

                acc[key].difficulties.push({
                  level: item.difficulty_level,
                  qualityScore: item.quality_score,
                  isValidated: item.validation_status === 'VALIDATED'
                })
                
                acc[key].totalContent++
                if (item.validation_status === 'VALIDATED') {
                  acc[key].validatedContent++
                }

                return acc
              }, {} as Record<string, any>)

              // Calculate averages
              Object.values(topicGroups).forEach((group: any) => {
                const scores = group.difficulties
                  .filter((d: any) => d.qualityScore != null)
                  .map((d: any) => d.qualityScore)
                
                group.avgQualityScore = scores.length > 0 
                  ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length 
                  : 0
              })

              return {
                topics: Object.values(topicGroups),
                subject,
                totalTopics: Object.keys(topicGroups).length,
                fetchedAt: new Date().toISOString()
              }
            }
          )
        },
        300 // 5 minutes TTL
      )
    }),

  /**
   * Optimized content search with multi-level caching
   */
  searchRelevantContent: protectedProcedure
    .input(z.object({
      topics: z.array(z.string()).min(1).max(10),
      requiredChunks: z.object({
        easy: z.number().min(0).max(25),
        medium: z.number().min(0).max(25),
        hard: z.number().min(0).max(25)
      }),
      diversityThreshold: z.number().min(0).max(1).default(0.7),
      maxChunksPerTopic: z.number().min(1).max(20).default(10),
      useCache: z.boolean().default(true),
      searchThreshold: z.number().min(0.1).max(1).default(0.7)
    }))
    .query(async ({ input }) => {
      const { topics, requiredChunks, diversityThreshold, maxChunksPerTopic, useCache, searchThreshold } = input
      
      const cacheKey = CacheKeyGenerator.vectorSearch(topics, {
        requiredChunks,
        diversityThreshold,
        maxChunksPerTopic,
        searchThreshold
      })

      if (useCache) {
        const cached = await redisCache.get(cacheKey)
        if (cached) {
          console.log(`Cache hit for vector search: ${topics.join(', ')}`)
          return cached
        }
      }

      const result = await executeMonitoredVectorSearch(
        'search_relevant_content',
        async () => {
          return await vectorSearchPool.executeVectorSearchWithTimeout(
            async (prisma) => {
              const chunks = await searchSimilarContentOptimized({
                topics,
                requiredChunks,
                diversityThreshold,
                maxChunksPerTopic,
                useCache: false, // Skip internal cache since we're using Redis
                searchThreshold
              })

              return {
                chunks,
                totalChunks: chunks.length,
                searchMetrics: {
                  topicsSearched: topics.length,
                  averageSimilarity: chunks.length > 0 
                    ? chunks.reduce((sum, chunk) => sum + (chunk.similarity || 0), 0) / chunks.length 
                    : 0,
                  difficultyDistribution: chunks.reduce((acc, chunk) => {
                    const difficulty = chunk.difficulty_level?.toLowerCase() || 'unknown'
                    acc[difficulty] = (acc[difficulty] || 0) + 1
                    return acc
                  }, {} as Record<string, number>)
                },
                searchedAt: new Date().toISOString()
              }
            },
            15000 // 15 second timeout
          )
        }
      )

      // Cache the result with tags for invalidation
      if (useCache) {
        await redisCache.setWithTags(
          cacheKey,
          result,
          [
            CacheInvalidationTags.CONTENT_UPDATED,
            ...topics.map(topic => CacheInvalidationTags.forTopic(topic))
          ],
          900 // 15 minutes TTL
        )
      }

      return result
    }),

  /**
   * Get content preview with caching
   */
  getContentPreview: publicProcedure
    .input(z.object({
      topic: z.string(),
      difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
      limit: z.number().min(1).max(20).default(5)
    }))
    .query(async ({ input }) => {
      const { topic, difficulty, limit } = input
      const cacheKey = `content_preview:${topic}:${difficulty || 'all'}:${limit}`
      
      return await redisCache.getOrSet(
        cacheKey,
        async () => {
          return await executeMonitoredVectorSearch(
            'content_preview',
            async () => {
              const where: any = {
                topic: { contains: topic, mode: 'insensitive' },
                validation_status: { in: ['VALIDATED', 'PENDING'] }
              }
              
              if (difficulty) {
                where.difficulty_level = difficulty
              }

              const content = await prisma.curated_content.findMany({
                where,
                select: {
                  id: true,
                  topic: true,
                  title: true,
                  content_text: true,
                  difficulty_level: true,
                  quality_score: true,
                  validation_status: true,
                  source_attribution: true
                },
                take: limit,
                orderBy: [
                  { validation_status: 'desc' },
                  { quality_score: 'desc' },
                  { created_at: 'desc' }
                ]
              })

              return {
                content: content.map(item => ({
                  ...item,
                  preview: item.content_text.substring(0, 300) + '...',
                  wordCount: item.content_text.split(/\s+/).length,
                  estimatedReadTime: Math.ceil(item.content_text.split(/\s+/).length / 200) // 200 WPM
                })),
                topic,
                difficulty,
                totalFound: content.length,
                fetchedAt: new Date().toISOString()
              }
            }
          )
        },
        600 // 10 minutes TTL
      )
    }),

  /**
   * Invalidate content caches (for admin use)
   */
  invalidateContentCache: protectedProcedure
    .input(z.object({
      type: z.enum(['all', 'categories', 'topics', 'search', 'content']),
      subject: z.string().optional(),
      topic: z.string().optional()
    }))
    .mutation(async ({ input }) => {
      const { type, subject, topic } = input

      let deletedKeys = 0

      try {
        switch (type) {
          case 'all':
            deletedKeys = await redisCache.deletePattern('*')
            break
            
          case 'categories':
            deletedKeys = await redisCache.invalidateByTags([CacheInvalidationTags.CATEGORIES_CHANGED])
            break
            
          case 'topics':
            if (subject) {
              deletedKeys = await redisCache.invalidateByTags([CacheInvalidationTags.forSubject(subject)])
            }
            break
            
          case 'search':
            deletedKeys = await redisCache.deletePattern('vector_search:*')
            break
            
          case 'content':
            if (topic) {
              deletedKeys = await redisCache.invalidateByTags([CacheInvalidationTags.forTopic(topic)])
            } else {
              deletedKeys = await redisCache.invalidateByTags([CacheInvalidationTags.CONTENT_UPDATED])
            }
            break
        }

        return {
          success: true,
          deletedKeys,
          message: `Successfully invalidated ${deletedKeys} cache entries`
        }
        
      } catch (error) {
        console.error('Cache invalidation error:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to invalidate cache'
        })
      }
    }),

  /**
   * Get cache statistics
   */
  getCacheStats: protectedProcedure
    .query(async () => {
      try {
        const redisStats = await redisCache.getStats()
        
        return {
          redis: redisStats,
          timestamp: new Date().toISOString()
        }
      } catch (error) {
        console.error('Error getting cache stats:', error)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get cache statistics'
        })
      }
    })
})