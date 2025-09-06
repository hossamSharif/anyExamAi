import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn, ChildProcess } from 'child_process'

// Test the deployment process and health endpoints
describe('Deployment Integration Tests', () => {
  let server: ChildProcess

  beforeAll(async () => {
    // Start the Next.js server for integration testing
    server = spawn('npm', ['run', 'dev'], {
      env: { 
        ...process.env, 
        NODE_ENV: 'test',
        PORT: '3006' // Use different port to avoid conflicts
      },
      stdio: 'pipe'
    })

    // Wait for server to start
    await new Promise((resolve) => setTimeout(resolve, 10000))
  })

  afterAll(async () => {
    if (server) {
      server.kill()
      // Give server time to cleanup
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  })

  describe('Health Check Endpoints', () => {
    it('GET /api/health returns health status', async () => {
      const response = await fetch('http://localhost:3006/api/health')
      
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate')
      
      const data = await response.json()
      
      expect(data).toHaveProperty('status')
      expect(data).toHaveProperty('timestamp')
      expect(data).toHaveProperty('services')
      expect(data.services).toHaveProperty('database')
      expect(data.services).toHaveProperty('storage')
      
      // Status should be one of the valid values
      expect(['healthy', 'degraded', 'unhealthy']).toContain(data.status)
    }, 15000)

    it('HEAD /api/health returns appropriate status code', async () => {
      const response = await fetch('http://localhost:3006/api/health', {
        method: 'HEAD'
      })
      
      // Should return 200 for healthy/degraded, 503 for unhealthy
      expect([200, 503]).toContain(response.status)
      expect(response.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate')
    }, 10000)

    it('GET /api/monitoring returns monitoring data', async () => {
      const response = await fetch('http://localhost:3006/api/monitoring')
      
      expect(response.status).toBe(200)
      
      const data = await response.json()
      
      expect(data).toHaveProperty('health')
      expect(data).toHaveProperty('metrics')
      expect(data).toHaveProperty('performance')
      expect(data).toHaveProperty('timestamp')
      
      // Validate performance metrics structure
      expect(data.performance).toHaveProperty('memoryUsage')
      expect(data.performance).toHaveProperty('uptime')
      expect(data.performance.uptime).toBeGreaterThan(0)
    }, 10000)
  })

  describe('Environment Configuration', () => {
    it('loads required environment variables', async () => {
      const response = await fetch('http://localhost:3006/api/health')
      const data = await response.json()
      
      expect(data.environment).toBeDefined()
      expect(data.version).toBeDefined()
      expect(typeof data.uptime).toBe('number')
    }, 10000)
  })

  describe('Landing Page', () => {
    it('renders the landing page successfully', async () => {
      const response = await fetch('http://localhost:3006/')
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/html')
      
      const html = await response.text()
      
      // Check for key landing page elements
      expect(html).toContain('AnyExam AI')
      expect(html).toContain('Student Portal')
      expect(html).toContain('Sign In')
      expect(html).toContain('Create')
    }, 10000)

    it('has proper responsive design elements', async () => {
      const response = await fetch('http://localhost:3006/')
      const html = await response.text()
      
      // Check for responsive design classes
      expect(html).toContain('md:')
      expect(html).toContain('sm:')
      expect(html).toContain('lg:')
    }, 10000)
  })

  describe('Authentication Routes', () => {
    it('login page is accessible', async () => {
      const response = await fetch('http://localhost:3006/login', {
        redirect: 'manual'
      })
      
      // Should either render login page (200) or redirect if middleware kicks in
      expect([200, 301, 302, 307, 308]).toContain(response.status)
    }, 10000)

    it('register page is accessible', async () => {
      const response = await fetch('http://localhost:3006/register', {
        redirect: 'manual'
      })
      
      // Should either render register page (200) or redirect if middleware kicks in
      expect([200, 301, 302, 307, 308]).toContain(response.status)
    }, 10000)
  })

  describe('API Security', () => {
    it('health endpoint has proper security headers', async () => {
      const response = await fetch('http://localhost:3006/api/health')
      
      // Check for security headers
      expect(response.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate')
      expect(response.headers.get('pragma')).toBe('no-cache')
      expect(response.headers.get('expires')).toBe('0')
    }, 10000)

    it('monitoring endpoint requires proper access', async () => {
      const response = await fetch('http://localhost:3006/api/monitoring')
      
      // Should be accessible but may have rate limiting or other protections
      expect([200, 429, 401, 403]).toContain(response.status)
    }, 10000)
  })

  describe('Performance', () => {
    it('health check responds within acceptable time', async () => {
      const startTime = Date.now()
      const response = await fetch('http://localhost:3006/api/health')
      const endTime = Date.now()
      
      expect(response.status).toBe(200)
      
      const responseTime = endTime - startTime
      expect(responseTime).toBeLessThan(5000) // Should respond within 5 seconds
    }, 10000)

    it('landing page loads within acceptable time', async () => {
      const startTime = Date.now()
      const response = await fetch('http://localhost:3006/')
      const endTime = Date.now()
      
      expect(response.status).toBe(200)
      
      const responseTime = endTime - startTime
      expect(responseTime).toBeLessThan(10000) // Should load within 10 seconds
    }, 15000)
  })
})