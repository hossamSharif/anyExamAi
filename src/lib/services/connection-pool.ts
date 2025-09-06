import { PrismaClient } from '@prisma/client'

/**
 * Connection pool optimization for concurrent vector searches
 * Manages database connections efficiently for high-performance vector operations
 */
class ConnectionPoolManager {
  private static instance: ConnectionPoolManager
  private prismaInstances: PrismaClient[] = []
  private currentIndex = 0
  private readonly maxConnections: number
  private readonly connectionTimeout: number

  private constructor() {
    // Configure based on environment
    this.maxConnections = parseInt(process.env.DB_POOL_SIZE || '10')
    this.connectionTimeout = parseInt(process.env.DB_TIMEOUT || '20000')
    
    this.initializePool()
  }

  public static getInstance(): ConnectionPoolManager {
    if (!ConnectionPoolManager.instance) {
      ConnectionPoolManager.instance = new ConnectionPoolManager()
    }
    return ConnectionPoolManager.instance
  }

  private initializePool(): void {
    for (let i = 0; i < this.maxConnections; i++) {
      const prisma = new PrismaClient({
        datasources: {
          db: {
            url: process.env.DATABASE_URL
          }
        },
        log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
      })

      // Configure connection for vector operations
      this.configureForVectorOperations(prisma)
      this.prismaInstances.push(prisma)
    }

    console.log(`Initialized connection pool with ${this.maxConnections} connections`)
  }

  private async configureForVectorOperations(prisma: PrismaClient): Promise<void> {
    try {
      // Optimize PostgreSQL settings for vector operations
      await prisma.$executeRaw`SET hnsw.ef_search = 100` // Better search quality
      await prisma.$executeRaw`SET max_parallel_workers_per_gather = 4` // Parallel processing
      await prisma.$executeRaw`SET work_mem = '256MB'` // More memory for sorting
      await prisma.$executeRaw`SET shared_preload_libraries = 'vector'` // Ensure vector extension
    } catch (error) {
      console.warn('Warning: Could not configure vector operation settings:', error.message)
    }
  }

  /**
   * Get the next available connection using round-robin
   */
  public getConnection(): PrismaClient {
    const connection = this.prismaInstances[this.currentIndex]
    this.currentIndex = (this.currentIndex + 1) % this.maxConnections
    return connection
  }

  /**
   * Execute a query with automatic connection management
   */
  public async executeWithPool<T>(
    operation: (prisma: PrismaClient) => Promise<T>,
    retries = 3
  ): Promise<T> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const connection = this.getConnection()
        return await operation(connection)
      } catch (error) {
        lastError = error as Error
        console.error(`Connection pool operation failed (attempt ${attempt + 1}/${retries}):`, error)
        
        if (attempt < retries - 1) {
          // Wait before retry with exponential backoff
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000))
        }
      }
    }

    throw lastError || new Error('Connection pool operation failed after all retries')
  }

  /**
   * Execute multiple operations in parallel with connection pooling
   */
  public async executeParallel<T>(
    operations: ((prisma: PrismaClient) => Promise<T>)[]
  ): Promise<T[]> {
    const promises = operations.map(operation => 
      this.executeWithPool(operation)
    )

    return Promise.all(promises)
  }

  /**
   * Get pool statistics for monitoring
   */
  public getPoolStats() {
    return {
      maxConnections: this.maxConnections,
      activeConnections: this.prismaInstances.length,
      currentIndex: this.currentIndex,
      connectionTimeout: this.connectionTimeout
    }
  }

  /**
   * Gracefully shutdown all connections
   */
  public async shutdown(): Promise<void> {
    console.log('Shutting down connection pool...')
    
    const disconnectPromises = this.prismaInstances.map(prisma => 
      prisma.$disconnect().catch(error => 
        console.error('Error disconnecting from database:', error)
      )
    )

    await Promise.all(disconnectPromises)
    this.prismaInstances = []
    console.log('Connection pool shutdown completed')
  }
}

// Export singleton instance
export const connectionPool = ConnectionPoolManager.getInstance()

/**
 * Specialized connection pool for vector search operations
 */
export class VectorSearchConnectionPool {
  private static vectorPool: VectorSearchConnectionPool
  private connectionPool: ConnectionPoolManager

  private constructor() {
    this.connectionPool = ConnectionPoolManager.getInstance()
  }

  public static getInstance(): VectorSearchConnectionPool {
    if (!VectorSearchConnectionPool.vectorPool) {
      VectorSearchConnectionPool.vectorPool = new VectorSearchConnectionPool()
    }
    return VectorSearchConnectionPool.vectorPool
  }

  /**
   * Execute vector search with optimal connection settings
   */
  public async executeVectorSearch<T>(
    searchOperation: (prisma: PrismaClient) => Promise<T>
  ): Promise<T> {
    return this.connectionPool.executeWithPool(async (prisma) => {
      // Set vector search specific optimizations
      try {
        await prisma.$executeRaw`SET hnsw.ef_search = 200` // Higher quality for this search
        await prisma.$executeRaw`SET enable_seqscan = off` // Force index usage
      } catch (error) {
        // Ignore if settings can't be applied
      }

      return await searchOperation(prisma)
    })
  }

  /**
   * Execute multiple vector searches in parallel
   */
  public async executeParallelVectorSearches<T>(
    searches: ((prisma: PrismaClient) => Promise<T>)[]
  ): Promise<T[]> {
    const vectorSearches = searches.map(search => 
      this.executeVectorSearch(search)
    )

    return Promise.all(vectorSearches)
  }

  /**
   * Execute vector search with custom timeout
   */
  public async executeVectorSearchWithTimeout<T>(
    searchOperation: (prisma: PrismaClient) => Promise<T>,
    timeoutMs: number = 30000
  ): Promise<T> {
    return Promise.race([
      this.executeVectorSearch(searchOperation),
      new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error(`Vector search timeout after ${timeoutMs}ms`)), timeoutMs)
      )
    ])
  }
}

// Export vector search pool instance
export const vectorSearchPool = VectorSearchConnectionPool.getInstance()

/**
 * Performance monitoring for connection pool
 */
export class ConnectionPoolMonitor {
  private static monitor: ConnectionPoolMonitor
  private metrics = {
    totalQueries: 0,
    successfulQueries: 0,
    failedQueries: 0,
    averageQueryTime: 0,
    queryTimes: [] as number[],
    connectionErrors: 0,
    lastReset: Date.now()
  }

  private constructor() {}

  public static getInstance(): ConnectionPoolMonitor {
    if (!ConnectionPoolMonitor.monitor) {
      ConnectionPoolMonitor.monitor = new ConnectionPoolMonitor()
    }
    return ConnectionPoolMonitor.monitor
  }

  public recordQuery(startTime: number, success: boolean): void {
    const queryTime = Date.now() - startTime
    
    this.metrics.totalQueries++
    if (success) {
      this.metrics.successfulQueries++
    } else {
      this.metrics.failedQueries++
    }

    // Track query times for average (keep last 1000)
    this.metrics.queryTimes.push(queryTime)
    if (this.metrics.queryTimes.length > 1000) {
      this.metrics.queryTimes.shift()
    }

    this.metrics.averageQueryTime = this.metrics.queryTimes.reduce((a, b) => a + b, 0) / this.metrics.queryTimes.length
  }

  public recordConnectionError(): void {
    this.metrics.connectionErrors++
  }

  public getMetrics() {
    const uptime = Date.now() - this.metrics.lastReset
    return {
      ...this.metrics,
      uptime,
      successRate: this.metrics.totalQueries > 0 ? 
        (this.metrics.successfulQueries / this.metrics.totalQueries) * 100 : 0,
      queriesPerSecond: this.metrics.totalQueries > 0 ? 
        (this.metrics.totalQueries / (uptime / 1000)) : 0
    }
  }

  public resetMetrics(): void {
    this.metrics = {
      totalQueries: 0,
      successfulQueries: 0,
      failedQueries: 0,
      averageQueryTime: 0,
      queryTimes: [],
      connectionErrors: 0,
      lastReset: Date.now()
    }
  }
}

export const connectionPoolMonitor = ConnectionPoolMonitor.getInstance()

/**
 * Monitored connection pool wrapper that tracks performance
 */
export async function executeMonitoredQuery<T>(
  operation: (prisma: PrismaClient) => Promise<T>
): Promise<T> {
  const startTime = Date.now()
  let success = false

  try {
    const result = await connectionPool.executeWithPool(operation)
    success = true
    return result
  } catch (error) {
    if (error.message.includes('connection')) {
      connectionPoolMonitor.recordConnectionError()
    }
    throw error
  } finally {
    connectionPoolMonitor.recordQuery(startTime, success)
  }
}