import { describe, it, expect, beforeEach, vi } from 'vitest'

// Create proper mock functions up front
const mockPrismaCreate = vi.fn()
const mockPrismaFindFirst = vi.fn()
const mockPrismaUpdate = vi.fn()

const mockCreateSignedUploadUrl = vi.fn()
const mockStorageList = vi.fn()

// Mock dependencies with proper factory functions
vi.mock('@/lib/config', () => ({
  config: {
    supabase: {
      url: 'http://localhost:54321',
      anonKey: 'test-anon-key',
      serviceRoleKey: 'test-service-key',
    },
  },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    documents: {
      create: mockPrismaCreate,
      findFirst: mockPrismaFindFirst,
      update: mockPrismaUpdate,
    },
  },
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        createSignedUploadUrl: mockCreateSignedUploadUrl,
        list: mockStorageList,
      }),
    },
  }),
}))

vi.mock('@/lib/file-validation', () => ({
  getFileTypeCategory: () => 'PDF',
}))

// Import after mocks are set up
const { router } = await import('@/lib/trpc/init')
const { documentsRouter } = await import('@/lib/trpc/routers/documents')

// Create test router
const appRouter = router({
  documents: documentsRouter,
})

interface Context {
  req: Record<string, unknown>
  userId?: string
  authId?: string
  userEmail?: string
}

// Helper to create authenticated context
const createAuthContext = (userId = 'test-user-id'): Context => ({
  req: {},
  userId,
  authId: 'test-auth-id',
  userEmail: 'test@example.com',
})

// Helper to create unauthenticated context
const createUnauthContext = (): Context => ({
  req: {},
})

describe('documents tRPC router integration tests', () => {
  let caller: ReturnType<typeof appRouter.createCaller>

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks()
    
    // Setup default successful mocks
    mockCreateSignedUploadUrl.mockResolvedValue({
      data: {
        signedUrl: 'https://example.com/signed-url',
        token: 'test-token',
      },
      error: null,
    })

    mockPrismaCreate.mockResolvedValue({
      id: 'test-document-id',
      user_id: 'test-user-id',
      filename: 'test.pdf',
      file_type: 'PDF',
      storage_path: 'documents/test-user-id/123456789-test.pdf',
      file_size_mb: 1.5,
      processing_status: 'PENDING',
      content_chunks: 0,
    })

    mockStorageList.mockResolvedValue({
      data: [{ name: '123456789-test.pdf' }],
      error: null,
    })

    mockPrismaFindFirst.mockResolvedValue({
      id: 'test-document-id',
      user_id: 'test-user-id',
      storage_path: 'documents/test-user-id/123456789-test.pdf',
      processing_status: 'PENDING',
      filename: 'test.pdf',
      file_type: 'PDF',
      file_size_mb: 1.5,
      content_chunks: 0,
      processing_started_at: null,
      processing_completed_at: null,
      error_message: null,
    })

    mockPrismaUpdate.mockResolvedValue({
      id: 'test-document-id',
      processing_status: 'PROCESSING',
      processing_started_at: new Date(),
    })
  })

  describe('uploadDocument', () => {
    it('should successfully initiate document upload for authenticated user', async () => {
      caller = appRouter.createCaller(createAuthContext())
      
      const result = await caller.documents.uploadDocument({
        fileName: 'test.pdf',
        fileType: 'application/pdf',
        fileSize: 1572864, // 1.5MB
      })

      expect(result).toEqual({
        documentId: 'test-document-id',
        uploadUrl: 'https://example.com/signed-url',
        token: 'test-token',
        path: expect.stringContaining('documents/test-user-id/'),
      })

      expect(mockPrismaCreate).toHaveBeenCalledWith({
        data: {
          user_id: 'test-user-id',
          filename: 'test.pdf',
          file_type: 'PDF',
          storage_path: expect.stringContaining('documents/test-user-id/'),
          file_size_mb: 1.5,
          processing_status: 'PENDING',
          content_chunks: 0,
        },
      })

      expect(mockCreateSignedUploadUrl).toHaveBeenCalledWith(
        expect.stringContaining('documents/test-user-id/')
      )
    })

    it('should reject unauthenticated requests', async () => {
      caller = appRouter.createCaller(createUnauthContext())
      
      await expect(
        caller.documents.uploadDocument({
          fileName: 'test.pdf',
          fileType: 'application/pdf',
          fileSize: 1572864,
        })
      ).rejects.toThrow('You must be logged in')
    })

    it('should sanitize file names properly', async () => {
      caller = appRouter.createCaller(createAuthContext())
      
      await caller.documents.uploadDocument({
        fileName: 'my special file!@#$%^&*()+=[]{}|\\:;"<>?,/test.pdf',
        fileType: 'application/pdf',
        fileSize: 1572864,
      })

      expect(mockCreateSignedUploadUrl).toHaveBeenCalledWith(
        expect.stringMatching(/documents\/test-user-id\/\d+-my_special_file_.*test\.pdf/)
      )
    })
  })

  describe('confirmUpload', () => {
    it('should successfully confirm upload for valid document', async () => {
      caller = appRouter.createCaller(createAuthContext())
      
      const result = await caller.documents.confirmUpload({
        documentId: 'test-document-id',
      })

      expect(result).toEqual({
        document: {
          id: 'test-document-id',
          processing_status: 'PROCESSING',
          processing_started_at: expect.any(Date),
        },
        message: 'Upload confirmed successfully',
      })

      expect(mockPrismaFindFirst).toHaveBeenCalledWith({
        where: {
          id: 'test-document-id',
          user_id: 'test-user-id',
        },
      })

      expect(mockStorageList).toHaveBeenCalled()
      expect(mockPrismaUpdate).toHaveBeenCalled()
    })

    it('should reject requests for non-existent documents', async () => {
      mockPrismaFindFirst.mockResolvedValue(null)
      
      caller = appRouter.createCaller(createAuthContext())
      
      await expect(
        caller.documents.confirmUpload({
          documentId: 'non-existent-id',
        })
      ).rejects.toThrow('Failed to confirm upload')
    })
  })

  describe('getProcessingStatus', () => {
    it('should return processing status for valid document', async () => {
      const mockDocument = {
        id: 'test-document-id',
        filename: 'test.pdf',
        file_type: 'PDF',
        processing_status: 'PROCESSING',
        file_size_mb: 1.5,
        content_chunks: 5,
        processing_started_at: new Date('2025-01-01'),
        processing_completed_at: null,
        error_message: null,
      }
      
      mockPrismaFindFirst.mockResolvedValue(mockDocument)
      
      caller = appRouter.createCaller(createAuthContext())
      
      const result = await caller.documents.getProcessingStatus({
        documentId: 'test-document-id',
      })

      expect(result).toEqual({
        id: 'test-document-id',
        filename: 'test.pdf',
        fileType: 'PDF',
        processingStatus: 'PROCESSING',
        fileSizeMb: 1.5,
        contentChunks: 5,
        processingStartedAt: new Date('2025-01-01'),
        processingCompletedAt: null,
        errorMessage: null,
      })
    })

    it('should reject unauthenticated requests', async () => {
      caller = appRouter.createCaller(createUnauthContext())
      
      await expect(
        caller.documents.getProcessingStatus({
          documentId: 'test-document-id',
        })
      ).rejects.toThrow('You must be logged in')
    })

    it('should reject requests for non-existent documents', async () => {
      mockPrismaFindFirst.mockResolvedValue(null)
      
      caller = appRouter.createCaller(createAuthContext())
      
      await expect(
        caller.documents.getProcessingStatus({
          documentId: 'non-existent-id',
        })
      ).rejects.toThrow('Failed to get processing status')
    })
  })
})