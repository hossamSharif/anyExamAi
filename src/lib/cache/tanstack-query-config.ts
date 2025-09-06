import { QueryClient, QueryCache, MutationCache } from '@tanstack/react-query'
import { toast } from '@/components/ui/toast'

/**
 * TanStack Query configuration optimized for exam application performance
 * Implements intelligent caching, background updates, and error handling
 */

// Cache time configurations based on data volatility
export const CACHE_TIMES = {
  // Static or rarely changing data - 30 minutes
  STATIC: {
    staleTime: 30 * 60 * 1000, // 30 minutes
    cacheTime: 60 * 60 * 1000, // 1 hour
  },
  
  // Category/subject data - 5 minutes stale, 30 minutes cache
  CATEGORIES: {
    staleTime: 5 * 60 * 1000, // 5 minutes
    cacheTime: 30 * 60 * 1000, // 30 minutes
  },
  
  // Content data - 2 minutes stale, 15 minutes cache
  CONTENT: {
    staleTime: 2 * 60 * 1000, // 2 minutes
    cacheTime: 15 * 60 * 1000, // 15 minutes
  },
  
  // User-specific data - 1 minute stale, 5 minutes cache
  USER_DATA: {
    staleTime: 1 * 60 * 1000, // 1 minute
    cacheTime: 5 * 60 * 1000, // 5 minutes
  },
  
  // Real-time data - 30 seconds stale, 2 minutes cache
  REAL_TIME: {
    staleTime: 30 * 1000, // 30 seconds
    cacheTime: 2 * 60 * 1000, // 2 minutes
  },

  // Exam generation progress - no stale time, short cache
  PROGRESS: {
    staleTime: 0,
    cacheTime: 1 * 60 * 1000, // 1 minute
  }
} as const

/**
 * Performance monitoring for TanStack Query
 */
class QueryPerformanceMonitor {
  private metrics = {
    totalQueries: 0,
    cacheHits: 0,
    cacheMisses: 0,
    errors: 0,
    averageQueryTime: 0,
    queryTimes: [] as number[]
  }

  recordQuery(startTime: number, fromCache: boolean, error?: boolean): void {
    const queryTime = Date.now() - startTime
    
    this.metrics.totalQueries++
    if (error) {
      this.metrics.errors++
    } else if (fromCache) {
      this.metrics.cacheHits++
    } else {
      this.metrics.cacheMisses++
    }

    this.metrics.queryTimes.push(queryTime)
    if (this.metrics.queryTimes.length > 100) {
      this.metrics.queryTimes.shift()
    }

    this.metrics.averageQueryTime = this.metrics.queryTimes.reduce((a, b) => a + b, 0) / this.metrics.queryTimes.length
  }

  getStats() {
    return {
      ...this.metrics,
      cacheHitRate: this.metrics.totalQueries > 0 
        ? (this.metrics.cacheHits / this.metrics.totalQueries) * 100 
        : 0,
      errorRate: this.metrics.totalQueries > 0 
        ? (this.metrics.errors / this.metrics.totalQueries) * 100 
        : 0
    }
  }

  reset(): void {
    this.metrics = {
      totalQueries: 0,
      cacheHits: 0,
      cacheMisses: 0,
      errors: 0,
      averageQueryTime: 0,
      queryTimes: []
    }
  }
}

export const queryPerformanceMonitor = new QueryPerformanceMonitor()

/**
 * Create optimized QueryClient instance
 */
export function createOptimizedQueryClient(): QueryClient {
  const queryCache = new QueryCache({
    onError: (error, query) => {
      const startTime = query.meta?.startTime as number || Date.now()
      queryPerformanceMonitor.recordQuery(startTime, false, true)
      
      // Only show error toast for user-initiated queries (not background refetches)
      if (query.state.fetchFailureCount <= 1) {
        toast({
          title: 'Query Error',
          description: `Failed to fetch data: ${error.message}`,
          variant: 'destructive'
        })
      }
    },
    
    onSuccess: (data, query) => {
      const startTime = query.meta?.startTime as number || Date.now()
      const fromCache = query.state.dataUpdatedAt < Date.now() - 1000
      queryPerformanceMonitor.recordQuery(startTime, fromCache)
    }
  })

  const mutationCache = new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      // Show error toast for mutations
      toast({
        title: 'Operation Failed',
        description: error.message,
        variant: 'destructive'
      })
    }
  })

  return new QueryClient({
    queryCache,
    mutationCache,
    defaultOptions: {
      queries: {
        // Global query defaults optimized for performance
        staleTime: CACHE_TIMES.CONTENT.staleTime,
        cacheTime: CACHE_TIMES.CONTENT.cacheTime,
        
        // Retry configuration
        retry: (failureCount, error) => {
          // Don't retry on 4xx errors
          if (error.message.includes('4')) return false
          return failureCount < 2
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
        
        // Background refetch configuration
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        refetchInterval: false, // Disable automatic intervals by default
        
        // Performance optimizations
        structuralSharing: true, // Enable structural sharing for better performance
        keepPreviousData: true, // Keep previous data while fetching new data
        
        // Network mode
        networkMode: 'offlineFirst',

        meta: {
          startTime: Date.now()
        }
      },
      
      mutations: {
        // Global mutation defaults
        retry: 1,
        networkMode: 'offlineFirst',
        
        onError: (error) => {
          console.error('Mutation error:', error)
        }
      }
    }
  })
}

/**
 * Query key factories for consistent caching
 */
export const queryKeys = {
  // Categories and subjects
  categories: ['categories'] as const,
  categoryHierarchy: (subject?: string) => ['categories', 'hierarchy', subject] as const,
  subjects: ['subjects'] as const,
  
  // Topics and content
  topics: (subject: string) => ['topics', subject] as const,
  topicRefinement: (subject: string, initialTopic: string) => 
    ['topic-refinement', subject, initialTopic] as const,
  contentPreview: (topic: string, difficulty?: string) => 
    ['content-preview', topic, difficulty] as const,
  
  // Vector search and content retrieval  
  vectorSearch: (topics: string[], params: any) => 
    ['vector-search', { topics: topics.sort(), ...params }] as const,
  relevantContent: (topics: string[], requirements: any) => 
    ['relevant-content', { topics: topics.sort(), requirements }] as const,
  
  // Exams
  exams: ['exams'] as const,
  exam: (examId: string) => ['exams', examId] as const,
  examGeneration: (config: any) => ['exam-generation', config] as const,
  examProgress: (examId: string) => ['exam-progress', examId] as const,
  userExams: (userId: string) => ['exams', 'user', userId] as const,
  
  // Quality and validation
  qualityMetrics: (examId: string) => ['quality-metrics', examId] as const,
  contentValidation: (contentId: string) => ['content-validation', contentId] as const,
  duplicateDetection: (examId?: string) => ['duplicate-detection', examId] as const,
  
  // User data
  user: (userId: string) => ['user', userId] as const,
  userProfile: (userId: string) => ['user', userId, 'profile'] as const,
  
  // Performance monitoring
  performanceStats: ['performance-stats'] as const,
  cacheStats: ['cache-stats'] as const
} as const

/**
 * Cache invalidation utilities
 */
export class CacheInvalidator {
  constructor(private queryClient: QueryClient) {}

  /**
   * Invalidate categories when content is updated
   */
  async invalidateCategories(): Promise<void> {
    await Promise.all([
      this.queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
      this.queryClient.invalidateQueries({ queryKey: queryKeys.subjects })
    ])
  }

  /**
   * Invalidate content-related queries
   */
  async invalidateContent(subject?: string, topic?: string): Promise<void> {
    const promises = [
      this.queryClient.invalidateQueries({ queryKey: ['content-preview'] }),
      this.queryClient.invalidateQueries({ queryKey: ['vector-search'] }),
      this.queryClient.invalidateQueries({ queryKey: ['relevant-content'] })
    ]

    if (subject) {
      promises.push(
        this.queryClient.invalidateQueries({ queryKey: queryKeys.topics(subject) })
      )
    }

    await Promise.all(promises)
  }

  /**
   * Invalidate exam-related queries
   */
  async invalidateExams(userId?: string, examId?: string): Promise<void> {
    const promises = [
      this.queryClient.invalidateQueries({ queryKey: queryKeys.exams })
    ]

    if (userId) {
      promises.push(
        this.queryClient.invalidateQueries({ queryKey: queryKeys.userExams(userId) })
      )
    }

    if (examId) {
      promises.push(
        this.queryClient.invalidateQueries({ queryKey: queryKeys.exam(examId) }),
        this.queryClient.invalidateQueries({ queryKey: queryKeys.examProgress(examId) }),
        this.queryClient.invalidateQueries({ queryKey: queryKeys.qualityMetrics(examId) })
      )
    }

    await Promise.all(promises)
  }

  /**
   * Selective invalidation based on mutation type
   */
  async invalidateByMutationType(
    mutationType: 'content' | 'exam' | 'user' | 'validation',
    context?: any
  ): Promise<void> {
    switch (mutationType) {
      case 'content':
        await this.invalidateContent(context?.subject, context?.topic)
        await this.invalidateCategories()
        break
        
      case 'exam':
        await this.invalidateExams(context?.userId, context?.examId)
        break
        
      case 'user':
        await this.queryClient.invalidateQueries({ 
          queryKey: queryKeys.user(context?.userId) 
        })
        break
        
      case 'validation':
        await Promise.all([
          this.queryClient.invalidateQueries({ 
            queryKey: queryKeys.contentValidation(context?.contentId) 
          }),
          this.invalidateContent()
        ])
        break
    }
  }

  /**
   * Smart prefetch for anticipated data
   */
  async prefetchAnticipatedData(context: {
    currentSubject?: string
    selectedTopics?: string[]
    userId?: string
  }): Promise<void> {
    const { currentSubject, selectedTopics, userId } = context
    const prefetchPromises = []

    // Prefetch related topics if on a subject
    if (currentSubject) {
      prefetchPromises.push(
        this.queryClient.prefetchQuery({
          queryKey: queryKeys.topics(currentSubject),
          staleTime: CACHE_TIMES.CATEGORIES.staleTime
        })
      )
    }

    // Prefetch content previews for selected topics
    if (selectedTopics && selectedTopics.length > 0) {
      for (const topic of selectedTopics.slice(0, 3)) { // Limit to first 3 topics
        prefetchPromises.push(
          this.queryClient.prefetchQuery({
            queryKey: queryKeys.contentPreview(topic),
            staleTime: CACHE_TIMES.CONTENT.staleTime
          })
        )
      }
    }

    // Prefetch user exams
    if (userId) {
      prefetchPromises.push(
        this.queryClient.prefetchQuery({
          queryKey: queryKeys.userExams(userId),
          staleTime: CACHE_TIMES.USER_DATA.staleTime
        })
      )
    }

    await Promise.allSettled(prefetchPromises)
  }
}

/**
 * Cache warming strategies for application startup
 */
export class CacheWarmer {
  constructor(private queryClient: QueryClient) {}

  /**
   * Warm essential data on application startup
   */
  async warmEssentialCache(): Promise<void> {
    console.log('Warming essential cache...')
    
    const warmupPromises = [
      // Warm category hierarchy
      this.queryClient.prefetchQuery({
        queryKey: queryKeys.categories,
        staleTime: CACHE_TIMES.CATEGORIES.staleTime
      }),
      
      // Warm subjects list
      this.queryClient.prefetchQuery({
        queryKey: queryKeys.subjects,
        staleTime: CACHE_TIMES.CATEGORIES.staleTime
      }),
      
      // Warm performance stats
      this.queryClient.prefetchQuery({
        queryKey: queryKeys.performanceStats,
        staleTime: CACHE_TIMES.STATIC.staleTime
      })
    ]

    await Promise.allSettled(warmupPromises)
    console.log('Essential cache warming completed')
  }

  /**
   * Background cache warming for popular content
   */
  async warmPopularContent(popularSubjects: string[]): Promise<void> {
    console.log(`Warming cache for popular subjects: ${popularSubjects.join(', ')}`)
    
    const warmupPromises = popularSubjects.slice(0, 5).map(subject => // Limit to top 5
      this.queryClient.prefetchQuery({
        queryKey: queryKeys.topics(subject),
        staleTime: CACHE_TIMES.CATEGORIES.staleTime
      })
    )

    await Promise.allSettled(warmupPromises)
    console.log('Popular content cache warming completed')
  }
}

/**
 * Export configured query client instance
 */
export const queryClient = createOptimizedQueryClient()
export const cacheInvalidator = new CacheInvalidator(queryClient)
export const cacheWarmer = new CacheWarmer(queryClient)