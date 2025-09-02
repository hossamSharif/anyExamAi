# API Specification

## tRPC Router Definitions

```typescript
import { z } from 'zod';
import { router, protectedProcedure, publicProcedure } from '../trpc';

// Shared schemas for validation
const DocumentUploadSchema = z.object({
  filename: z.string().min(1).max(255),
  fileType: z.enum(['PDF', 'DOCX', 'IMAGE', 'WEB_LINK']),
  fileSize: z.number().positive().max(10 * 1024 * 1024), // 10MB limit
  contentType: z.string(),
});

const ExamGenerationSchema = z.object({
  contentSource: z.enum(['UPLOADED', 'CURATED', 'MIXED']),
  sourceIds: z.array(z.string().uuid()),
  questionCount: z.number().int().min(5).max(50),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'MIXED']).optional(),
  topics: z.array(z.string()).optional(),
});

export const appRouter = router({
  // Authentication & User Management
  auth: router({
    register: publicProcedure
      .input(z.object({
        email: z.string().email(),
        password: z.string().min(8),
        name: z.string().min(1).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Supabase Auth registration with email verification
      }),

    login: publicProcedure
      .input(z.object({
        email: z.string().email(),
        password: z.string().min(1),
      }))
      .mutation(async ({ input, ctx }) => {
        // Session creation and JWT token return
      }),

    profile: protectedProcedure
      .query(async ({ ctx }) => {
        // Return authenticated user profile
      }),

    updateProfile: protectedProcedure
      .input(z.object({
        name: z.string().min(1).optional(),
        preferences: z.record(z.any()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Update user profile data
      }),
  }),

  // Document Upload & Processing
  documents: router({
    upload: protectedProcedure
      .input(DocumentUploadSchema)
      .mutation(async ({ input, ctx }) => {
        // Create document record, return upload URL
        // Returns: { documentId, uploadUrl, processingStatus }
      }),

    list: protectedProcedure
      .input(z.object({
        limit: z.number().int().positive().max(100).default(20),
        offset: z.number().int().nonnegative().default(0),
        status: z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']).optional(),
      }))
      .query(async ({ input, ctx }) => {
        // Paginated user documents with status filtering
      }),

    getById: protectedProcedure
      .input(z.string().uuid())
      .query(async ({ input, ctx }) => {
        // Single document with processing details and content preview
      }),

    getProcessingStatus: protectedProcedure
      .input(z.string().uuid())
      .query(async ({ input, ctx }) => {
        // Real-time processing status and progress percentage
      }),

    delete: protectedProcedure
      .input(z.string().uuid())
      .mutation(async ({ input, ctx }) => {
        // Soft delete document and cleanup associated chunks/embeddings
      }),

    reprocess: protectedProcedure
      .input(z.string().uuid())
      .mutation(async ({ input, ctx }) => {
        // Restart processing for failed or updated documents
      }),
  }),

  // Curated Content & Category Browsing
  content: router({
    getCategories: publicProcedure
      .query(async ({ ctx }) => {
        // Hierarchical subject categories with content counts
      }),

    getSubjects: publicProcedure
      .input(z.object({
        category: z.string().optional(),
        search: z.string().min(1).optional(),
      }))
      .query(async ({ ctx, input }) => {
        // Subject list with topic refinement options
      }),

    getTopics: publicProcedure
      .input(z.object({
        subject: z.string().min(1),
        difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
      }))
      .query(async ({ ctx, input }) => {
        // Available topics within subject with content previews
      }),

    searchContent: publicProcedure
      .input(z.object({
        query: z.string().min(1).max(100),
        subjects: z.array(z.string()).optional(),
        limit: z.number().int().positive().max(50).default(10),
      }))
      .query(async ({ ctx, input }) => {
        // Vector similarity search across curated content
      }),

    getContentPreview: publicProcedure
      .input(z.object({
        subjects: z.array(z.string()),
        topics: z.array(z.string()).optional(),
      }))
      .query(async ({ ctx, input }) => {
        // Content summary and estimated question count
      }),
  }),

  // Exam Generation & Management
  exams: router({
    generate: protectedProcedure
      .input(ExamGenerationSchema)
      .mutation(async ({ input, ctx }) => {
        // Generate exam using Claude API with content chunks
        // Returns: { examId, estimatedDuration, questionCount }
      }),

    list: protectedProcedure
      .input(z.object({
        limit: z.number().int().positive().max(50).default(20),
        offset: z.number().int().nonnegative().default(0),
        contentSource: z.enum(['UPLOADED', 'CURATED', 'MIXED']).optional(),
      }))
      .query(async ({ ctx, input }) => {
        // User's exam history with metadata
      }),

    getById: protectedProcedure
      .input(z.string().uuid())
      .query(async ({ ctx, input }) => {
        // Full exam with questions for taking
      }),

    getQuestions: protectedProcedure
      .input(z.object({
        examId: z.string().uuid(),
        includeAnswers: z.boolean().default(false),
      }))
      .query(async ({ ctx, input }) => {
        // Exam questions with optional answers for review
      }),

    delete: protectedProcedure
      .input(z.string().uuid())
      .mutation(async ({ ctx, input }) => {
        // Remove exam and associated attempts
      }),

    getGenerationStatus: protectedProcedure
      .input(z.string().uuid())
      .query(async ({ ctx, input }) => {
        // Real-time exam generation progress
      }),
  }),

  // Exam Taking & Attempts
  attempts: router({
    start: protectedProcedure
      .input(z.string().uuid()) // examId
      .mutation(async ({ input, ctx }) => {
        // Create new exam attempt session
        // Returns: { attemptId, questions, timeLimit }
      }),

    submitAnswer: protectedProcedure
      .input(z.object({
        attemptId: z.string().uuid(),
        questionId: z.string().uuid(),
        answer: z.string().min(1),
        timeSpent: z.number().int().nonnegative(),
      }))
      .mutation(async ({ ctx, input }) => {
        // Save individual answer with auto-evaluation
      }),

    getProgress: protectedProcedure
      .input(z.string().uuid()) // attemptId
      .query(async ({ ctx, input }) => {
        // Current attempt progress and saved answers
      }),

    complete: protectedProcedure
      .input(z.object({
        attemptId: z.string().uuid(),
        finalAnswers: z.array(z.object({
          questionId: z.string().uuid(),
          answer: z.string(),
        })).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        // Finalize attempt, calculate score, return results
      }),

    getResults: protectedProcedure
      .input(z.string().uuid()) // attemptId
      .query(async ({ ctx, input }) => {
        // Detailed results with performance analysis
      }),

    list: protectedProcedure
      .input(z.object({
        examId: z.string().uuid().optional(),
        limit: z.number().int().positive().max(50).default(20),
        offset: z.number().int().nonnegative().default(0),
      }))
      .query(async ({ ctx, input }) => {
        // User's attempt history with scores
      }),
  }),

  // Analytics & Performance
  analytics: router({
    getPerformanceStats: protectedProcedure
      .input(z.object({
        timeframe: z.enum(['week', 'month', 'year']).default('month'),
        subject: z.string().optional(),
      }))
      .query(async ({ ctx, input }) => {
        // Performance trends and improvement metrics
      }),

    getSubjectBreakdown: protectedProcedure
      .query(async ({ ctx }) => {
        // Performance by subject and topic areas
      }),

    getStudyStreak: protectedProcedure
      .query(async ({ ctx }) => {
        // Current study streak and achievement badges
      }),
  }),

  // System Health & Monitoring
  system: router({
    health: publicProcedure
      .query(async ({ ctx }) => {
        // Database connectivity, API status, processing queue health
      }),

    getProcessingQueue: protectedProcedure // Admin only
      .query(async ({ ctx }) => {
        // Background job status for monitoring
      }),
  }),
});

export type AppRouter = typeof appRouter;
```
