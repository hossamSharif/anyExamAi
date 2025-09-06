'use client'

import { getCLS, getFID, getFCP, getLCP, getTTFB, getINP, Metric } from 'web-vitals'
import { performanceTracker } from './performance-tracker'

/**
 * Web Vitals tracking for Core Web Vitals monitoring
 * Integrates with Vercel Analytics and custom performance tracking
 */

interface WebVitalConfig {
  enableVercelAnalytics: boolean
  enableCustomTracking: boolean
  sampleRate: number
  debug: boolean
}

class WebVitalsTracker {
  private static instance: WebVitalsTracker
  private config: WebVitalConfig
  private isInitialized = false
  
  private constructor() {
    this.config = {
      enableVercelAnalytics: process.env.NODE_ENV === 'production',
      enableCustomTracking: true,
      sampleRate: parseFloat(process.env.NEXT_PUBLIC_VITALS_SAMPLE_RATE || '1.0'),
      debug: process.env.NODE_ENV === 'development'
    }
  }

  public static getInstance(): WebVitalsTracker {
    if (!WebVitalsTracker.instance) {
      WebVitalsTracker.instance = new WebVitalsTracker()
    }
    return WebVitalsTracker.instance
  }

  /**
   * Initialize Web Vitals tracking
   */
  public initialize(): void {
    if (this.isInitialized) return
    
    // Only run in browser environment
    if (typeof window === 'undefined') return

    // Sample rate check
    if (Math.random() > this.config.sampleRate) return

    try {
      // Track all Core Web Vitals
      getCLS(this.handleMetric.bind(this), { reportAllChanges: true })
      getFID(this.handleMetric.bind(this))
      getFCP(this.handleMetric.bind(this))
      getLCP(this.handleMetric.bind(this), { reportAllChanges: true })
      getTTFB(this.handleMetric.bind(this))
      
      // Track INP (Interaction to Next Paint) if available
      if (typeof getINP === 'function') {
        getINP(this.handleMetric.bind(this), { reportAllChanges: true })
      }

      this.isInitialized = true
      
      if (this.config.debug) {
        console.log('🎯 Web Vitals tracking initialized')
      }
      
    } catch (error) {
      console.error('Failed to initialize Web Vitals tracking:', error)
    }
  }

  /**
   * Handle Web Vital metric
   */
  private handleMetric(metric: Metric): void {
    try {
      const rating = this.getRating(metric.name, metric.value)
      const webVital = {
        name: metric.name as any,
        value: metric.value,
        rating,
        timestamp: Date.now(),
        url: window.location.pathname,
        metadata: {
          id: metric.id,
          delta: metric.delta,
          navigationType: this.getNavigationType(),
          connectionType: this.getConnectionType(),
          deviceType: this.getDeviceType(),
          entries: metric.entries?.length || 0
        }
      }

      // Track with custom performance tracker
      if (this.config.enableCustomTracking) {
        performanceTracker.trackWebVital(webVital)
      }

      // Send to Vercel Analytics if enabled
      if (this.config.enableVercelAnalytics && typeof window !== 'undefined') {
        this.sendToVercelAnalytics(webVital)
      }

      // Send to custom analytics endpoint
      this.sendToCustomAnalytics(webVital)

      if (this.config.debug) {
        console.log(`📊 ${metric.name}:`, {
          value: Math.round(metric.value),
          rating,
          url: window.location.pathname
        })
      }

    } catch (error) {
      console.error('Error handling web vital metric:', error)
    }
  }

  /**
   * Get performance rating based on thresholds
   */
  private getRating(name: string, value: number): 'good' | 'needs-improvement' | 'poor' {
    const thresholds = {
      CLS: { good: 0.1, poor: 0.25 },
      FID: { good: 100, poor: 300 },
      FCP: { good: 1800, poor: 3000 },
      LCP: { good: 2500, poor: 4000 },
      TTFB: { good: 800, poor: 1800 },
      INP: { good: 200, poor: 500 }
    }

    const threshold = thresholds[name as keyof typeof thresholds]
    if (!threshold) return 'good'

    if (value <= threshold.good) return 'good'
    if (value <= threshold.poor) return 'needs-improvement'
    return 'poor'
  }

  /**
   * Send metric to Vercel Analytics
   */
  private async sendToVercelAnalytics(webVital: any): Promise<void> {
    try {
      // Use Vercel Analytics API if available
      if (typeof window !== 'undefined' && (window as any).va) {
        (window as any).va('track', 'Web Vital', {
          name: webVital.name,
          value: webVital.value,
          rating: webVital.rating,
          url: webVital.url
        })
      }
    } catch (error) {
      console.error('Failed to send to Vercel Analytics:', error)
    }
  }

  /**
   * Send metric to custom analytics endpoint
   */
  private async sendToCustomAnalytics(webVital: any): Promise<void> {
    try {
      // Batch metrics to avoid too many requests
      if (!this.isMetricBatchingNeeded()) {
        this.addToBatch(webVital)
        return
      }

      const response = await fetch('/api/monitoring', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'web_vital',
          data: webVital,
          timestamp: Date.now(),
          userAgent: navigator.userAgent,
          sessionId: this.getSessionId()
        }),
      })

      if (!response.ok) {
        console.warn('Failed to send web vital to analytics')
      }
    } catch (error) {
      // Silently fail for analytics - don't impact user experience
      if (this.config.debug) {
        console.error('Custom analytics error:', error)
      }
    }
  }

  /**
   * Track custom performance events
   */
  public trackCustomEvent(
    eventName: string, 
    value?: number,
    metadata?: Record<string, any>
  ): void {
    try {
      performanceTracker.trackEvent(eventName, value, undefined, this.getSessionId(), {
        ...metadata,
        url: typeof window !== 'undefined' ? window.location.pathname : undefined,
        timestamp: Date.now()
      })

      // Also send to analytics endpoint
      this.sendCustomEventToAnalytics(eventName, value, metadata)

    } catch (error) {
      console.error('Error tracking custom event:', error)
    }
  }

  /**
   * Track exam generation performance
   */
  public trackExamGeneration(
    duration: number,
    questionCount: number,
    success: boolean,
    metadata?: Record<string, any>
  ): void {
    this.trackCustomEvent('exam_generation', duration, {
      questionCount,
      success,
      averageTimePerQuestion: duration / questionCount,
      withinTarget: duration < 30000, // 30 second target
      ...metadata
    })

    // Track against performance budget
    performanceTracker.trackMetric('exam_generation_duration', duration, {
      questionCount,
      success,
      ...metadata
    }, ['exam', 'generation', 'performance_critical'])
  }

  /**
   * Track content loading performance
   */
  public trackContentLoading(
    contentType: 'category' | 'topic' | 'content_preview' | 'search_results',
    duration: number,
    itemCount: number,
    cacheHit: boolean = false
  ): void {
    this.trackCustomEvent('content_loading', duration, {
      contentType,
      itemCount,
      cacheHit,
      averageTimePerItem: itemCount > 0 ? duration / itemCount : 0
    })
  }

  /**
   * Track user interactions
   */
  public trackUserInteraction(
    interaction: 'category_select' | 'topic_select' | 'exam_start' | 'question_answer',
    duration?: number
  ): void {
    this.trackCustomEvent('user_interaction', duration, {
      interaction,
      timestamp: Date.now()
    })
  }

  // Private helper methods
  private getNavigationType(): string {
    if (typeof window === 'undefined') return 'unknown'
    
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    return nav?.type || 'unknown'
  }

  private getConnectionType(): string {
    if (typeof window === 'undefined') return 'unknown'
    
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection
    return connection?.effectiveType || 'unknown'
  }

  private getDeviceType(): string {
    if (typeof window === 'undefined') return 'unknown'
    
    const width = window.innerWidth
    if (width < 768) return 'mobile'
    if (width < 1024) return 'tablet'
    return 'desktop'
  }

  private getSessionId(): string {
    if (typeof window === 'undefined') return 'server'
    
    let sessionId = sessionStorage.getItem('performance_session_id')
    if (!sessionId) {
      sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      sessionStorage.setItem('performance_session_id', sessionId)
    }
    return sessionId
  }

  private metricBatch: any[] = []
  private batchTimeout: NodeJS.Timeout | null = null

  private isMetricBatchingNeeded(): boolean {
    return this.metricBatch.length === 0
  }

  private addToBatch(metric: any): void {
    this.metricBatch.push(metric)

    // Send batch after 5 seconds or when it reaches 10 items
    if (this.metricBatch.length >= 10) {
      this.flushBatch()
    } else if (!this.batchTimeout) {
      this.batchTimeout = setTimeout(() => this.flushBatch(), 5000)
    }
  }

  private async flushBatch(): Promise<void> {
    if (this.metricBatch.length === 0) return

    const batch = [...this.metricBatch]
    this.metricBatch = []

    if (this.batchTimeout) {
      clearTimeout(this.batchTimeout)
      this.batchTimeout = null
    }

    try {
      await fetch('/api/monitoring', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'web_vital_batch',
          data: batch,
          timestamp: Date.now(),
          sessionId: this.getSessionId()
        }),
      })
    } catch (error) {
      if (this.config.debug) {
        console.error('Batch flush error:', error)
      }
    }
  }

  private async sendCustomEventToAnalytics(
    eventName: string, 
    value?: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      await fetch('/api/monitoring', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'custom_event',
          eventName,
          value,
          metadata,
          timestamp: Date.now(),
          sessionId: this.getSessionId(),
          url: typeof window !== 'undefined' ? window.location.pathname : undefined
        }),
      })
    } catch (error) {
      // Silently fail
    }
  }
}

// Export singleton and convenience functions
export const webVitalsTracker = WebVitalsTracker.getInstance()

export const initializeWebVitals = () => webVitalsTracker.initialize()

export const trackExamGeneration = (duration: number, questionCount: number, success: boolean, metadata?: Record<string, any>) =>
  webVitalsTracker.trackExamGeneration(duration, questionCount, success, metadata)

export const trackContentLoading = (contentType: 'category' | 'topic' | 'content_preview' | 'search_results', duration: number, itemCount: number, cacheHit?: boolean) =>
  webVitalsTracker.trackContentLoading(contentType, duration, itemCount, cacheHit)

export const trackUserInteraction = (interaction: 'category_select' | 'topic_select' | 'exam_start' | 'question_answer', duration?: number) =>
  webVitalsTracker.trackUserInteraction(interaction, duration)

export const trackCustomEvent = (eventName: string, value?: number, metadata?: Record<string, any>) =>
  webVitalsTracker.trackCustomEvent(eventName, value, metadata)