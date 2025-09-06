import { describe, it, expect, beforeEach, vi } from 'vitest'
import { performHealthCheck, getDetailedSystemHealth } from '@/lib/health-check'

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    users: {
      count: vi.fn(),
    },
    documents: {
      count: vi.fn(),
    },
  },
}))

// Mock metrics
vi.mock('@/lib/monitoring/metrics', () => ({
  metrics: {
    trackDatabaseOperation: vi.fn(),
    gauge: vi.fn(),
    increment: vi.fn(),
    timer: vi.fn(),
  },
  Timer: vi.fn().mockImplementation(() => ({
    elapsed: vi.fn().mockReturnValue(50),
  })),
}))

describe('Health Check', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('performHealthCheck', () => {
    it('returns healthy status when database is accessible', async () => {
      const { prisma } = await import('@/lib/prisma')
      vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ result: 1 }])

      const result = await performHealthCheck()

      expect(result.status).toBe('healthy')
      expect(result.services.database).toBe(true)
      expect(result.services.storage).toBe(true)
      expect(result.timestamp).toBeDefined()
      expect(result.version).toBeDefined()
      expect(result.environment).toBeDefined()
      expect(result.uptime).toBeGreaterThan(0)
    })

    it('returns degraded status when database is inaccessible', async () => {
      const { prisma } = await import('@/lib/prisma')
      vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(new Error('Connection failed'))

      const result = await performHealthCheck()

      expect(result.status).toBe('degraded')
      expect(result.services.database).toBe(false)
      expect(result.services.storage).toBe(true)
      expect(result.timestamp).toBeDefined()
    })

    it('tracks metrics during health check', async () => {
      const { prisma } = await import('@/lib/prisma')
      const { metrics } = await import('@/lib/monitoring/metrics')
      
      vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ result: 1 }])

      await performHealthCheck()

      expect(metrics.trackDatabaseOperation).toHaveBeenCalled()
      expect(metrics.gauge).toHaveBeenCalled()
      expect(metrics.increment).toHaveBeenCalled()
      expect(metrics.timer).toHaveBeenCalled()
    })

    it('has correct response format', async () => {
      const { prisma } = await import('@/lib/prisma')
      vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ result: 1 }])

      const result = await performHealthCheck()

      expect(result).toHaveProperty('status')
      expect(result).toHaveProperty('timestamp')
      expect(result).toHaveProperty('services')
      expect(result.services).toHaveProperty('database')
      expect(result.services).toHaveProperty('storage')
      expect(result).toHaveProperty('version')
      expect(result).toHaveProperty('environment')
      expect(result).toHaveProperty('uptime')

      // Validate timestamp format
      expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp)
      
      // Validate status values
      expect(['healthy', 'degraded', 'unhealthy']).toContain(result.status)
    })
  })

  describe('getDetailedSystemHealth', () => {
    it('returns detailed health information', async () => {
      const { prisma } = await import('@/lib/prisma')
      vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ result: 1 }])
      vi.mocked(prisma.users.count).mockResolvedValueOnce(100)
      vi.mocked(prisma.documents.count).mockResolvedValueOnce(50)

      const result = await getDetailedSystemHealth()

      expect(result).toHaveProperty('status')
      expect(result).toHaveProperty('details')
      expect(result.details).toHaveProperty('userCount', 100)
      expect(result.details).toHaveProperty('documentCount', 50)
      expect(result.details).toHaveProperty('memoryUsage')
      expect(result.details).toHaveProperty('nodeVersion')
    })

    it('handles database errors gracefully', async () => {
      const { prisma } = await import('@/lib/prisma')
      vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(new Error('DB Error'))
      vi.mocked(prisma.users.count).mockRejectedValueOnce(new Error('Count Error'))
      vi.mocked(prisma.documents.count).mockRejectedValueOnce(new Error('Count Error'))

      const result = await getDetailedSystemHealth()

      expect(result.status).toBe('degraded')
      expect(result.details.userCount).toBe(0)
      expect(result.details.documentCount).toBe(0)
    })
  })
})