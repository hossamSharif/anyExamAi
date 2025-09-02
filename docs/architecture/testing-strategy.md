# Testing Strategy

## Testing Pyramid

```
        E2E Tests
       /        \
   Integration Tests
  /            \
Frontend Unit  Backend Unit
```

## Test Organization

### Frontend Tests

```
apps/web/tests/
├── unit/                    # Component and utility tests
│   ├── components/
│   ├── hooks/
│   └── utils/
├── integration/             # API integration tests
│   ├── trpc/
│   └── auth/
└── e2e/                     # End-to-end user flows
    ├── upload-workflow.spec.ts
    ├── exam-taking.spec.ts
    └── curated-content.spec.ts
```

### Backend Tests

```
apps/api/tests/
├── unit/                    # Service and utility tests
│   ├── services/
│   ├── utils/
│   └── workers/
├── integration/             # Database and API tests
│   ├── trpc/
│   ├── database/
│   └── external-apis/
└── load/                    # Performance tests
    ├── vector-search.spec.ts
    └── concurrent-users.spec.ts
```

## Test Examples

### Frontend Component Test

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ExamComponent } from '@/components/exam/ExamComponent'
import { trpc } from '@/lib/trpc/client'
import { vi } from 'vitest'

// Mock tRPC
vi.mock('@/lib/trpc/client')

describe('ExamComponent', () => {
  beforeEach(() => {
    vi.mocked(trpc.exams.getById.useQuery).mockReturnValue({
      data: mockExam,
      isLoading: false,
      error: null,
    })
  })

  it('should render exam questions correctly', async () => {
    render(<ExamComponent examId="test-exam-id" />)
    
    expect(screen.getByText('Sample Question 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit Answer' })).toBeInTheDocument()
  })

  it('should submit answers and navigate to next question', async () => {
    const mockSubmit = vi.fn()
    vi.mocked(trpc.attempts.submitAnswer.useMutation).mockReturnValue({
      mutate: mockSubmit,
      isLoading: false,
    })

    render(<ExamComponent examId="test-exam-id" />)
    
    fireEvent.click(screen.getByText('Option A'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit Answer' }))
    
    await waitFor(() => {
      expect(mockSubmit).toHaveBeenCalledWith({
        attemptId: expect.any(String),
        questionId: expect.any(String),
        answer: 'Option A',
        timeSpent: expect.any(Number),
      })
    })
  })
})
```

### Backend API Test

```typescript
import { createTRPCMsw } from 'msw-trpc'
import { appRouter } from '@/server/api/root'
import { db } from '@/server/lib/db'
import { describe, it, expect, beforeEach } from 'vitest'

describe('Documents Router', () => {
  beforeEach(async () => {
    await db.user.create({
      data: {
        id: 'test-user-id',
        authId: 'test-auth-id',
        email: 'test@example.com',
      }
    })
  })

  it('should create document record on upload', async () => {
    const caller = appRouter.createCaller({
      session: { userId: 'test-user-id', authId: 'test-auth-id' },
      db,
    })

    const result = await caller.documents.upload({
      filename: 'test.pdf',
      fileType: 'PDF',
      fileSize: 1024 * 1024, // 1MB
    })

    expect(result.documentId).toBeDefined()
    expect(result.uploadUrl).toContain('supabase.co')
    expect(result.processingStatus).toBe('PENDING')

    // Verify database record
    const document = await db.document.findUnique({
      where: { id: result.documentId }
    })
    expect(document?.filename).toBe('test.pdf')
    expect(document?.userId).toBe('test-user-id')
  })

  it('should reject files larger than 10MB', async () => {
    const caller = appRouter.createCaller({
      session: { userId: 'test-user-id', authId: 'test-auth-id' },
      db,
    })

    await expect(
      caller.documents.upload({
        filename: 'large.pdf',
        fileType: 'PDF',
        fileSize: 15 * 1024 * 1024, // 15MB
      })
    ).rejects.toThrow('File size exceeds limit')
  })
})
```

### E2E Test

```typescript
import { test, expect } from '@playwright/test'

test.describe('Exam Taking Workflow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as test user
    await page.goto('/login')
    await page.fill('[data-testid="email"]', 'test@example.com')
    await page.fill('[data-testid="password"]', 'testpassword')
    await page.click('[data-testid="login-button"]')
    
    await expect(page).toHaveURL('/dashboard')
  })

  test('should complete full exam workflow', async ({ page }) => {
    // Navigate to curated content
    await page.click('[data-testid="browse-content"]')
    await page.click('[data-testid="subject-mathematics"]')
    await page.click('[data-testid="topic-calculus-i"]')
    
    // Generate exam
    await page.click('[data-testid="generate-exam"]')
    await page.fill('[data-testid="question-count"]', '10')
    await page.click('[data-testid="start-generation"]')
    
    // Wait for exam generation
    await expect(page.locator('[data-testid="generation-complete"]')).toBeVisible({
      timeout: 30000
    })
    
    // Start exam
    await page.click('[data-testid="start-exam"]')
    
    // Answer first question
    await page.click('[data-testid="answer-option-a"]')
    await page.click('[data-testid="submit-answer"]')
    
    // Verify immediate feedback
    await expect(page.locator('[data-testid="answer-feedback"]')).toBeVisible()
    
    // Complete exam (simplified - would loop through all questions)
    await page.click('[data-testid="complete-exam"]')
    
    // Verify results page
    await expect(page).toHaveURL(/\/exam\/.*\/results/)
    await expect(page.locator('[data-testid="final-score"]')).toBeVisible()
  })

  test('should handle network interruption gracefully', async ({ page, context }) => {
    // Start exam
    await page.goto('/exam/test-exam-id')
    await page.click('[data-testid="answer-option-a"]')
    
    // Simulate network failure
    await context.setOffline(true)
    await page.click('[data-testid="submit-answer"]')
    
    // Verify local storage backup
    const localStorage = await page.evaluate(() => window.localStorage.getItem('exam-progress'))
    expect(localStorage).toContain('option-a')
    
    // Restore network and verify sync
    await context.setOffline(false)
    await page.reload()
    
    // Answer should be restored from local storage
    await expect(page.locator('[data-testid="answer-option-a"][checked]')).toBeVisible()
  })
})
```
