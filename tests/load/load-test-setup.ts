import { test, expect, Page } from '@playwright/test'
import { performanceTracker, trackMetric } from '@/lib/monitoring/performance-tracker'

/**
 * Load testing utilities for performance validation
 * Tests concurrent exam generation, vector search, and content loading
 */

interface LoadTestConfig {
  concurrent_users: number
  test_duration_ms: number
  ramp_up_time_ms: number
  target_response_time_ms: number
  success_rate_threshold: number
}

interface LoadTestResults {
  total_requests: number
  successful_requests: number
  failed_requests: number
  average_response_time: number
  p95_response_time: number
  p99_response_time: number
  success_rate: number
  errors: string[]
  performance_violations: any[]
}

/**
 * Load test orchestrator
 */
export class LoadTestOrchestrator {
  private results: LoadTestResults[] = []
  private config: LoadTestConfig

  constructor(config: LoadTestConfig) {
    this.config = config
  }

  /**
   * Execute comprehensive load testing
   */
  async executeLoadTests(): Promise<LoadTestResults[]> {
    console.log(`🚀 Starting load tests with ${this.config.concurrent_users} concurrent users`)
    
    const testSuites = [
      {
        name: 'exam_generation_load',
        testFn: this.testExamGenerationLoad.bind(this),
        targetResponseTime: 30000 // 30 seconds for exam generation
      },
      {
        name: 'vector_search_load',
        testFn: this.testVectorSearchLoad.bind(this),
        targetResponseTime: 5000 // 5 seconds for vector search
      },
      {
        name: 'content_loading_load',
        testFn: this.testContentLoadingLoad.bind(this),
        targetResponseTime: 2000 // 2 seconds for content loading
      },
      {
        name: 'concurrent_mixed_load',
        testFn: this.testMixedWorkload.bind(this),
        targetResponseTime: 10000 // 10 seconds for mixed workload
      }
    ]

    for (const suite of testSuites) {
      console.log(`📊 Executing ${suite.name}...`)
      
      const result = await suite.testFn(suite.targetResponseTime)
      result.test_name = suite.name
      this.results.push(result)
      
      // Wait between test suites to avoid interference
      await new Promise(resolve => setTimeout(resolve, 5000))
    }

    return this.results
  }

  /**
   * Test exam generation under load
   */
  async testExamGenerationLoad(targetResponseTime: number): Promise<LoadTestResults> {
    const results = {
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      average_response_time: 0,
      p95_response_time: 0,
      p99_response_time: 0,
      success_rate: 0,
      errors: [],
      performance_violations: []
    } as LoadTestResults

    const responseTimes: number[] = []
    const errors: string[] = []

    // Create concurrent exam generation requests
    const examConfigurations = [
      {
        questionCount: 10,
        selectedTopics: ['Mathematics', 'Algebra'],
        difficultyDistribution: { easy: 40, medium: 40, hard: 20 }
      },
      {
        questionCount: 15,
        selectedTopics: ['Science', 'Physics'],
        difficultyDistribution: { easy: 30, medium: 50, hard: 20 }
      },
      {
        questionCount: 20,
        selectedTopics: ['History', 'World War II'],
        difficultyDistribution: { easy: 20, medium: 60, hard: 20 }
      }
    ]

    const promises = []
    
    for (let i = 0; i < this.config.concurrent_users; i++) {
      const config = examConfigurations[i % examConfigurations.length]
      
      const promise = this.simulateExamGeneration(config)
        .then(responseTime => {
          responseTimes.push(responseTime)
          results.successful_requests++
          
          if (responseTime > targetResponseTime) {
            results.performance_violations.push({
              type: 'response_time_violation',
              value: responseTime,
              threshold: targetResponseTime,
              user: i
            })
          }
        })
        .catch(error => {
          results.failed_requests++
          errors.push(`User ${i}: ${error.message}`)
        })
      
      promises.push(promise)
      
      // Ramp up users gradually
      if (i < this.config.concurrent_users - 1) {
        await new Promise(resolve => 
          setTimeout(resolve, this.config.ramp_up_time_ms / this.config.concurrent_users)
        )
      }
    }

    await Promise.allSettled(promises)

    results.total_requests = this.config.concurrent_users
    results.average_response_time = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    results.p95_response_time = this.calculatePercentile(responseTimes, 95)
    results.p99_response_time = this.calculatePercentile(responseTimes, 99)
    results.success_rate = (results.successful_requests / results.total_requests) * 100
    results.errors = errors

    return results
  }

  /**
   * Test vector search under load
   */
  async testVectorSearchLoad(targetResponseTime: number): Promise<LoadTestResults> {
    const results = {
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      average_response_time: 0,
      p95_response_time: 0,
      p99_response_time: 0,
      success_rate: 0,
      errors: [],
      performance_violations: []
    } as LoadTestResults

    const responseTimes: number[] = []
    const errors: string[] = []

    // Different search scenarios
    const searchScenarios = [
      {
        topics: ['mathematics', 'calculus'],
        requiredChunks: { easy: 3, medium: 4, hard: 3 }
      },
      {
        topics: ['physics', 'quantum mechanics'],
        requiredChunks: { easy: 2, medium: 5, hard: 3 }
      },
      {
        topics: ['biology', 'genetics', 'DNA'],
        requiredChunks: { easy: 4, medium: 3, hard: 3 }
      }
    ]

    const promises = []
    
    for (let i = 0; i < this.config.concurrent_users * 2; i++) { // More requests for search
      const scenario = searchScenarios[i % searchScenarios.length]
      
      const promise = this.simulateVectorSearch(scenario)
        .then(responseTime => {
          responseTimes.push(responseTime)
          results.successful_requests++
          
          if (responseTime > targetResponseTime) {
            results.performance_violations.push({
              type: 'search_response_time_violation',
              value: responseTime,
              threshold: targetResponseTime,
              scenario: scenario.topics
            })
          }
        })
        .catch(error => {
          results.failed_requests++
          errors.push(`Search ${i}: ${error.message}`)
        })
      
      promises.push(promise)
    }

    await Promise.allSettled(promises)

    results.total_requests = this.config.concurrent_users * 2
    results.average_response_time = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    results.p95_response_time = this.calculatePercentile(responseTimes, 95)
    results.p99_response_time = this.calculatePercentile(responseTimes, 99)
    results.success_rate = (results.successful_requests / results.total_requests) * 100
    results.errors = errors

    return results
  }

  /**
   * Test content loading under load
   */
  async testContentLoadingLoad(targetResponseTime: number): Promise<LoadTestResults> {
    const results = {
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      average_response_time: 0,
      p95_response_time: 0,
      p99_response_time: 0,
      success_rate: 0,
      errors: [],
      performance_violations: []
    } as LoadTestResults

    const responseTimes: number[] = []
    const errors: string[] = []

    // Content loading scenarios
    const contentTypes = [
      { type: 'categories', params: {} },
      { type: 'topics', params: { subject: 'Mathematics' } },
      { type: 'content_preview', params: { topic: 'algebra', limit: 10 } }
    ]

    const promises = []
    
    for (let i = 0; i < this.config.concurrent_users * 3; i++) { // Even more requests for content
      const contentType = contentTypes[i % contentTypes.length]
      
      const promise = this.simulateContentLoading(contentType)
        .then(responseTime => {
          responseTimes.push(responseTime)
          results.successful_requests++
          
          if (responseTime > targetResponseTime) {
            results.performance_violations.push({
              type: 'content_loading_violation',
              value: responseTime,
              threshold: targetResponseTime,
              contentType: contentType.type
            })
          }
        })
        .catch(error => {
          results.failed_requests++
          errors.push(`Content ${i}: ${error.message}`)
        })
      
      promises.push(promise)
    }

    await Promise.allSettled(promises)

    results.total_requests = this.config.concurrent_users * 3
    results.average_response_time = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    results.p95_response_time = this.calculatePercentile(responseTimes, 95)
    results.p99_response_time = this.calculatePercentile(responseTimes, 99)
    results.success_rate = (results.successful_requests / results.total_requests) * 100
    results.errors = errors

    return results
  }

  /**
   * Test mixed workload (realistic usage pattern)
   */
  async testMixedWorkload(targetResponseTime: number): Promise<LoadTestResults> {
    const results = {
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      average_response_time: 0,
      p95_response_time: 0,
      p99_response_time: 0,
      success_rate: 0,
      errors: [],
      performance_violations: []
    } as LoadTestResults

    const responseTimes: number[] = []
    const errors: string[] = []

    // Mixed workload: 60% content loading, 30% search, 10% exam generation
    const workloadMix = [
      ...Array(6).fill('content'),
      ...Array(3).fill('search'),
      ...Array(1).fill('exam')
    ]

    const promises = []
    
    for (let i = 0; i < this.config.concurrent_users; i++) {
      const workloadType = workloadMix[i % workloadMix.length]
      
      let promise: Promise<number>
      
      switch (workloadType) {
        case 'content':
          promise = this.simulateContentLoading({ type: 'topics', params: { subject: 'Science' } })
          break
        case 'search':
          promise = this.simulateVectorSearch({
            topics: ['biology'],
            requiredChunks: { easy: 2, medium: 3, hard: 2 }
          })
          break
        case 'exam':
          promise = this.simulateExamGeneration({
            questionCount: 8,
            selectedTopics: ['Mathematics'],
            difficultyDistribution: { easy: 50, medium: 30, hard: 20 }
          })
          break
        default:
          promise = Promise.resolve(0)
      }
      
      const wrappedPromise = promise
        .then(responseTime => {
          responseTimes.push(responseTime)
          results.successful_requests++
          
          if (responseTime > targetResponseTime) {
            results.performance_violations.push({
              type: 'mixed_workload_violation',
              value: responseTime,
              threshold: targetResponseTime,
              workloadType
            })
          }
        })
        .catch(error => {
          results.failed_requests++
          errors.push(`Mixed ${i} (${workloadType}): ${error.message}`)
        })
      
      promises.push(wrappedPromise)
    }

    await Promise.allSettled(promises)

    results.total_requests = this.config.concurrent_users
    results.average_response_time = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    results.p95_response_time = this.calculatePercentile(responseTimes, 95)
    results.p99_response_time = this.calculatePercentile(responseTimes, 99)
    results.success_rate = (results.successful_requests / results.total_requests) * 100
    results.errors = errors

    return results
  }

  // Simulation methods (these would make actual HTTP requests in a real test)
  private async simulateExamGeneration(config: any): Promise<number> {
    const startTime = Date.now()
    
    // Simulate API call with realistic delay
    await new Promise(resolve => setTimeout(resolve, 15000 + Math.random() * 20000)) // 15-35s
    
    const responseTime = Date.now() - startTime
    
    // Simulate occasional failures
    if (Math.random() < 0.05) { // 5% failure rate
      throw new Error('Simulated exam generation failure')
    }
    
    return responseTime
  }

  private async simulateVectorSearch(scenario: any): Promise<number> {
    const startTime = Date.now()
    
    // Simulate vector search delay
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 3000)) // 1-4s
    
    const responseTime = Date.now() - startTime
    
    // Simulate occasional failures
    if (Math.random() < 0.02) { // 2% failure rate
      throw new Error('Simulated vector search failure')
    }
    
    return responseTime
  }

  private async simulateContentLoading(contentType: any): Promise<number> {
    const startTime = Date.now()
    
    // Simulate content loading delay
    await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 800)) // 200ms-1s
    
    const responseTime = Date.now() - startTime
    
    // Simulate occasional failures
    if (Math.random() < 0.01) { // 1% failure rate
      throw new Error('Simulated content loading failure')
    }
    
    return responseTime
  }

  private calculatePercentile(values: number[], percentile: number): number {
    if (values.length === 0) return 0
    const sorted = values.sort((a, b) => a - b)
    const index = Math.ceil((percentile / 100) * sorted.length) - 1
    return sorted[Math.max(0, Math.min(index, sorted.length - 1))]
  }

  /**
   * Generate comprehensive load test report
   */
  generateLoadTestReport(): string {
    const overallStats = this.calculateOverallStats()
    
    const report = `
🚀 Load Testing Results Report
Generated: ${new Date().toISOString()}

📊 Test Configuration:
- Concurrent Users: ${this.config.concurrent_users}
- Test Duration: ${this.config.test_duration_ms}ms
- Target Response Time: ${this.config.target_response_time_ms}ms
- Success Rate Threshold: ${this.config.success_rate_threshold}%

📈 Overall Performance:
- Total Requests: ${overallStats.totalRequests}
- Success Rate: ${overallStats.successRate.toFixed(2)}%
- Average Response Time: ${Math.round(overallStats.avgResponseTime)}ms
- P95 Response Time: ${Math.round(overallStats.p95ResponseTime)}ms
- P99 Response Time: ${Math.round(overallStats.p99ResponseTime)}ms

🔍 Test Suite Results:
${this.results.map(result => `
${(result as any).test_name}:
- Requests: ${result.total_requests}
- Success Rate: ${result.success_rate.toFixed(2)}%
- Avg Response Time: ${Math.round(result.average_response_time)}ms
- P95: ${Math.round(result.p95_response_time)}ms
- Violations: ${result.performance_violations.length}
${result.errors.length > 0 ? `- Errors: ${result.errors.slice(0, 3).join(', ')}` : ''}
`).join('')}

⚠️ Performance Issues:
${this.identifyPerformanceIssues().join('\n')}

💡 Recommendations:
${this.generateRecommendations().join('\n')}
    `.trim()

    return report
  }

  private calculateOverallStats() {
    const totalRequests = this.results.reduce((sum, r) => sum + r.total_requests, 0)
    const successfulRequests = this.results.reduce((sum, r) => sum + r.successful_requests, 0)
    const allResponseTimes = this.results.flatMap(r => 
      Array(r.successful_requests).fill(r.average_response_time)
    )

    return {
      totalRequests,
      successRate: (successfulRequests / totalRequests) * 100,
      avgResponseTime: allResponseTimes.reduce((a, b) => a + b, 0) / allResponseTimes.length,
      p95ResponseTime: this.calculatePercentile(allResponseTimes, 95),
      p99ResponseTime: this.calculatePercentile(allResponseTimes, 99)
    }
  }

  private identifyPerformanceIssues(): string[] {
    const issues: string[] = []
    
    this.results.forEach(result => {
      if (result.success_rate < this.config.success_rate_threshold) {
        issues.push(`• ${(result as any).test_name}: Low success rate (${result.success_rate.toFixed(1)}%)`)
      }
      
      if (result.performance_violations.length > 0) {
        issues.push(`• ${(result as any).test_name}: ${result.performance_violations.length} response time violations`)
      }
      
      if (result.errors.length > result.total_requests * 0.1) {
        issues.push(`• ${(result as any).test_name}: High error rate (${result.errors.length} errors)`)
      }
    })

    if (issues.length === 0) {
      issues.push('• No significant performance issues detected')
    }

    return issues
  }

  private generateRecommendations(): string[] {
    const recommendations: string[] = []
    
    const examResult = this.results.find(r => (r as any).test_name === 'exam_generation_load')
    if (examResult && examResult.p95_response_time > 30000) {
      recommendations.push('• Consider Claude API optimization and request batching for exam generation')
    }

    const searchResult = this.results.find(r => (r as any).test_name === 'vector_search_load')
    if (searchResult && searchResult.p95_response_time > 5000) {
      recommendations.push('• Review vector search query optimization and caching strategies')
    }

    const contentResult = this.results.find(r => (r as any).test_name === 'content_loading_load')
    if (contentResult && contentResult.p95_response_time > 2000) {
      recommendations.push('• Implement more aggressive caching for content loading endpoints')
    }

    const overallStats = this.calculateOverallStats()
    if (overallStats.successRate < 95) {
      recommendations.push('• Investigate error handling and implement circuit breakers')
    }

    if (recommendations.length === 0) {
      recommendations.push('• Performance targets are being met - continue monitoring')
    }

    return recommendations
  }
}

/**
 * Export load testing utilities
 */
export const createLoadTestConfig = (overrides: Partial<LoadTestConfig> = {}): LoadTestConfig => ({
  concurrent_users: 10,
  test_duration_ms: 60000, // 1 minute
  ramp_up_time_ms: 10000, // 10 seconds
  target_response_time_ms: 5000, // 5 seconds
  success_rate_threshold: 95, // 95%
  ...overrides
})

export const runLoadTests = async (config?: Partial<LoadTestConfig>) => {
  const testConfig = createLoadTestConfig(config)
  const orchestrator = new LoadTestOrchestrator(testConfig)
  
  const results = await orchestrator.executeLoadTests()
  const report = orchestrator.generateLoadTestReport()
  
  console.log(report)
  return { results, report }
}