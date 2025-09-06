import { config } from '@/lib/config'

// Metrics types
export interface Metric {
  name: string
  value: number
  timestamp: string
  tags?: Record<string, string>
  type: 'counter' | 'gauge' | 'histogram' | 'timer'
}

export interface PerformanceMetrics {
  // System metrics
  memoryUsage: NodeJS.MemoryUsage
  uptime: number
  
  // Application metrics
  activeConnections: number
  requestsPerMinute: number
  averageResponseTime: number
  errorRate: number
  
  // Business metrics
  activeUsers: number
  documentsProcessed: number
  examsGenerated: number
  examsTaken: number
}

class MetricsCollector {
  private metrics: Map<string, Metric[]> = new Map()
  private counters: Map<string, number> = new Map()
  private gauges: Map<string, number> = new Map()
  private timers: Map<string, number[]> = new Map()

  // Counter methods
  increment(name: string, value: number = 1, tags?: Record<string, string>) {
    const current = this.counters.get(name) || 0
    this.counters.set(name, current + value)
    
    this.recordMetric({
      name,
      value: current + value,
      timestamp: new Date().toISOString(),
      tags,
      type: 'counter'
    })
  }

  // Gauge methods (point-in-time values)
  gauge(name: string, value: number, tags?: Record<string, string>) {
    this.gauges.set(name, value)
    
    this.recordMetric({
      name,
      value,
      timestamp: new Date().toISOString(),
      tags,
      type: 'gauge'
    })
  }

  // Timer methods
  timer(name: string, duration: number, tags?: Record<string, string>) {
    const timings = this.timers.get(name) || []
    timings.push(duration)
    this.timers.set(name, timings.slice(-100)) // Keep last 100 measurements
    
    this.recordMetric({
      name,
      value: duration,
      timestamp: new Date().toISOString(),
      tags,
      type: 'timer'
    })
  }

  // Histogram for response times, file sizes, etc.
  histogram(name: string, value: number, tags?: Record<string, string>) {
    this.recordMetric({
      name,
      value,
      timestamp: new Date().toISOString(),
      tags,
      type: 'histogram'
    })
  }

  private recordMetric(metric: Metric) {
    const history = this.metrics.get(metric.name) || []
    history.push(metric)
    
    // Keep only last 1000 metrics per name to prevent memory leaks
    this.metrics.set(metric.name, history.slice(-1000))
  }

  // Get current metrics summary
  getSummary(): Record<string, any> {
    const summary: Record<string, any> = {}

    // Counters
    this.counters.forEach((value, name) => {
      summary[`${name}_total`] = value
    })

    // Gauges
    this.gauges.forEach((value, name) => {
      summary[`${name}_current`] = value
    })

    // Timers - calculate averages
    this.timers.forEach((timings, name) => {
      if (timings.length > 0) {
        const avg = timings.reduce((a, b) => a + b, 0) / timings.length
        const min = Math.min(...timings)
        const max = Math.max(...timings)
        
        summary[`${name}_avg`] = Math.round(avg * 100) / 100
        summary[`${name}_min`] = min
        summary[`${name}_max`] = max
        summary[`${name}_count`] = timings.length
      }
    })

    return summary
  }

  // Get detailed metrics for specific name
  getMetricHistory(name: string, limit: number = 100): Metric[] {
    const history = this.metrics.get(name) || []
    return history.slice(-limit)
  }

  // Export all metrics (for external monitoring systems)
  exportAll(): Record<string, Metric[]> {
    const exported: Record<string, Metric[]> = {}
    this.metrics.forEach((metrics, name) => {
      exported[name] = metrics
    })
    return exported
  }

  // Collect system performance metrics
  collectSystemMetrics(): PerformanceMetrics {
    const memoryUsage = process.memoryUsage()
    const uptime = process.uptime()
    
    // Record system metrics
    this.gauge('system.memory.heap_used', memoryUsage.heapUsed)
    this.gauge('system.memory.heap_total', memoryUsage.heapTotal)
    this.gauge('system.memory.external', memoryUsage.external)
    this.gauge('system.memory.rss', memoryUsage.rss)
    this.gauge('system.uptime', uptime)

    return {
      memoryUsage,
      uptime,
      activeConnections: this.gauges.get('http.connections.active') || 0,
      requestsPerMinute: this.calculateRequestsPerMinute(),
      averageResponseTime: this.calculateAverageResponseTime(),
      errorRate: this.calculateErrorRate(),
      activeUsers: this.gauges.get('business.users.active') || 0,
      documentsProcessed: this.counters.get('business.documents.processed') || 0,
      examsGenerated: this.counters.get('business.exams.generated') || 0,
      examsTaken: this.counters.get('business.exams.taken') || 0
    }
  }

  private calculateRequestsPerMinute(): number {
    const requests = this.getMetricHistory('http.requests', 1000)
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000)
    const recentRequests = requests.filter(
      metric => new Date(metric.timestamp) > oneMinuteAgo
    )
    return recentRequests.length
  }

  private calculateAverageResponseTime(): number {
    const timings = this.timers.get('http.response_time') || []
    if (timings.length === 0) return 0
    return timings.reduce((a, b) => a + b, 0) / timings.length
  }

  private calculateErrorRate(): number {
    const totalRequests = this.counters.get('http.requests.total') || 0
    const errorRequests = this.counters.get('http.requests.errors') || 0
    return totalRequests > 0 ? (errorRequests / totalRequests) * 100 : 0
  }

  // Business event tracking
  trackBusinessEvent(event: string, value: number = 1, tags?: Record<string, string>) {
    this.increment(`business.${event}`, value, tags)
  }

  // HTTP request tracking
  trackHttpRequest(method: string, path: string, statusCode: number, duration: number) {
    this.increment('http.requests.total')
    this.timer('http.response_time', duration)
    this.histogram(`http.requests.${method.toLowerCase()}`, duration, {
      method,
      path,
      status_code: statusCode.toString()
    })

    if (statusCode >= 400) {
      this.increment('http.requests.errors')
    }

    if (statusCode >= 500) {
      this.increment('http.requests.server_errors')
    }
  }

  // Database operation tracking
  trackDatabaseOperation(operation: string, table: string, duration: number, success: boolean) {
    this.timer(`db.${operation}.duration`, duration, { table })
    this.increment(`db.${operation}.total`, 1, { table })
    
    if (!success) {
      this.increment(`db.${operation}.errors`, 1, { table })
    }
  }

  // Start periodic system metrics collection
  startPeriodicCollection(intervalMs: number = 60000) {
    setInterval(() => {
      try {
        this.collectSystemMetrics()
      } catch (error) {
        console.error('Failed to collect system metrics:', error)
      }
    }, intervalMs)
  }
}

export const metrics = new MetricsCollector()

// Start collecting metrics in production
if (config.app.environment === 'production') {
  metrics.startPeriodicCollection()
}