import { prisma } from '@/lib/prisma'
import { TRPCError } from '@trpc/server'
import { metrics } from '@/lib/monitoring/metrics'

export interface HealthCheckResult {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: string
  services: {
    database: boolean
    storage: boolean
  }
  version?: string
  environment?: string
  uptime?: number
}

export async function performHealthCheck(): Promise<HealthCheckResult> {
  const timestamp = new Date().toISOString()
  let databaseHealthy = false
  const storageHealthy = true // Assume storage is healthy unless we can verify otherwise
  
  // Track health check metrics
  const startTime = Date.now()
  
  try {
    // Test database connection with timing
    const dbStartTime = Date.now()
    await prisma.$queryRaw`SELECT 1`
    const dbDuration = Date.now() - dbStartTime
    
    databaseHealthy = true
    metrics.trackDatabaseOperation('health_check', 'system', dbDuration, true)
    metrics.gauge('health.database.response_time', dbDuration)
  } catch (error) {
    console.error('Database health check failed:', error)
    metrics.trackDatabaseOperation('health_check', 'system', Date.now() - startTime, false)
    metrics.increment('health.database.failures')
  }

  // TODO: Add storage health check when Supabase storage is implemented
  // For now, assume storage is healthy
  
  const allServicesHealthy = databaseHealthy && storageHealthy
  const someServicesHealthy = databaseHealthy || storageHealthy
  
  const healthStatus = allServicesHealthy ? 'healthy' : someServicesHealthy ? 'degraded' : 'unhealthy'
  
  // Track overall health metrics
  const totalDuration = Date.now() - startTime
  metrics.timer('health.check.duration', totalDuration)
  metrics.gauge('health.status', healthStatus === 'healthy' ? 1 : healthStatus === 'degraded' ? 0.5 : 0)
  metrics.increment('health.checks.total')
  
  if (healthStatus !== 'healthy') {
    metrics.increment('health.checks.failures')
  }
  
  return {
    status: healthStatus,
    timestamp,
    services: {
      database: databaseHealthy,
      storage: storageHealthy
    },
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: process.uptime()
  }
}

export async function getDetailedSystemHealth() {
  try {
    const basicHealth = await performHealthCheck()
    
    // Add more detailed checks
    const [userCount, documentCount] = await Promise.all([
      prisma.users.count().catch(() => 0),
      prisma.documents.count().catch(() => 0)
    ])
    
    return {
      ...basicHealth,
      details: {
        userCount,
        documentCount,
        memoryUsage: process.memoryUsage(),
        nodeVersion: process.version
      }
    }
  } catch (error) {
    console.error('Detailed health check failed:', error)
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Detailed health check failed',
      cause: error
    })
  }
}