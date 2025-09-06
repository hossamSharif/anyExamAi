import { initTRPC, TRPCError } from '@trpc/server'
import superjson from 'superjson'
// import { z } from 'zod' // Available for future validation needs
import { createServerClient } from '@supabase/ssr'
import type { NextRequest } from 'next/server'
import { config } from '@/lib/config'
import { prisma } from '@/lib/prisma'

export interface Context {
  req: NextRequest
  userId?: string
  authId?: string
  userEmail?: string
}

export const createContext = async ({ req }: { req: NextRequest }): Promise<Context> => {
  // Try to get token from Authorization header first
  const authHeader = req.headers.get('authorization')
  const token = authHeader?.replace('Bearer ', '')

  let supabase
  
  if (token) {
    // Use service role client for token verification
    supabase = createServerClient(
      config.supabase.url,
      config.supabase.serviceRoleKey,
      {
        cookies: {
          getAll() {
            return []
          },
          setAll() {
            // Not implemented for server-side context
          },
        },
      }
    )
  } else {
    // Fall back to cookie-based auth
    supabase = createServerClient(
      config.supabase.url,
      config.supabase.anonKey,
      {
        cookies: {
          getAll() {
            return req.cookies.getAll()
          },
          setAll() {
            // Not implemented for server-side context
          },
        },
      }
    )
  }

  try {
    let user
    
    if (token) {
      // Verify the JWT token
      const { data: { user: tokenUser }, error } = await supabase.auth.getUser(token)
      user = tokenUser
      
      if (error) {
        console.error('Token verification failed:', error)
        return { req }
      }
    } else {
      // Use cookie-based auth
      const { data: { user: cookieUser }, error } = await supabase.auth.getUser()
      user = cookieUser
      
      if (error || !user) {
        return { req }
      }
    }

    if (!user) {
      return { req }
    }

    // Get user profile from database
    const userProfile = await prisma.users.findUnique({
      where: { auth_id: user.id }
    })

    return {
      req,
      userId: userProfile?.id,
      authId: user.id,
      userEmail: user.email,
    }
  } catch (error) {
    console.error('Error creating tRPC context:', error)
    return { req }
  }
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        // Add custom error data in development
        ...(process.env.NODE_ENV === 'development' && {
          stack: error.stack,
          cause: error.cause,
        }),
      },
    }
  },
})

export const router = t.router

// Logging middleware for development
const loggingMiddleware = t.middleware(async ({ ctx, type, path, input, next }) => {
  const start = Date.now()
  
  if (process.env.NODE_ENV === 'development') {
    console.log(`🔹 tRPC ${type} ${path} - Start`, {
      userId: ctx.userId,
      input: input ? JSON.stringify(input, null, 2) : undefined,
    })
  }

  const result = await next()
  
  const duration = Date.now() - start
  
  if (process.env.NODE_ENV === 'development') {
    if (result.ok) {
      console.log(`✅ tRPC ${type} ${path} - Success (${duration}ms)`)
    } else {
      console.log(`❌ tRPC ${type} ${path} - Error (${duration}ms)`, {
        error: result.error.message,
        code: result.error.code,
      })
    }
  }

  return result
})

// Base procedures with logging
export const publicProcedure = t.procedure.use(loggingMiddleware)

// Middleware to enforce authentication
const enforceUserIsAuthed = t.middleware(async ({ ctx, next }) => {
  if (!ctx.userId || !ctx.authId) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'You must be logged in to access this resource',
    })
  }

  return next({
    ctx: {
      ...ctx,
      userId: ctx.userId,
      authId: ctx.authId,
    },
  })
})

// Protected procedure that requires authentication with logging
export const protectedProcedure = t.procedure
  .use(loggingMiddleware)
  .use(enforceUserIsAuthed)