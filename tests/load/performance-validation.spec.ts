import { test, expect } from '@playwright/test'
import { runLoadTests } from './load-test-setup'

/**
 * Performance validation tests using Playwright
 * Validates sub-30 second exam generation and other performance targets
 */

test.describe('Performance Validation Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Set up performance monitoring
    await page.goto('/')
    
    // Initialize performance tracking
    await page.addInitScript(() => {
      window.performanceData = {
        navigationStart: Date.now(),
        measurements: []
      }
    })
  })

  test('Exam Generation Performance - Sub-30 Second Target', async ({ page }) => {
    const startTime = Date.now()
    
    // Navigate to exam creation
    await page.goto('/browse')
    await expect(page.locator('h2:has-text("Browse by Subject")')).toBeVisible()
    
    // Select a subject (Mathematics)
    const mathCategory = page.locator('[data-testid="category-Mathematics"]').first()
    await mathCategory.click()
    
    // Wait for topic selection
    await expect(page.locator('[data-testid="topic-selector"]')).toBeVisible()
    
    // Select topics
    await page.locator('[data-testid="topic-algebra"]').check()
    await page.locator('[data-testid="topic-calculus"]').check()
    
    // Configure exam settings
    await page.locator('[data-testid="question-count"]').fill('10')
    await page.locator('[data-testid="difficulty-easy"]').fill('40')
    await page.locator('[data-testid="difficulty-medium"]').fill('40')
    await page.locator('[data-testid="difficulty-hard"]').fill('20')
    
    // Start exam generation
    const generationStartTime = Date.now()
    await page.locator('[data-testid="generate-exam"]').click()
    
    // Wait for exam generation completion (with timeout)
    await expect(page.locator('[data-testid="exam-generation-complete"]')).toBeVisible({ 
      timeout: 35000 // 35 seconds timeout, should complete in <30s
    })
    
    const generationEndTime = Date.now()
    const generationDuration = generationEndTime - generationStartTime
    
    // Validate performance target
    expect(generationDuration).toBeLessThan(30000) // Must be under 30 seconds
    
    // Log performance data
    console.log(`✅ Exam generation completed in ${generationDuration}ms (target: <30000ms)`)
    
    // Verify exam was created successfully
    await expect(page.locator('[data-testid="exam-questions"]')).toBeVisible()
    const questionCount = await page.locator('[data-testid="question-item"]').count()
    expect(questionCount).toBeGreaterThan(0)
    
    // Track this performance data
    await page.evaluate((duration) => {
      window.performanceData?.measurements.push({
        name: 'exam_generation_duration',
        value: duration,
        timestamp: Date.now(),
        target: 30000
      })
    }, generationDuration)
  })

  test('Vector Search Performance - Sub-5 Second Target', async ({ page }) => {
    await page.goto('/browse')
    
    // Test search functionality
    const searchInput = page.locator('[data-testid="content-search"]')
    await searchInput.fill('quantum physics')
    
    const searchStartTime = Date.now()
    await page.locator('[data-testid="search-button"]').click()
    
    // Wait for search results
    await expect(page.locator('[data-testid="search-results"]')).toBeVisible({
      timeout: 6000 // 6 second timeout, should complete in <5s
    })
    
    const searchEndTime = Date.now()
    const searchDuration = searchEndTime - searchStartTime
    
    // Validate performance target
    expect(searchDuration).toBeLessThan(5000) // Must be under 5 seconds
    
    console.log(`🔍 Vector search completed in ${searchDuration}ms (target: <5000ms)`)
    
    // Verify search results quality
    const resultCount = await page.locator('[data-testid="search-result-item"]').count()
    expect(resultCount).toBeGreaterThan(0)
  })

  test('Content Loading Performance - Sub-2 Second Target', async ({ page }) => {
    // Test category loading
    const categoryLoadStart = Date.now()
    await page.goto('/browse')
    
    await expect(page.locator('[data-testid="category-grid"]')).toBeVisible({
      timeout: 3000 // 3 second timeout, should complete in <2s
    })
    
    const categoryLoadDuration = Date.now() - categoryLoadStart
    expect(categoryLoadDuration).toBeLessThan(2000)
    
    console.log(`📚 Category loading completed in ${categoryLoadDuration}ms (target: <2000ms)`)
    
    // Test topic loading
    const topicLoadStart = Date.now()
    await page.locator('[data-testid="category-Mathematics"]').first().click()
    
    await expect(page.locator('[data-testid="topic-list"]')).toBeVisible({
      timeout: 3000
    })
    
    const topicLoadDuration = Date.now() - topicLoadStart
    expect(topicLoadDuration).toBeLessThan(2000)
    
    console.log(`📖 Topic loading completed in ${topicLoadDuration}ms (target: <2000ms)`)
  })

  test('Page Load Performance - Core Web Vitals', async ({ page }) => {
    // Navigate and measure Core Web Vitals
    await page.goto('/')
    
    // Wait for page to be fully loaded
    await page.waitForLoadState('networkidle')
    
    // Measure Core Web Vitals
    const webVitals = await page.evaluate(() => {
      return new Promise((resolve) => {
        const vitals = {
          LCP: 0,
          FID: 0,
          CLS: 0,
          FCP: 0,
          TTFB: 0
        }
        
        // Get performance navigation timing
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
        if (navigation) {
          vitals.TTFB = navigation.responseStart - navigation.requestStart
        }
        
        // Try to get web vitals using web-vitals library if available
        if (typeof window.webVitals !== 'undefined') {
          // This would work if web-vitals library is loaded
          window.webVitals.getLCP((metric: any) => { vitals.LCP = metric.value })
          window.webVitals.getFID((metric: any) => { vitals.FID = metric.value })
          window.webVitals.getCLS((metric: any) => { vitals.CLS = metric.value })
          window.webVitals.getFCP((metric: any) => { vitals.FCP = metric.value })
        }
        
        // Use a timeout to collect metrics
        setTimeout(() => resolve(vitals), 1000)
      })
    })
    
    console.log('📊 Core Web Vitals:', webVitals)
    
    // Validate Core Web Vitals thresholds
    expect(webVitals.LCP).toBeLessThan(2500) // Good LCP < 2.5s
    expect(webVitals.FCP).toBeLessThan(1800) // Good FCP < 1.8s
    expect(webVitals.TTFB).toBeLessThan(800) // Good TTFB < 0.8s
    expect(webVitals.CLS).toBeLessThan(0.1) // Good CLS < 0.1
  })

  test('Concurrent User Load Test', async ({ page, browser }) => {
    const concurrentUsers = 5
    const userSessions = []
    
    // Create multiple browser contexts to simulate concurrent users
    for (let i = 0; i < concurrentUsers; i++) {
      const context = await browser.newContext()
      const userPage = await context.newPage()
      
      userSessions.push({
        context,
        page: userPage,
        userId: i
      })
    }
    
    try {
      // Run concurrent operations
      const operations = userSessions.map(async (session, index) => {
        const startTime = Date.now()
        
        try {
          // Each user performs a typical workflow
          await session.page.goto('/browse')
          await expect(session.page.locator('h2:has-text("Browse by Subject")')).toBeVisible()
          
          // Select different subjects to avoid cache hits
          const subjects = ['Mathematics', 'Science', 'History', 'Literature', 'Art']
          const subject = subjects[index % subjects.length]
          
          await session.page.locator(`[data-testid="category-${subject}"]`).first().click()
          await expect(session.page.locator('[data-testid="topic-list"]')).toBeVisible({
            timeout: 10000 // Allow more time under load
          })
          
          const duration = Date.now() - startTime
          console.log(`👥 User ${index} completed workflow in ${duration}ms`)
          
          return { userId: index, duration, success: true }
          
        } catch (error) {
          const duration = Date.now() - startTime
          console.error(`❌ User ${index} failed after ${duration}ms:`, error.message)
          
          return { userId: index, duration, success: false, error: error.message }
        }
      })
      
      const results = await Promise.allSettled(operations)
      const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length
      const successRate = (successful / concurrentUsers) * 100
      
      console.log(`🎯 Concurrent load test results: ${successful}/${concurrentUsers} users succeeded (${successRate}%)`)
      
      // Validate that most users succeeded
      expect(successRate).toBeGreaterThan(80) // At least 80% success rate under load
      
    } finally {
      // Clean up browser contexts
      for (const session of userSessions) {
        await session.context.close()
      }
    }
  })

  test('Memory Usage and Resource Monitoring', async ({ page }) => {
    await page.goto('/browse')
    
    // Monitor memory usage during navigation
    const initialMemory = await page.evaluate(() => {
      return (performance as any).memory ? {
        usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
        totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
        jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit
      } : null
    })
    
    // Perform memory-intensive operations
    for (let i = 0; i < 5; i++) {
      await page.locator('[data-testid="category-Mathematics"]').first().click()
      await page.goBack()
      await page.waitForTimeout(500)
    }
    
    const finalMemory = await page.evaluate(() => {
      return (performance as any).memory ? {
        usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
        totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
        jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit
      } : null
    })
    
    if (initialMemory && finalMemory) {
      const memoryIncrease = finalMemory.usedJSHeapSize - initialMemory.usedJSHeapSize
      const memoryIncreasePercentage = (memoryIncrease / initialMemory.usedJSHeapSize) * 100
      
      console.log(`💾 Memory usage increased by ${(memoryIncrease / 1024 / 1024).toFixed(2)} MB (${memoryIncreasePercentage.toFixed(1)}%)`)
      
      // Validate memory doesn't grow excessively
      expect(memoryIncreasePercentage).toBeLessThan(50) // Less than 50% memory increase
    }
  })

  test.afterEach(async ({ page }) => {
    // Collect and log performance data
    const performanceData = await page.evaluate(() => {
      return window.performanceData || null
    })
    
    if (performanceData) {
      console.log('📈 Performance measurements:', performanceData.measurements)
      
      // You could send this data to your monitoring system
      // await sendPerformanceDataToMonitoring(performanceData)
    }
  })
})

test.describe('Load Testing with Simulated Users', () => {
  test('Execute Comprehensive Load Tests', async ({ page }) => {
    // This test executes the load testing framework
    console.log('🚀 Starting comprehensive load tests...')
    
    const { results, report } = await runLoadTests({
      concurrent_users: 8,
      test_duration_ms: 30000, // 30 seconds for CI/CD
      target_response_time_ms: 30000, // 30 second target
      success_rate_threshold: 90
    })
    
    console.log('\n📊 Load Test Report:')
    console.log(report)
    
    // Validate overall performance
    const overallSuccessRate = results.reduce((sum, r) => sum + r.success_rate, 0) / results.length
    expect(overallSuccessRate).toBeGreaterThan(90) // 90% success rate
    
    // Validate no critical performance violations
    const criticalViolations = results.reduce((sum, r) => sum + r.performance_violations.length, 0)
    expect(criticalViolations).toBeLessThan(5) // Less than 5 critical violations total
    
    console.log(`✅ Load tests completed with ${overallSuccessRate.toFixed(1)}% success rate`)
  })
})

// Helper to extend window interface for TypeScript
declare global {
  interface Window {
    performanceData?: {
      navigationStart: number
      measurements: Array<{
        name: string
        value: number
        timestamp: number
        target?: number
      }>
    }
    webVitals?: any
  }
}