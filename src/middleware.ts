import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { config as appConfig } from './lib/config'
import { logger, generateRequestId, Timer } from './lib/monitoring/logger'

export async function middleware(request: NextRequest) {
  const timer = new Timer()
  const requestId = generateRequestId()
  
  // Add request ID to headers for tracing
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-request-id', requestId)

  // Log incoming request
  const logContext = {
    requestId,
    method: request.method,
    path: request.nextUrl.pathname,
    userAgent: request.headers.get('user-agent') || '',
    ip: request.ip || request.headers.get('x-forwarded-for') || 'unknown'
  }
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    appConfig.supabase.url,
    appConfig.supabase.anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session if expired - required for Server Components
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl
  const isAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register')
  const isProtectedRoute = ['/dashboard', '/documents', '/exams', '/exam'].some(route => 
    pathname.startsWith(route)
  )

  // If there's an error or no user, handle accordingly
  if (error || !user) {
    // If trying to access a protected route, redirect to login
    if (isProtectedRoute) {
      const returnUrl = pathname + search
      const redirectUrl = new URL('/login', request.url)
      if (returnUrl !== '/') {
        redirectUrl.searchParams.set('returnUrl', returnUrl)
      }
      return NextResponse.redirect(redirectUrl)
    }
    
    // Allow access to public routes
    return supabaseResponse
  }

  // User is authenticated
  if (user) {
    // If trying to access auth pages while logged in, redirect to dashboard
    if (isAuthPage) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  // Log completed request
  const duration = timer.elapsed()
  logger.httpRequest(request.method, request.nextUrl.pathname, 200, duration, {
    ...logContext,
    userId: user?.id
  })

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}