# Error Handling Strategy

## Error Flow

```mermaid
sequenceDiagram
    participant Frontend as Frontend Component
    participant tRPC as tRPC Client
    participant API as tRPC Procedure
    participant Service as Backend Service
    participant External as External API

    Frontend->>tRPC: API call with user input
    tRPC->>API: Validated request
    API->>Service: Business logic execution
    Service->>External: External API call
    
    alt External API Error
        External-->>Service: API error response
        Service->>Service: Transform to standard error
        Service-->>API: Throw TRPCError
        API-->>tRPC: Structured error response
        tRPC->>Frontend: Display user-friendly message
    else Validation Error
        API->>API: Zod validation fails
        API-->>tRPC: Validation error with field details
        tRPC->>Frontend: Show field-specific errors
    else Success
        External-->>Service: Success response
        Service-->>API: Transformed data
        API-->>tRPC: Typed response
        tRPC->>Frontend: Update UI optimistically
    end
```

## Error Response Format

```typescript
interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
    timestamp: string;
    requestId: string;
  };
}
```

## Frontend Error Handling

```typescript
// Global error handler for tRPC
export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: '/api/trpc',
      // Global error handling
      onError: ({ error, path, input }) => {
        console.error(`tRPC Error on ${path}:`, error)
        
        // Show toast notification for user-facing errors
        if (error.code !== 'INTERNAL_SERVER_ERROR') {
          toast.error(error.message)
        }
        
        // Log to monitoring service
        if (process.env.NODE_ENV === 'production') {
          Sentry.captureException(error, {
            extra: { path, input },
            tags: { source: 'trpc' }
          })
        }
      },
    }),
  ],
})

// Component-level error handling
export function ExamComponent({ examId }: Props) {
  const { data, error, isLoading } = trpc.exams.getById.useQuery(examId, {
    retry: (failureCount, error) => {
      // Don't retry on authentication errors
      if (error.data?.code === 'UNAUTHORIZED') return false
      
      // Retry up to 3 times with exponential backoff
      return failureCount < 3
    },
    onError: (error) => {
      // Component-specific error handling
      if (error.data?.code === 'NOT_FOUND') {
        router.push('/dashboard')
        toast.error('Exam not found or has been deleted')
      }
    }
  })

  if (error) {
    return <ErrorBoundary error={error} />
  }

  // Component implementation...
}
```

## Backend Error Handling

```typescript
// server/lib/error-handler.ts
import { TRPCError } from '@trpc/server'
import { Prisma } from '@prisma/client'

export class ErrorHandler {
  static handleDatabaseError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      switch (error.code) {
        case 'P2002':
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'A record with this information already exists',
            cause: error,
          })
        
        case 'P2025':
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'The requested resource was not found',
            cause: error,
          })
        
        default:
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Database operation failed',
            cause: error,
          })
      }
    }

    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      cause: error,
    })
  }

  static handleExternalAPIError(error: unknown, service: string): never {
    if (error instanceof Error) {
      // Claude API specific errors
      if (service === 'claude' && error.message.includes('rate_limit')) {
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'AI service is temporarily busy. Please try again in a moment.',
          cause: error,
        })
      }

      // OpenAI API specific errors
      if (service === 'openai' && error.message.includes('invalid_api_key')) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Service configuration error',
          cause: error,
        })
      }
    }

    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `External service (${service}) is currently unavailable`,
      cause: error,
    })
  }
}

// Usage in tRPC procedure
export const examRouter = createTRPCRouter({
  generate: protectedProcedure
    .input(ExamGenerationSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await ExamService.generateExam(input)
        return result
      } catch (error) {
        // Transform and throw appropriate tRPC error
        if (error instanceof ClaudeAPIError) {
          ErrorHandler.handleExternalAPIError(error, 'claude')
        }
        
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          ErrorHandler.handleDatabaseError(error)
        }

        // Fallback for unknown errors
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to generate exam',
          cause: error,
        })
      }
    }),
})
```
