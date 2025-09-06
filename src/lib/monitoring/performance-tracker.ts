import { writeFileSync, appendFileSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'

/**
 * Comprehensive performance tracking and monitoring system
 * Tracks Core Web Vitals, custom metrics, and application performance
 */

interface PerformanceMetric {
  name: string
  value: number
  timestamp: number
  metadata?: Record<string, any>
  tags?: string[]
}

interface WebVitalMetric {
  name: 'CLS' | 'FID' | 'FCP' | 'LCP' | 'TTFB' | 'INP'
  value: number
  rating: 'good' | 'needs-improvement' | 'poor'
  timestamp: number
  url?: string
  metadata?: Record<string, any>
}

interface CustomEventMetric {
  event: string
  duration?: number
  timestamp: number
  userId?: string
  sessionId?: string
  metadata?: Record<string, any>
}

interface PerformanceBudget {
  metric: string
  threshold: number
  operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq'
  alertOnViolation: boolean
}

/**
 * Main performance tracker class
 */
export class PerformanceTracker {
  private static instance: PerformanceTracker
  private metrics: PerformanceMetric[] = []
  private webVitals: WebVitalMetric[] = []
  private customEvents: CustomEventMetric[] = []
  private readonly maxMetricsHistory = 10000
  private readonly logDir: string
  private performanceBudgets: PerformanceBudget[] = []
  private alertCallbacks: Array<(violation: any) => void> = []

  // Performance targets (sub-30 second for exam generation)
  private readonly PERFORMANCE_TARGETS = {
    examGeneration: 30000, // 30 seconds
    vectorSearch: 5000, // 5 seconds
    contentLoading: 2000, // 2 seconds
    apiResponse: 1000, // 1 second
    pageLoad: 3000, // 3 seconds
    dbQuery: 1000 // 1 second
  }

  private constructor() {
    this.logDir = join(process.cwd(), 'logs', 'performance')
    this.ensureLogDirectory()
    this.setupDefaultBudgets()
    this.startPeriodicReporting()
  }

  public static getInstance(): PerformanceTracker {
    if (!PerformanceTracker.instance) {
      PerformanceTracker.instance = new PerformanceTracker()
    }
    return PerformanceTracker.instance
  }

  private ensureLogDirectory(): void {
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true })
    }
  }

  private setupDefaultBudgets(): void {
    this.performanceBudgets = [
      {
        metric: 'exam_generation_duration',
        threshold: this.PERFORMANCE_TARGETS.examGeneration,
        operator: 'lt',
        alertOnViolation: true
      },
      {
        metric: 'vector_search_duration',
        threshold: this.PERFORMANCE_TARGETS.vectorSearch,
        operator: 'lt',
        alertOnViolation: true
      },
      {
        metric: 'api_response_time',
        threshold: this.PERFORMANCE_TARGETS.apiResponse,
        operator: 'lt',
        alertOnViolation: false
      },
      {
        metric: 'LCP',
        threshold: 2500, // Good LCP threshold
        operator: 'lt',
        alertOnViolation: false
      },
      {
        metric: 'CLS',
        threshold: 0.1, // Good CLS threshold
        operator: 'lt',
        alertOnViolation: false
      }
    ]
  }

  /**
   * Track a custom performance metric
   */
  public trackMetric(
    name: string, 
    value: number, 
    metadata?: Record<string, any>, 
    tags?: string[]
  ): void {
    const metric: PerformanceMetric = {
      name,
      value,
      timestamp: Date.now(),
      metadata,
      tags
    }

    this.metrics.push(metric)
    
    // Trim history if needed
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics = this.metrics.slice(-this.maxMetricsHistory)
    }

    // Check performance budgets
    this.checkPerformanceBudget(metric)

    // Log to file for persistence
    this.logMetricToFile(metric)
  }

  /**
   * Track Web Vitals metrics
   */
  public trackWebVital(vital: WebVitalMetric): void {
    this.webVitals.push(vital)
    
    if (this.webVitals.length > this.maxMetricsHistory) {
      this.webVitals = this.webVitals.slice(-this.maxMetricsHistory)
    }

    // Check if web vital violates performance budget
    const budgetViolation = this.performanceBudgets.find(budget => 
      budget.metric === vital.name && this.violatesBudget(vital.value, budget)
    )

    if (budgetViolation?.alertOnViolation) {
      this.alertBudgetViolation({
        type: 'web_vital',
        metric: vital.name,
        value: vital.value,
        threshold: budgetViolation.threshold,
        rating: vital.rating,
        timestamp: vital.timestamp
      })
    }

    this.logWebVitalToFile(vital)
  }

  /**
   * Track custom application events
   */
  public trackEvent(
    event: string,
    duration?: number,
    userId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): void {
    const customEvent: CustomEventMetric = {
      event,
      duration,
      timestamp: Date.now(),
      userId,
      sessionId,
      metadata
    }

    this.customEvents.push(customEvent)
    
    if (this.customEvents.length > this.maxMetricsHistory) {
      this.customEvents = this.customEvents.slice(-this.maxMetricsHistory)
    }

    this.logEventToFile(customEvent)
  }

  /**
   * Time a function execution and track performance
   */
  public async timeFunction<T>(
    name: string,
    fn: () => Promise<T> | T,
    metadata?: Record<string, any>
  ): Promise<T> {
    const startTime = performance.now()
    
    try {
      const result = await fn()
      const duration = performance.now() - startTime
      
      this.trackMetric(name, duration, {
        ...metadata,
        success: true
      }, ['timed_function'])
      
      return result
    } catch (error) {
      const duration = performance.now() - startTime
      
      this.trackMetric(name, duration, {
        ...metadata,
        success: false,
        error: error.message
      }, ['timed_function', 'error'])
      
      throw error
    }
  }

  /**
   * Start a timer for manual timing
   */
  public startTimer(name: string, metadata?: Record<string, any>): () => void {
    const startTime = performance.now()
    
    return () => {
      const duration = performance.now() - startTime
      this.trackMetric(name, duration, metadata, ['manual_timer'])
    }
  }

  /**
   * Get performance statistics
   */
  public getPerformanceStats(timeRangeMs: number = 60000): any {
    const now = Date.now()
    const cutoff = now - timeRangeMs

    // Filter recent metrics
    const recentMetrics = this.metrics.filter(m => m.timestamp >= cutoff)
    const recentWebVitals = this.webVitals.filter(w => w.timestamp >= cutoff)
    const recentEvents = this.customEvents.filter(e => e.timestamp >= cutoff)

    // Calculate metric groups
    const metricGroups = this.groupMetricsByName(recentMetrics)
    const webVitalGroups = this.groupWebVitalsByName(recentWebVitals)

    // Calculate aggregations
    const stats = {
      timeRange: timeRangeMs,
      totalMetrics: recentMetrics.length,
      totalWebVitals: recentWebVitals.length,
      totalEvents: recentEvents.length,
      
      metrics: Object.entries(metricGroups).map(([name, metrics]) => ({
        name,
        count: metrics.length,
        avg: this.calculateAverage(metrics.map(m => m.value)),
        min: Math.min(...metrics.map(m => m.value)),
        max: Math.max(...metrics.map(m => m.value)),
        p50: this.calculatePercentile(metrics.map(m => m.value), 50),
        p95: this.calculatePercentile(metrics.map(m => m.value), 95),
        p99: this.calculatePercentile(metrics.map(m => m.value), 99)
      })),

      webVitals: Object.entries(webVitalGroups).map(([name, vitals]) => ({
        name,
        count: vitals.length,
        avg: this.calculateAverage(vitals.map(v => v.value)),
        goodCount: vitals.filter(v => v.rating === 'good').length,
        needsImprovementCount: vitals.filter(v => v.rating === 'needs-improvement').length,
        poorCount: vitals.filter(v => v.rating === 'poor').length
      })),

      events: this.groupEventsByName(recentEvents),

      performanceBudgetViolations: this.getRecentBudgetViolations(timeRangeMs),

      systemHealth: this.calculateSystemHealth(recentMetrics, recentWebVitals)
    }

    return stats
  }

  /**
   * Export performance data for analysis
   */
  public exportPerformanceData(format: 'json' | 'csv' = 'json'): string {
    const data = {
      metrics: this.metrics,
      webVitals: this.webVitals,
      customEvents: this.customEvents,
      performanceBudgets: this.performanceBudgets,
      exportTimestamp: Date.now()
    }

    if (format === 'json') {
      return JSON.stringify(data, null, 2)
    } else if (format === 'csv') {
      return this.convertToCSV(data)
    }

    return JSON.stringify(data, null, 2)
  }

  /**
   * Add performance budget
   */
  public addPerformanceBudget(budget: PerformanceBudget): void {
    this.performanceBudgets.push(budget)
  }

  /**
   * Add alert callback for budget violations
   */
  public onBudgetViolation(callback: (violation: any) => void): void {
    this.alertCallbacks.push(callback)
  }

  /**
   * Generate daily performance report
   */
  public generateDailyReport(): string {
    const stats = this.getPerformanceStats(24 * 60 * 60 * 1000) // 24 hours
    const date = new Date().toISOString().split('T')[0]

    const report = `
📊 Daily Performance Report - ${date}

🎯 Performance Targets vs Actual:
- Exam Generation: Target <${this.PERFORMANCE_TARGETS.examGeneration}ms
- Vector Search: Target <${this.PERFORMANCE_TARGETS.vectorSearch}ms
- API Response: Target <${this.PERFORMANCE_TARGETS.apiResponse}ms

📈 Key Metrics (24h):
${stats.metrics.map(m => `- ${m.name}: Avg ${Math.round(m.avg)}ms (P95: ${Math.round(m.p95)}ms)`).join('\n')}

🌐 Web Vitals:
${stats.webVitals.map(w => `- ${w.name}: ${w.goodCount}/${w.count} good (${Math.round((w.goodCount/w.count)*100)}%)`).join('\n')}

⚠️ Budget Violations: ${stats.performanceBudgetViolations.length}
🏥 System Health: ${(stats.systemHealth * 100).toFixed(1)}%

💡 Recommendations:
${this.generateRecommendations(stats)}
    `.trim()

    // Save report
    const reportFile = join(this.logDir, `daily-performance-report-${date}.txt`)
    try {
      writeFileSync(reportFile, report)
    } catch (error) {
      console.error('Failed to write daily report:', error)
    }

    return report
  }

  // Private helper methods
  private checkPerformanceBudget(metric: PerformanceMetric): void {
    const budget = this.performanceBudgets.find(b => 
      b.metric === metric.name || metric.tags?.includes(b.metric)
    )

    if (budget && this.violatesBudget(metric.value, budget) && budget.alertOnViolation) {
      this.alertBudgetViolation({
        type: 'metric',
        metric: metric.name,
        value: metric.value,
        threshold: budget.threshold,
        operator: budget.operator,
        timestamp: metric.timestamp,
        metadata: metric.metadata
      })
    }
  }

  private violatesBudget(value: number, budget: PerformanceBudget): boolean {
    switch (budget.operator) {
      case 'lt': return value >= budget.threshold
      case 'lte': return value > budget.threshold
      case 'gt': return value <= budget.threshold
      case 'gte': return value < budget.threshold
      case 'eq': return value !== budget.threshold
      default: return false
    }
  }

  private alertBudgetViolation(violation: any): void {
    console.warn('🚨 Performance Budget Violation:', violation)
    
    // Call all registered alert callbacks
    this.alertCallbacks.forEach(callback => {
      try {
        callback(violation)
      } catch (error) {
        console.error('Alert callback error:', error)
      }
    })

    // Log to alerts file
    const alertFile = join(this.logDir, 'performance-alerts.jsonl')
    try {
      appendFileSync(alertFile, JSON.stringify(violation) + '\n')
    } catch (error) {
      console.error('Failed to write alert:', error)
    }
  }

  private logMetricToFile(metric: PerformanceMetric): void {
    const logFile = join(this.logDir, 'performance-metrics.jsonl')
    try {
      appendFileSync(logFile, JSON.stringify(metric) + '\n')
    } catch (error) {
      console.error('Failed to log metric:', error)
    }
  }

  private logWebVitalToFile(vital: WebVitalMetric): void {
    const logFile = join(this.logDir, 'web-vitals.jsonl')
    try {
      appendFileSync(logFile, JSON.stringify(vital) + '\n')
    } catch (error) {
      console.error('Failed to log web vital:', error)
    }
  }

  private logEventToFile(event: CustomEventMetric): void {
    const logFile = join(this.logDir, 'custom-events.jsonl')
    try {
      appendFileSync(logFile, JSON.stringify(event) + '\n')
    } catch (error) {
      console.error('Failed to log event:', error)
    }
  }

  private groupMetricsByName(metrics: PerformanceMetric[]): Record<string, PerformanceMetric[]> {
    return metrics.reduce((groups, metric) => {
      const name = metric.name
      if (!groups[name]) groups[name] = []
      groups[name].push(metric)
      return groups
    }, {} as Record<string, PerformanceMetric[]>)
  }

  private groupWebVitalsByName(webVitals: WebVitalMetric[]): Record<string, WebVitalMetric[]> {
    return webVitals.reduce((groups, vital) => {
      const name = vital.name
      if (!groups[name]) groups[name] = []
      groups[name].push(vital)
      return groups
    }, {} as Record<string, WebVitalMetric[]>)
  }

  private groupEventsByName(events: CustomEventMetric[]): Record<string, number> {
    return events.reduce((groups, event) => {
      groups[event.event] = (groups[event.event] || 0) + 1
      return groups
    }, {} as Record<string, number>)
  }

  private calculateAverage(values: number[]): number {
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0
  }

  private calculatePercentile(values: number[], percentile: number): number {
    if (values.length === 0) return 0
    const sorted = values.sort((a, b) => a - b)
    const index = Math.ceil((percentile / 100) * sorted.length) - 1
    return sorted[Math.max(0, Math.min(index, sorted.length - 1))]
  }

  private calculateSystemHealth(
    metrics: PerformanceMetric[], 
    webVitals: WebVitalMetric[]
  ): number {
    let healthScore = 1.0

    // Penalize for budget violations
    const violations = metrics.filter(m => {
      const budget = this.performanceBudgets.find(b => b.metric === m.name)
      return budget && this.violatesBudget(m.value, budget)
    })
    
    healthScore -= (violations.length / Math.max(metrics.length, 1)) * 0.5

    // Penalize for poor web vitals
    const poorWebVitals = webVitals.filter(w => w.rating === 'poor')
    healthScore -= (poorWebVitals.length / Math.max(webVitals.length, 1)) * 0.3

    return Math.max(0, Math.min(1, healthScore))
  }

  private getRecentBudgetViolations(timeRangeMs: number): any[] {
    // This would need to read from the alerts file or keep violations in memory
    // For now, return empty array
    return []
  }

  private generateRecommendations(stats: any): string {
    const recommendations = []

    // Check exam generation performance
    const examGenMetric = stats.metrics.find((m: any) => m.name.includes('exam'))
    if (examGenMetric && examGenMetric.p95 > this.PERFORMANCE_TARGETS.examGeneration) {
      recommendations.push('• Exam generation exceeds 30s target - consider Claude API optimization')
    }

    // Check web vitals
    const lcpVital = stats.webVitals.find((w: any) => w.name === 'LCP')
    if (lcpVital && lcpVital.poorCount > lcpVital.goodCount) {
      recommendations.push('• Large Contentful Paint needs improvement - optimize image loading')
    }

    // Check system health
    if (stats.systemHealth < 0.8) {
      recommendations.push('• System health is below 80% - review performance budget violations')
    }

    return recommendations.length > 0 ? recommendations.join('\n') : '• No specific recommendations at this time'
  }

  private convertToCSV(data: any): string {
    // Simple CSV conversion for metrics
    const headers = ['timestamp', 'name', 'value', 'metadata']
    const rows = [headers.join(',')]
    
    data.metrics.forEach((metric: PerformanceMetric) => {
      const row = [
        metric.timestamp,
        `"${metric.name}"`,
        metric.value,
        `"${JSON.stringify(metric.metadata || {})}"`
      ]
      rows.push(row.join(','))
    })
    
    return rows.join('\n')
  }

  private startPeriodicReporting(): void {
    // Generate hourly mini-reports
    setInterval(() => {
      const stats = this.getPerformanceStats(60 * 60 * 1000) // 1 hour
      console.log(`⏱️ Performance Summary (1h): ${stats.totalMetrics} metrics, Health: ${(stats.systemHealth * 100).toFixed(1)}%`)
    }, 60 * 60 * 1000) // Every hour
  }
}

// Export singleton instance and convenience functions
export const performanceTracker = PerformanceTracker.getInstance()

export const trackMetric = (name: string, value: number, metadata?: Record<string, any>, tags?: string[]) => 
  performanceTracker.trackMetric(name, value, metadata, tags)

export const trackEvent = (event: string, duration?: number, userId?: string, sessionId?: string, metadata?: Record<string, any>) =>
  performanceTracker.trackEvent(event, duration, userId, sessionId, metadata)

export const timeFunction = <T>(name: string, fn: () => Promise<T> | T, metadata?: Record<string, any>) =>
  performanceTracker.timeFunction(name, fn, metadata)