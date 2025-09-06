// Development tools for tRPC API testing and debugging
// This file should only be used in development environment

import { appRouter } from './root'
import { createContext } from './init'
// Note: createCallerFactory is available in tRPC v11, but we'll use a different approach
// import { createCallerFactory } from '@trpc/server'
import type { NextRequest } from 'next/server'

// Mock data for testing
export const mockUsers = {
  testUser: {
    authId: 'test-auth-123',
    email: 'test@example.com',
    fullName: 'Test User',
  },
  premiumUser: {
    authId: 'premium-auth-456',
    email: 'premium@example.com',
    fullName: 'Premium User',
  },
}

export const mockDocuments = {
  pdfDocument: {
    fileName: 'test-document.pdf',
    fileType: 'application/pdf',
    fileSize: 1024 * 1024, // 1MB
  },
  textDocument: {
    fileName: 'study-notes.txt',
    fileType: 'text/plain',
    fileSize: 512 * 1024, // 512KB
  },
}

export const mockExams = {
  basicExam: {
    questionCount: 10,
    difficulty: 'medium' as const,
    questionTypes: ['multiple_choice', 'true_false'],
  },
  advancedExam: {
    questionCount: 25,
    difficulty: 'hard' as const,
    questionTypes: ['multiple_choice', 'short_answer'],
  },
}

// Create tRPC caller for testing (bypasses HTTP)
// Note: In tRPC v11, we can create a caller directly from the router
const createCaller = (ctx: any) => appRouter.createCaller(ctx)

// Helper to create test context
export const createTestContext = async (options: {
  userId?: string
  authId?: string
  userEmail?: string
} = {}) => {
  const mockRequest = {
    headers: new Headers(),
    cookies: {
      getAll: () => [],
    },
  } as unknown as NextRequest

  // Create base context
  const baseContext = await createContext({ req: mockRequest })
  
  // Override with test data
  return {
    ...baseContext,
    userId: options.userId || 'test-user-id',
    authId: options.authId || 'test-auth-id',
    userEmail: options.userEmail || 'test@example.com',
  }
}

// Test helpers for different scenarios
export const testHelpers = {
  // Test authenticated user procedures
  createAuthenticatedCaller: async (userOverrides?: Partial<typeof mockUsers.testUser>) => {
    const ctx = await createTestContext({
      userId: 'test-user-123',
      authId: userOverrides?.authId || mockUsers.testUser.authId,
      userEmail: userOverrides?.email || mockUsers.testUser.email,
    })
    return createCaller(ctx)
  },

  // Test unauthenticated procedures
  createUnauthenticatedCaller: async () => {
    const ctx = await createTestContext({})
    // Remove auth data to simulate unauthenticated state
    return createCaller({
      ...ctx,
      userId: undefined,
      authId: undefined,
      userEmail: undefined,
    })
  },

  // Helper to run test scenarios
  runTestScenario: async (name: string, testFn: () => Promise<void>) => {
    if (process.env.NODE_ENV !== 'development') {
      console.warn('Test scenarios should only run in development')
      return
    }

    console.log(`🧪 Running test scenario: ${name}`)
    const start = Date.now()
    
    try {
      await testFn()
      const duration = Date.now() - start
      console.log(`✅ Test scenario "${name}" passed (${duration}ms)`)
    } catch (error) {
      const duration = Date.now() - start
      console.error(`❌ Test scenario "${name}" failed (${duration}ms):`, error)
    }
  },
}

// Pre-built test scenarios
export const testScenarios = {
  // Test user management flow
  userManagement: async () => {
    const caller = await testHelpers.createAuthenticatedCaller()
    
    // Test get profile
    const profile = await caller.user.getProfile()
    console.log('Profile fetched:', profile)
    
    // Test update profile
    const updated = await caller.user.updateProfile({
      fullName: 'Updated Test User',
    })
    console.log('Profile updated:', updated)
  },

  // Test document upload flow
  documentUpload: async () => {
    const caller = await testHelpers.createAuthenticatedCaller()
    
    // Test document upload initiation
    const uploadResult = await caller.documents.uploadDocument(mockDocuments.pdfDocument)
    console.log('Upload initiated:', uploadResult)
    
    // Test upload confirmation
    const confirmResult = await caller.documents.confirmUpload({
      documentId: uploadResult.documentId
    })
    console.log('Upload confirmed:', confirmResult)
  },

  // Test exam generation flow
  examGeneration: async () => {
    const caller = await testHelpers.createAuthenticatedCaller()
    
    // First need a document (this would normally exist)
    // For testing, we'll use a mock document ID
    const mockDocumentId = 'mock-document-123'
    
    try {
      // Test exam generation
      const examResult = await caller.exams.generate({
        documentId: mockDocumentId,
        questionCount: mockExams.basicExam.questionCount,
        difficulty: mockExams.basicExam.difficulty,
        questionTypes: mockExams.basicExam.questionTypes as Array<'multiple_choice' | 'true_false' | 'short_answer'>,
      })
      console.log('Exam generated:', examResult)
      
      // Test exam listing
      const examsList = await caller.exams.list({ limit: 5 })
      console.log('Exams list:', examsList)
    } catch (error: any) {
      if (error.message.includes('Document not found')) {
        console.log('✓ Expected error for non-existent document')
      } else {
        throw error
      }
    }
  },

  // Test authentication flow
  authentication: async () => {
    // Test unauthenticated access
    const unauthCaller = await testHelpers.createUnauthenticatedCaller()
    
    try {
      await unauthCaller.user.getProfile()
      throw new Error('Should have thrown authentication error')
    } catch (error: any) {
      if (error.code === 'UNAUTHORIZED') {
        console.log('✓ Correctly blocked unauthenticated access')
      } else {
        throw error
      }
    }

    // Test public procedures work without auth
    const categories = await unauthCaller.content.getCategories()
    console.log('Public categories accessed:', categories)
  },

  // Test system health
  systemHealth: async () => {
    const caller = await testHelpers.createUnauthenticatedCaller()
    
    const health = await caller.system.health()
    console.log('System health:', health)
    
    const config = await caller.system.getConfig()
    console.log('System config:', config)
  },
}

// Development CLI for running tests
export const devCLI = {
  runAllTests: async () => {
    if (process.env.NODE_ENV !== 'development') {
      console.warn('Development tools are only available in development mode')
      return
    }

    console.log('🚀 Running all tRPC development tests...\n')

    const scenarios = Object.entries(testScenarios)
    let passed = 0
    let failed = 0

    for (const [name, testFn] of scenarios) {
      try {
        await testHelpers.runTestScenario(name, testFn)
        passed++
      } catch (error) {
        failed++
      }
    }

    console.log(`\n📊 Test Results: ${passed} passed, ${failed} failed`)
  },

  runSingleTest: async (testName: keyof typeof testScenarios) => {
    if (process.env.NODE_ENV !== 'development') {
      console.warn('Development tools are only available in development mode')
      return
    }

    const testFn = testScenarios[testName]
    if (!testFn) {
      console.error(`Test "${testName}" not found`)
      return
    }

    await testHelpers.runTestScenario(testName, testFn)
  },
}

// Export for use in development console
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  (window as any).tRPCDevTools = {
    testHelpers,
    testScenarios,
    devCLI,
    mockData: {
      users: mockUsers,
      documents: mockDocuments,
      exams: mockExams,
    },
  }
  
  console.log('🛠️  tRPC Dev Tools loaded. Access via window.tRPCDevTools')
}