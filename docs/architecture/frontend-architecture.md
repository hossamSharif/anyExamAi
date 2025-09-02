# Frontend Architecture

## Component Architecture

### Component Organization

```
apps/web/src/
├── app/                          # Next.js 15 App Router
│   ├── (auth)/                   # Route groups for auth pages
│   │   ├── login/
│   │   └── register/
│   ├── (dashboard)/              # Protected dashboard routes
│   │   ├── documents/
│   │   ├── exams/
│   │   └── results/
│   ├── browse/                   # Public curated content
│   └── exam/[id]/                # Dynamic exam taking routes
├── components/                   # Shared UI components
│   ├── ui/                       # shadcn/ui base components
│   ├── forms/                    # Form components with validation
│   ├── exam/                     # Exam-specific components
│   ├── upload/                   # Document upload components
│   └── layout/                   # Layout and navigation
├── lib/                          # Shared utilities and configs
│   ├── trpc/                     # tRPC client configuration
│   ├── auth/                     # Authentication helpers
│   ├── utils/                    # General utilities
│   └── validations/              # Zod schemas
└── stores/                       # Zustand state stores
    ├── auth-store.ts
    ├── exam-store.ts
    └── upload-store.ts
```

### Component Template

```typescript
'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { trpc } from '@/lib/trpc/client'
import { useAuthStore } from '@/stores/auth-store'

interface ComponentProps {
  examId: string
  onComplete?: (results: ExamResults) => void
}

export function ExamComponent({ examId, onComplete }: ComponentProps) {
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const { user } = useAuthStore()
  
  // tRPC queries with automatic caching and error handling
  const { data: exam, isLoading } = trpc.exams.getById.useQuery(examId)
  const { data: attempt } = trpc.attempts.getProgress.useQuery(examId)
  
  // tRPC mutations with optimistic updates
  const submitAnswer = trpc.attempts.submitAnswer.useMutation({
    onSuccess: () => {
      // Optimistic UI update
      setCurrentQuestion(prev => prev + 1)
    },
    onError: (error) => {
      // Error handling with user feedback
      console.error('Failed to submit answer:', error)
    }
  })

  if (isLoading) {
    return <div>Loading exam...</div> // Replace with proper loading component
  }

  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle>{exam?.title}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Component implementation */}
      </CardContent>
    </Card>
  )
}
```

## State Management Architecture

### State Structure

```typescript
// Authentication Store
interface AuthStore {
  user: User | null
  session: Session | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

// Exam Taking Store  
interface ExamStore {
  currentAttempt: ExamAttempt | null
  answers: Record<string, string> // questionId -> answer
  timeSpent: Record<string, number> // questionId -> seconds
  currentQuestionIndex: number
  isSubmitting: boolean
  
  // Actions
  startAttempt: (examId: string) => Promise<void>
  saveAnswer: (questionId: string, answer: string) => void
  submitAnswer: (questionId: string) => Promise<void>
  completeExam: () => Promise<ExamResults>
  loadFromLocalStorage: () => void
  clearExamData: () => void
}

// Document Upload Store
interface UploadStore {
  uploads: Record<string, UploadProgress> // fileId -> progress
  addUpload: (file: File) => string // returns fileId
  updateProgress: (fileId: string, progress: number) => void
  completeUpload: (fileId: string, documentId: string) => void
  removeUpload: (fileId: string) => void
}
```

## Routing Architecture

### Route Organization

```
/                           # Landing page with pathway selection
/login                      # Authentication
/register                   # User registration
/browse                     # Curated content categories
/browse/[subject]           # Subject-specific content
/browse/[subject]/[topic]   # Topic refinement and selection

/dashboard                  # User dashboard with overview
/documents                  # Document library management
/documents/upload           # Document upload interface
/documents/[id]             # Document details and processing status

/exams                      # Exam history and management
/exams/generate             # Exam configuration interface
/exam/[id]                  # Exam taking interface
/exam/[id]/results          # Exam results and analysis

/profile                    # User profile and preferences
/help                       # Documentation and support
```

### Protected Route Pattern

```typescript
// middleware.ts - Next.js 15 middleware
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function middleware(req: NextRequest) {
  const res = NextResponse.next()
  const supabase = createMiddlewareClient({ req, res })

  const {
    data: { session },
  } = await supabase.auth.getSession()

  // Protected routes that require authentication
  const protectedRoutes = ['/dashboard', '/documents', '/exams', '/exam']
  const isProtectedRoute = protectedRoutes.some(route => 
    req.nextUrl.pathname.startsWith(route)
  )

  if (isProtectedRoute && !session) {
    const redirectUrl = new URL('/login', req.url)
    redirectUrl.searchParams.set('redirect', req.nextUrl.pathname)
    return NextResponse.redirect(redirectUrl)
  }

  // Redirect authenticated users away from auth pages
  if (session && ['/login', '/register'].includes(req.nextUrl.pathname)) {
    return NextResponse.redirect(new URL('/dashboard', req.url))
  }

  return res
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
```

## Frontend Services Layer

### API Client Setup

```typescript
// lib/trpc/client.ts
import { createTRPCReact } from '@trpc/react-query'
import { httpBatchLink } from '@trpc/client'
import { createClient } from '@supabase/supabase-js'
import type { AppRouter } from '@/server/api/root'

export const trpc = createTRPCReact<AppRouter>()

// Supabase client for auth integration
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: '/api/trpc',
      async headers() {
        const { data: { session } } = await supabase.auth.getSession()
        return {
          authorization: session?.access_token ? `Bearer ${session.access_token}` : '',
        }
      },
    }),
  ],
})
```

### Service Example

```typescript
// lib/services/exam-service.ts
import { trpc } from '@/lib/trpc/client'
import { useExamStore } from '@/stores/exam-store'

export class ExamService {
  // Generate exam with progress tracking
  static async generateExam(config: ExamConfig): Promise<string> {
    const examStore = useExamStore.getState()
    
    try {
      const result = await trpc.exams.generate.mutate(config)
      
      // Poll for generation progress
      const pollProgress = () => {
        return trpc.exams.getGenerationStatus.query(result.examId)
      }
      
      // Return examId when generation complete
      return result.examId
    } catch (error) {
      examStore.setError('Failed to generate exam')
      throw error
    }
  }

  // Auto-save exam answers with local backup
  static async saveAnswer(questionId: string, answer: string): Promise<void> {
    const examStore = useExamStore.getState()
    
    // Immediate local storage backup
    examStore.saveAnswer(questionId, answer)
    
    try {
      // Background sync to server
      await trpc.attempts.submitAnswer.mutate({
        attemptId: examStore.currentAttempt!.id,
        questionId,
        answer,
        timeSpent: examStore.timeSpent[questionId] || 0
      })
    } catch (error) {
      // Queue for retry on connection restoration
      examStore.queueForRetry(questionId, answer)
    }
  }
}
```
