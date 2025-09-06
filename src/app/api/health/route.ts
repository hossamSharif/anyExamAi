import { NextResponse } from 'next/server'
import { performHealthCheck } from '@/lib/health-check'

export async function GET() {
  try {
    const healthResult = await performHealthCheck()
    
    // Set appropriate HTTP status based on health
    let status = 200
    if (healthResult.status === 'degraded') {
      status = 200 // Still return 200 for degraded but indicate in response
    } else if (healthResult.status === 'unhealthy') {
      status = 503 // Service Unavailable for unhealthy
    }
    
    return NextResponse.json(healthResult, { 
      status,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    })
  } catch (error) {
    console.error('Health endpoint error:', error)
    
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        services: {
          database: false,
          storage: false
        },
        error: 'Health check failed'
      },
      { 
        status: 503,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      }
    )
  }
}

// HEAD method for simple uptime checks
export async function HEAD() {
  try {
    const healthResult = await performHealthCheck()
    
    let status = 200
    if (healthResult.status === 'unhealthy') {
      status = 503
    }
    
    return new NextResponse(null, { 
      status,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    })
  } catch {
    return new NextResponse(null, { status: 503 })
  }
}