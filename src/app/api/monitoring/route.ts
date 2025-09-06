import { NextRequest, NextResponse } from 'next/server'
import { performanceTracker } from '@/lib/monitoring/performance-tracker'
import { getClaudeAPIMetrics } from '@/lib/services/claude-api-optimizer'
import { getVectorSearchCacheStats } from '@/lib/services/vector-search-optimized'
import { connectionPoolMonitor } from '@/lib/services/connection-pool'
import { redisCache } from '@/lib/cache/redis-cache'

/**
 * Performance monitoring API endpoint
 * Handles web vitals, custom events, and system metrics
 */

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, data, eventName, value, metadata, timestamp, sessionId, url } = body

    switch (type) {
      case 'web_vital':
        // Track individual web vital
        performanceTracker.trackWebVital({
          name: data.name,
          value: data.value,
          rating: data.rating,
          timestamp: data.timestamp,
          url: data.url,
          metadata: data.metadata
        })
        break

      case 'web_vital_batch':
        // Track batch of web vitals
        if (Array.isArray(data)) {
          data.forEach((vital: any) => {
            performanceTracker.trackWebVital(vital)
          })
        }
        break

      case 'custom_event':
        // Track custom application event
        performanceTracker.trackEvent(
          eventName,
          value,
          sessionId,
          undefined, // userId - would need to extract from session
          {
            ...metadata,
            url,
            timestamp
          }
        )
        break

      default:
        return NextResponse.json(
          { error: 'Unknown monitoring type' },
          { status: 400 }
        )
    }

    return NextResponse.json({ success: true })

  } catch (error) {
    console.error('Monitoring API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') || 'summary'
    const timeRange = parseInt(searchParams.get('timeRange') || '3600000') // 1 hour default

    switch (type) {
      case 'summary':
        // Get comprehensive performance summary
        const perfStats = performanceTracker.getPerformanceStats(timeRange)
        const claudeMetrics = getClaudeAPIMetrics()
        const cacheStats = getVectorSearchCacheStats()
        const dbStats = connectionPoolMonitor.getMetrics()
        const redisStats = await redisCache.getStats()

        return NextResponse.json({
          performance: perfStats,
          claude: claudeMetrics,
          vectorCache: cacheStats,
          database: dbStats,
          redis: redisStats,
          timestamp: Date.now(),
          timeRangeMs: timeRange
        })

      case 'web-vitals':
        // Get only web vitals data
        const webVitalsStats = performanceTracker.getPerformanceStats(timeRange)
        return NextResponse.json({
          webVitals: webVitalsStats.webVitals,
          systemHealth: webVitalsStats.systemHealth,
          timestamp: Date.now()
        })

      case 'system-health':
        // Get system health check
        const healthStats = performanceTracker.getPerformanceStats(timeRange)
        const claudeHealthMetrics = getClaudeAPIMetrics()
        const cacheHealthStats = getVectorSearchCacheStats()
        const dbHealthStats = connectionPoolMonitor.getMetrics()
        
        const claudeHealthy = claudeHealthMetrics.errorRate < 5 // Less than 5% error rate
        const cacheHealthy = cacheHealthStats.hitRate > 70 // More than 70% hit rate
        const dbHealthy = dbHealthStats.successRate > 95 // More than 95% success rate
        
        const overallHealth = healthStats.systemHealth
        const isHealthy = overallHealth > 0.8 && claudeHealthy && cacheHealthy && dbHealthy

        return NextResponse.json({
          healthy: isHealthy,
          systemHealth: overallHealth,
          components: {
            performance: overallHealth > 0.8,
            claude: claudeHealthy,
            cache: cacheHealthy,
            database: dbHealthy,
            redis: (await redisCache.getStats())?.connected || false
          },
          metrics: {
            performanceScore: Math.round(overallHealth * 100),
            claudeErrorRate: claudeHealthMetrics.errorRate || 0,
            cacheHitRate: cacheHealthStats.hitRate || 0,
            dbSuccessRate: dbHealthStats.successRate || 0
          },
          timestamp: Date.now()
        }, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        })

      case 'export':
        // Export performance data
        const format = searchParams.get('format') || 'json'
        const exportData = performanceTracker.exportPerformanceData(format as 'json' | 'csv')
        
        const contentType = format === 'csv' ? 'text/csv' : 'application/json'
        const filename = `performance-data-${Date.now()}.${format}`
        
        return new NextResponse(exportData, {
          headers: {
            'Content-Type': contentType,
            'Content-Disposition': `attachment; filename="${filename}"`
          }
        })

      case 'daily-report':
        // Get daily performance report
        const dailyReport = performanceTracker.generateDailyReport()
        return NextResponse.json({
          report: dailyReport,
          timestamp: Date.now()
        })

      default:
        return NextResponse.json(
          { error: 'Unknown monitoring query type' },
          { status: 400 }
        )
    }

  } catch (error) {
    console.error('Monitoring GET API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}