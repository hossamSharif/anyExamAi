# Backend Architecture

## Service Architecture

### Function Organization

```
apps/web/src/
├── app/api/                      # Next.js 15 API Routes
│   ├── trpc/
│   │   └── [trpc]/               # tRPC handler
│   ├── webhook/                  # External service webhooks
│   │   ├── supabase/             # Database event handlers
│   │   └── resend/               # Email delivery status
│   ├── upload/                   # File upload endpoints
│   └── health/                   # System health checks
├── server/                       # Backend logic
│   ├── api/                      # tRPC routers
│   │   ├── routers/
│   │   │   ├── auth.ts
│   │   │   ├── documents.ts
│   │   │   ├── exams.ts
│   │   │   └── analytics.ts
│   │   └── root.ts               # Main tRPC router
│   ├── services/                 # Business logic services
│   │   ├── document-processor.ts
│   │   ├── vector-search.ts
│   │   ├── exam-generator.ts
│   │   └── notification.ts
│   ├── lib/                      # Shared utilities
│   │   ├── db.ts                 # Prisma client
│   │   ├── auth.ts               # Authentication helpers
│   │   ├── queue.ts              # Background job management
│   │   └── cache.ts              # Redis caching layer
│   └── workers/                  # Background processing
│       ├── document-parser.ts
│       ├── embedding-generator.ts
│       └── exam-evaluator.ts
```

### Function Template

```typescript
// server/api/routers/documents.ts
import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '../trpc'
import { DocumentProcessorService } from '@/server/services/document-processor'
import { TRPCError } from '@trpc/server'

export const documentsRouter = createTRPCRouter({
  upload: protectedProcedure
    .input(z.object({
      filename: z.string().min(1).max(255),
      fileType: z.enum(['PDF', 'DOCX', 'IMAGE', 'WEB_LINK']),
      fileSize: z.number().positive().max(10 * 1024 * 1024), // 10MB
    }))
    .mutation(async ({ ctx, input }) => {
      try {
        // Create document record
        const document = await ctx.db.document.create({
          data: {
            userId: ctx.session.userId,
            filename: input.filename,
            fileType: input.fileType,
            processingStatus: 'PENDING',
            storagePath: `${ctx.session.userId}/${Date.now()}-${input.filename}`,
          }
        })

        // Generate signed upload URL
        const uploadUrl = await ctx.storage.createSignedUploadUrl(
          document.storagePath,
          { contentType: input.fileType }
        )

        // Queue processing job
        await DocumentProcessorService.queueProcessing(document.id)

        return {
          documentId: document.id,
          uploadUrl,
          processingStatus: document.processingStatus
        }
      } catch (error) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to initiate upload',
        })
      }
    }),

  getProcessingStatus: protectedProcedure
    .input(z.string().uuid())
    .query(async ({ ctx, input }) => {
      const document = await ctx.db.document.findFirst({
        where: {
          id: input,
          userId: ctx.session.userId, // Ensure user ownership
        },
        select: {
          processingStatus: true,
          contentChunks: true,
          errorMessage: true,
          processingStartedAt: true,
          processingCompletedAt: true,
        }
      })

      if (!document) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Document not found',
        })
      }

      return document
    }),
})
```

## Database Architecture

### Data Access Layer

```typescript
// server/lib/db.ts
import { PrismaClient } from '@prisma/client'
import { withAccelerate } from '@prisma/extension-accelerate'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db = globalForPrisma.prisma ?? 
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
  }).$extends(withAccelerate())

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

// Repository pattern for complex queries
export class VectorRepository {
  static async searchSimilarContent(
    embedding: number[],
    threshold: number = 0.7,
    limit: number = 10,
    sourceType?: string
  ) {
    const query = `
      SELECT id, content_text, source_type, metadata,
             1 - (embedding <=> $1::vector) as similarity
      FROM content_chunks
      WHERE 1 - (embedding <=> $1::vector) > $2
        AND ($3::text IS NULL OR source_type = $3)
      ORDER BY embedding <=> $1::vector
      LIMIT $4
    `
    
    return await db.$queryRaw`${query}` as Array<{
      id: string
      content_text: string
      source_type: string
      metadata: any
      similarity: number
    }>
  }

  static async indexContent(
    sourceType: string,
    sourceId: string,
    chunks: Array<{
      content: string
      embedding: number[]
      order: number
      tokenCount: number
    }>
  ) {
    return await db.$transaction(
      chunks.map((chunk, index) =>
        db.contentChunk.create({
          data: {
            sourceType,
            sourceId,
            contentText: chunk.content,
            embedding: `[${chunk.embedding.join(',')}]`,
            chunkOrder: chunk.order,
            tokenCount: chunk.tokenCount,
          }
        })
      )
    )
  }
}
```

## Authentication and Authorization

### Auth Flow

```mermaid
sequenceDiagram
    participant Client as Next.js Client
    participant Middleware as Next.js Middleware  
    participant tRPC as tRPC Context
    participant Supabase as Supabase Auth
    participant DB as PostgreSQL

    Client->>Middleware: Request with JWT token
    Middleware->>Supabase: Validate JWT token
    Supabase-->>Middleware: Token validation result
    
    alt Valid Token
        Middleware->>tRPC: Add user context
        tRPC->>DB: Query user profile
        DB-->>tRPC: Return user data
        tRPC-->>Client: Authorized request proceeds
    else Invalid Token
        Middleware-->>Client: Redirect to login
    end
```

### Middleware/Guards

```typescript
// server/api/trpc.ts
import { initTRPC, TRPCError } from '@trpc/server'
import { type CreateNextContextOptions } from '@trpc/server/adapters/next'
import { createClient } from '@supabase/supabase-js'
import { db } from '@/server/lib/db'

// Create context for tRPC
export const createTRPCContext = async (opts: CreateNextContextOptions) => {
  const { req, res } = opts
  
  // Extract JWT token from headers
  const token = req.headers.authorization?.replace('Bearer ', '')
  
  let session = null
  let user = null
  
  if (token) {
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser(token)
      
      if (authUser) {
        // Get user profile from our database
        user = await db.user.findUnique({
          where: { authId: authUser.id }
        })
        
        session = { userId: user?.id, authId: authUser.id }
      }
    } catch (error) {
      // Invalid token - continue without session
    }
  }

  return {
    req,
    res,
    db,
    session,
    user,
  }
}

const t = initTRPC.context<typeof createTRPCContext>().create()

// Auth middleware
const enforceUserIsAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.userId) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'You must be logged in to access this resource',
    })
  }

  return next({
    ctx: {
      ...ctx,
      session: ctx.session,
    },
  })
})

// Public and protected procedure builders
export const createTRPCRouter = t.router
export const publicProcedure = t.procedure
export const protectedProcedure = t.procedure.use(enforceUserIsAuthed)
```
