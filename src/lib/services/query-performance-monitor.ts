import { PrismaClient } from '@prisma/client'
import { writeFileSync, appendFileSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'

interface QueryMetrics {
  query: string
  duration: number
  timestamp: Date
  parameters?: any
  rowsAffected?: number
  error?: string
  stackTrace?: string
}

interface PerformanceThresholds {
  slowQueryThreshold: number // ms
  verySlowQueryThreshold: number // ms
  criticalQueryThreshold: number // ms
}

/**
 * Database query performance monitoring with slow query logging
 */
export class QueryPerformanceMonitor {
  private static instance: QueryPerformanceMonitor
  private metrics: QueryMetrics[] = []
  private readonly maxMetricsHistory = 10000
  private readonly thresholds: PerformanceThresholds
  private readonly logDir: string
  private slowQueryCount = 0
  private totalQueries = 0

  private constructor() {
    this.thresholds = {
      slowQueryThreshold: parseInt(process.env.SLOW_QUERY_THRESHOLD || '1000'), // 1s
      verySlowQueryThreshold: parseInt(process.env.VERY_SLOW_QUERY_THRESHOLD || '5000'), // 5s
      criticalQueryThreshold: parseInt(process.env.CRITICAL_QUERY_THRESHOLD || '10000') // 10s
    }

    this.logDir = join(process.cwd(), 'logs', 'performance')
    this.ensureLogDirectory()
  }

  public static getInstance(): QueryPerformanceMonitor {
    if (!QueryPerformanceMonitor.instance) {
      QueryPerformanceMonitor.instance = new QueryPerformanceMonitor()
    }
    return QueryPerformanceMonitor.instance
  }

  private ensureLogDirectory(): void {
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true })
    }
  }

  /**
   * Create a monitored Prisma client with automatic query tracking
   */
  public createMonitoredClient(): PrismaClient {
    const client = new PrismaClient({
      log: [
        { level: 'query', emit: 'event' },
        { level: 'error', emit: 'event' },
        { level: 'warn', emit: 'event' }
      ]
    })

    // Track queries
    client.$on('query', (event: any) => {
      this.recordQuery({
        query: event.query,
        duration: event.duration,
        timestamp: new Date(event.timestamp),
        parameters: event.params
      })
    })

    // Track errors
    client.$on('error', (event: any) => {
      console.error('Database error:', event)
      this.logError(event)
    })

    return client
  }

  /**
   * Monitor a specific query execution
   */
  public async monitorQuery<T>(
    queryName: string,
    queryExecution: () => Promise<T>,
    parameters?: any
  ): Promise<T> {
    const startTime = Date.now()
    let result: T
    let error: string | undefined

    try {
      result = await queryExecution()
      return result
    } catch (err) {
      error = err instanceof Error ? err.message : String(err)
      throw err
    } finally {
      const duration = Date.now() - startTime
      
      this.recordQuery({
        query: queryName,
        duration,
        timestamp: new Date(),
        parameters,
        error,
        stackTrace: error ? new Error().stack : undefined
      })
    }
  }

  /**
   * Record query metrics and handle slow query logging
   */
  private recordQuery(metrics: QueryMetrics): void {
    this.totalQueries++
    
    // Add to metrics history
    this.metrics.push(metrics)
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics.shift()
    }

    // Check if query is slow
    if (metrics.duration >= this.thresholds.slowQueryThreshold) {
      this.slowQueryCount++
      this.logSlowQuery(metrics)
    }

    // Alert for critical queries
    if (metrics.duration >= this.thresholds.criticalQueryThreshold) {
      this.alertCriticalQuery(metrics)
    }
  }

  /**
   * Log slow queries to file
   */
  private logSlowQuery(metrics: QueryMetrics): void {
    const logFile = join(this.logDir, `slow-queries-${new Date().toISOString().split('T')[0]}.log`)
    
    const logEntry = {
      timestamp: metrics.timestamp.toISOString(),
      duration: `${metrics.duration}ms`,
      query: this.sanitizeQuery(metrics.query),
      parameters: metrics.parameters,
      error: metrics.error,
      severity: this.getQuerySeverity(metrics.duration)
    }

    try {
      appendFileSync(logFile, JSON.stringify(logEntry) + '\n')
    } catch (error) {
      console.error('Failed to write to slow query log:', error)
    }
  }

  /**
   * Handle critical query alerts
   */
  private alertCriticalQuery(metrics: QueryMetrics): void {
    const alert = {
      level: 'CRITICAL',
      message: `Critical slow query detected: ${metrics.duration}ms`,
      query: this.sanitizeQuery(metrics.query),
      duration: metrics.duration,
      timestamp: metrics.timestamp.toISOString()
    }

    // Log to console immediately
    console.error('🚨 CRITICAL SLOW QUERY ALERT:', alert)

    // Log to critical alerts file
    const alertFile = join(this.logDir, 'critical-alerts.log')
    try {
      appendFileSync(alertFile, JSON.stringify(alert) + '\n')
    } catch (error) {
      console.error('Failed to write critical alert:', error)
    }
  }

  /**
   * Log database errors
   */
  private logError(event: any): void {
    const errorFile = join(this.logDir, `database-errors-${new Date().toISOString().split('T')[0]}.log`)
    
    const errorEntry = {
      timestamp: new Date().toISOString(),
      level: event.level || 'error',
      message: event.message,
      target: event.target
    }

    try {
      appendFileSync(errorFile, JSON.stringify(errorEntry) + '\n')
    } catch (error) {
      console.error('Failed to write to error log:', error)
    }
  }

  /**
   * Get current performance statistics
   */
  public getPerformanceStats() {
    const now = Date.now()
    const recentMetrics = this.metrics.filter(m => 
      now - m.timestamp.getTime() < 60000 // Last minute
    )

    const recentDurations = recentMetrics.map(m => m.duration)
    const avgDuration = recentDurations.length > 0 ? 
      recentDurations.reduce((a, b) => a + b, 0) / recentDurations.length : 0

    const slowQueries = recentMetrics.filter(m => m.duration >= this.thresholds.slowQueryThreshold)
    const verySlowQueries = recentMetrics.filter(m => m.duration >= this.thresholds.verySlowQueryThreshold)
    const criticalQueries = recentMetrics.filter(m => m.duration >= this.thresholds.criticalQueryThreshold)

    return {
      totalQueries: this.totalQueries,
      slowQueryCount: this.slowQueryCount,
      slowQueryRate: (this.slowQueryCount / Math.max(this.totalQueries, 1)) * 100,
      
      // Recent metrics (last minute)
      recentQueries: recentMetrics.length,
      recentAvgDuration: Math.round(avgDuration),
      recentSlowQueries: slowQueries.length,
      recentVerySlowQueries: verySlowQueries.length,
      recentCriticalQueries: criticalQueries.length,
      
      // Thresholds
      thresholds: this.thresholds,
      
      // Top slow queries
      topSlowQueries: this.getTopSlowQueries(10)
    }
  }

  /**
   * Get top slow queries for analysis
   */
  public getTopSlowQueries(limit = 10): Array<{
    query: string
    maxDuration: number
    avgDuration: number
    count: number
    lastOccurrence: Date
  }> {
    const queryGroups = new Map<string, {
      durations: number[]
      lastOccurrence: Date
    }>()

    // Group queries by sanitized query text
    for (const metric of this.metrics) {
      const sanitizedQuery = this.sanitizeQuery(metric.query)
      
      if (!queryGroups.has(sanitizedQuery)) {
        queryGroups.set(sanitizedQuery, {
          durations: [],
          lastOccurrence: metric.timestamp
        })
      }

      const group = queryGroups.get(sanitizedQuery)!
      group.durations.push(metric.duration)
      
      if (metric.timestamp > group.lastOccurrence) {
        group.lastOccurrence = metric.timestamp
      }
    }

    // Convert to result format and sort by max duration
    const results = Array.from(queryGroups.entries())
      .map(([query, data]) => ({
        query,
        maxDuration: Math.max(...data.durations),
        avgDuration: Math.round(data.durations.reduce((a, b) => a + b, 0) / data.durations.length),
        count: data.durations.length,
        lastOccurrence: data.lastOccurrence
      }))
      .sort((a, b) => b.maxDuration - a.maxDuration)
      .slice(0, limit)

    return results
  }

  /**
   * Generate a daily performance report
   */
  public generateDailyReport(): string {
    const stats = this.getPerformanceStats()
    const date = new Date().toISOString().split('T')[0]

    const report = `
📊 Daily Database Performance Report - ${date}

📈 Overall Statistics:
- Total Queries: ${stats.totalQueries.toLocaleString()}
- Slow Query Rate: ${stats.slowQueryRate.toFixed(2)}%
- Average Query Duration: ${stats.recentAvgDuration}ms

⚠️ Slow Query Breakdown:
- Slow Queries (>${this.thresholds.slowQueryThreshold}ms): ${stats.recentSlowQueries}
- Very Slow Queries (>${this.thresholds.verySlowQueryThreshold}ms): ${stats.recentVerySlowQueries}
- Critical Queries (>${this.thresholds.criticalQueryThreshold}ms): ${stats.recentCriticalQueries}

🔍 Top Slow Queries:
${stats.topSlowQueries.map((q, i) => 
  `${i + 1}. Max: ${q.maxDuration}ms, Avg: ${q.avgDuration}ms, Count: ${q.count}\n   Query: ${q.query.substring(0, 100)}...`
).join('\n')}

💡 Recommendations:
${this.generateRecommendations(stats)}
    `.trim()

    // Save report to file
    const reportFile = join(this.logDir, `daily-report-${date}.txt`)
    try {
      writeFileSync(reportFile, report)
    } catch (error) {
      console.error('Failed to write daily report:', error)
    }

    return report
  }

  /**
   * Clear old metrics and logs
   */
  public cleanup(daysToKeep = 30): void {
    // Clear old metrics
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - daysToKeep)
    
    this.metrics = this.metrics.filter(m => m.timestamp > cutoff)
    
    console.log(`Performance monitor cleanup completed. Kept metrics from ${cutoff.toISOString()}`)
  }

  private sanitizeQuery(query: string): string {
    // Remove dynamic parameters and normalize whitespace
    return query
      .replace(/\$\d+/g, '$?') // Replace $1, $2, etc. with $?
      .replace(/=\s*'[^']*'/g, "= '?'") // Replace string values
      .replace(/=\s*\d+/g, '= ?') // Replace numeric values
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim()
      .substring(0, 200) // Limit length
  }

  private getQuerySeverity(duration: number): string {
    if (duration >= this.thresholds.criticalQueryThreshold) return 'CRITICAL'
    if (duration >= this.thresholds.verySlowQueryThreshold) return 'HIGH'
    if (duration >= this.thresholds.slowQueryThreshold) return 'MEDIUM'
    return 'LOW'
  }

  private generateRecommendations(stats: any): string {
    const recommendations = []

    if (stats.slowQueryRate > 5) {
      recommendations.push('• Consider adding database indexes for frequently slow queries')
    }

    if (stats.recentCriticalQueries > 0) {
      recommendations.push('• Immediate attention needed for critical slow queries')
    }

    if (stats.recentAvgDuration > 500) {
      recommendations.push('• Overall query performance is below target, review query optimization')
    }

    if (stats.topSlowQueries.some((q: any) => q.query.includes('vector'))) {
      recommendations.push('• Vector queries detected in slow queries, consider HNSW index tuning')
    }

    return recommendations.length > 0 ? recommendations.join('\n') : '• No specific recommendations at this time'
  }
}

// Export singleton instance
export const queryPerformanceMonitor = QueryPerformanceMonitor.getInstance()

// Export convenience functions
export const monitoredPrisma = queryPerformanceMonitor.createMonitoredClient()

export async function executeMonitoredVectorSearch<T>(
  queryName: string,
  searchOperation: () => Promise<T>
): Promise<T> {
  return queryPerformanceMonitor.monitorQuery(
    `vector_search_${queryName}`,
    searchOperation
  )
}