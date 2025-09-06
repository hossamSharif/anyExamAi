import { createClient, RedisClientType } from 'redis'

/**
 * Redis-based caching service for server-side caching
 * Integrates with Supabase Redis instance for high-performance caching
 */
class RedisCacheService {
  private static instance: RedisCacheService
  private client: RedisClientType | null = null
  private isConnected = false
  private connectionRetries = 0
  private readonly maxRetries = 5

  private constructor() {
    this.initializeConnection()
  }

  public static getInstance(): RedisCacheService {
    if (!RedisCacheService.instance) {
      RedisCacheService.instance = new RedisCacheService()
    }
    return RedisCacheService.instance
  }

  private async initializeConnection(): Promise<void> {
    try {
      // Use Supabase Redis connection or fallback to local Redis
      const redisUrl = process.env.REDIS_URL || process.env.SUPABASE_REDIS_URL || 'redis://localhost:6379'
      
      this.client = createClient({
        url: redisUrl,
        socket: {
          connectTimeout: 10000,
          lazyConnect: true,
          reconnectStrategy: (retries) => {
            if (retries > this.maxRetries) {
              console.error('Redis connection failed after maximum retries')
              return false
            }
            const delay = Math.min(retries * 1000, 5000)
            console.log(`Retrying Redis connection in ${delay}ms (attempt ${retries})`)
            return delay
          }
        }
      })

      this.client.on('error', (error) => {
        console.error('Redis connection error:', error)
        this.isConnected = false
      })

      this.client.on('connect', () => {
        console.log('Redis client connected')
        this.isConnected = true
        this.connectionRetries = 0
      })

      this.client.on('ready', () => {
        console.log('Redis client ready')
      })

      this.client.on('end', () => {
        console.log('Redis connection ended')
        this.isConnected = false
      })

      await this.client.connect()
    } catch (error) {
      console.error('Failed to initialize Redis connection:', error)
      this.isConnected = false
    }
  }

  /**
   * Set cache value with TTL
   */
  public async set(
    key: string, 
    value: any, 
    ttlSeconds: number = 3600
  ): Promise<boolean> {
    if (!this.isConnected || !this.client) {
      console.warn('Redis not connected, skipping cache set')
      return false
    }

    try {
      const serialized = JSON.stringify({
        data: value,
        timestamp: Date.now(),
        ttl: ttlSeconds
      })
      
      await this.client.setEx(this.prefixKey(key), ttlSeconds, serialized)
      return true
    } catch (error) {
      console.error('Redis cache set error:', error)
      return false
    }
  }

  /**
   * Get cache value
   */
  public async get<T>(key: string): Promise<T | null> {
    if (!this.isConnected || !this.client) {
      return null
    }

    try {
      const cached = await this.client.get(this.prefixKey(key))
      if (!cached) return null

      const parsed = JSON.parse(cached)
      
      // Check if data is still fresh (additional validation)
      const age = Date.now() - parsed.timestamp
      if (age > parsed.ttl * 1000) {
        // Data is stale, remove it
        await this.delete(key)
        return null
      }

      return parsed.data as T
    } catch (error) {
      console.error('Redis cache get error:', error)
      return null
    }
  }

  /**
   * Delete cache key
   */
  public async delete(key: string): Promise<boolean> {
    if (!this.isConnected || !this.client) {
      return false
    }

    try {
      const result = await this.client.del(this.prefixKey(key))
      return result > 0
    } catch (error) {
      console.error('Redis cache delete error:', error)
      return false
    }
  }

  /**
   * Delete multiple keys matching pattern
   */
  public async deletePattern(pattern: string): Promise<number> {
    if (!this.isConnected || !this.client) {
      return 0
    }

    try {
      const keys = await this.client.keys(this.prefixKey(pattern))
      if (keys.length === 0) return 0

      const result = await this.client.del(keys)
      return result
    } catch (error) {
      console.error('Redis cache delete pattern error:', error)
      return 0
    }
  }

  /**
   * Check if key exists
   */
  public async exists(key: string): Promise<boolean> {
    if (!this.isConnected || !this.client) {
      return false
    }

    try {
      const result = await this.client.exists(this.prefixKey(key))
      return result === 1
    } catch (error) {
      console.error('Redis cache exists error:', error)
      return false
    }
  }

  /**
   * Set cache with automatic key generation
   */
  public async setWithAutoKey(
    keyPrefix: string,
    value: any,
    ttlSeconds: number = 3600
  ): Promise<string | null> {
    const key = this.generateCacheKey(keyPrefix, value)
    const success = await this.set(key, value, ttlSeconds)
    return success ? key : null
  }

  /**
   * Get or set pattern - get from cache or execute function and cache result
   */
  public async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds: number = 3600
  ): Promise<T> {
    // Try to get from cache first
    const cached = await this.get<T>(key)
    if (cached !== null) {
      return cached
    }

    // Execute fetcher and cache result
    const result = await fetcher()
    await this.set(key, result, ttlSeconds)
    
    return result
  }

  /**
   * Cache with tags for intelligent invalidation
   */
  public async setWithTags(
    key: string,
    value: any,
    tags: string[],
    ttlSeconds: number = 3600
  ): Promise<boolean> {
    const success = await this.set(key, value, ttlSeconds)
    if (!success) return false

    // Store tag associations
    for (const tag of tags) {
      await this.addToSet(`tag:${tag}`, key)
    }

    return true
  }

  /**
   * Invalidate all keys with specific tags
   */
  public async invalidateByTags(tags: string[]): Promise<number> {
    let totalDeleted = 0

    for (const tag of tags) {
      const keys = await this.getSetMembers(`tag:${tag}`)
      if (keys.length > 0) {
        // Delete all keys with this tag
        const deleted = await this.client?.del(keys.map(k => this.prefixKey(k))) || 0
        totalDeleted += deleted
        
        // Clean up the tag set
        await this.delete(`tag:${tag}`)
      }
    }

    return totalDeleted
  }

  /**
   * Get cache statistics
   */
  public async getStats() {
    if (!this.isConnected || !this.client) {
      return null
    }

    try {
      const info = await this.client.info('memory')
      const keyCount = await this.client.dbSize()
      
      return {
        connected: this.isConnected,
        keyCount,
        memoryInfo: this.parseRedisInfo(info),
        connectionRetries: this.connectionRetries
      }
    } catch (error) {
      console.error('Error getting Redis stats:', error)
      return null
    }
  }

  /**
   * Warm up cache with frequently accessed data
   */
  public async warmCache(warmupData: Array<{
    key: string
    fetcher: () => Promise<any>
    ttl: number
    tags?: string[]
  }>): Promise<void> {
    console.log(`Warming cache with ${warmupData.length} entries...`)
    
    const warmupPromises = warmupData.map(async ({ key, fetcher, ttl, tags }) => {
      try {
        const exists = await this.exists(key)
        if (!exists) {
          const data = await fetcher()
          if (tags) {
            await this.setWithTags(key, data, tags, ttl)
          } else {
            await this.set(key, data, ttl)
          }
        }
      } catch (error) {
        console.error(`Failed to warm cache for key ${key}:`, error)
      }
    })

    await Promise.all(warmupPromises)
    console.log('Cache warmup completed')
  }

  // Private helper methods
  private prefixKey(key: string): string {
    return `exam_ai:${key}`
  }

  private generateCacheKey(prefix: string, data: any): string {
    const hash = this.simpleHash(JSON.stringify(data))
    return `${prefix}:${hash}`
  }

  private simpleHash(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36)
  }

  private async addToSet(setKey: string, value: string): Promise<void> {
    if (this.client) {
      await this.client.sAdd(this.prefixKey(setKey), value)
    }
  }

  private async getSetMembers(setKey: string): Promise<string[]> {
    if (!this.client) return []
    
    try {
      return await this.client.sMembers(this.prefixKey(setKey))
    } catch (error) {
      console.error('Error getting set members:', error)
      return []
    }
  }

  private parseRedisInfo(info: string): Record<string, string> {
    const parsed: Record<string, string> = {}
    info.split('\r\n').forEach(line => {
      const [key, value] = line.split(':')
      if (key && value) {
        parsed[key] = value
      }
    })
    return parsed
  }

  /**
   * Graceful shutdown
   */
  public async shutdown(): Promise<void> {
    if (this.client) {
      await this.client.quit()
      this.isConnected = false
    }
  }
}

// Export singleton instance
export const redisCache = RedisCacheService.getInstance()

/**
 * Cache key generators for different data types
 */
export class CacheKeyGenerator {
  static vectorSearch(topics: string[], params: any): string {
    return `vector_search:${topics.sort().join(',')}:${JSON.stringify(params)}`
  }

  static categoryHierarchy(subject?: string): string {
    return subject ? `categories:${subject}` : 'categories:all'
  }

  static topicContent(topic: string, difficulty?: string): string {
    return difficulty ? `topic:${topic}:${difficulty}` : `topic:${topic}`
  }

  static examGeneration(config: any): string {
    return `exam_gen:${JSON.stringify(config)}`
  }

  static contentValidation(contentId: string): string {
    return `validation:${contentId}`
  }

  static userExams(userId: string): string {
    return `user_exams:${userId}`
  }
}

/**
 * Cache invalidation tags for intelligent cache management
 */
export class CacheInvalidationTags {
  static readonly CONTENT_UPDATED = 'content_updated'
  static readonly CATEGORIES_CHANGED = 'categories_changed'
  static readonly EXAMS_MODIFIED = 'exams_modified'
  static readonly VALIDATION_COMPLETED = 'validation_completed'
  static readonly USER_DATA_CHANGED = 'user_data_changed'

  static forContent(contentId: string): string {
    return `content:${contentId}`
  }

  static forUser(userId: string): string {
    return `user:${userId}`
  }

  static forTopic(topic: string): string {
    return `topic:${topic}`
  }

  static forSubject(subject: string): string {
    return `subject:${subject}`
  }
}