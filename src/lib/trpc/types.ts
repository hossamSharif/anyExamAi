// Type exports for tRPC API
import type { AppRouter } from './root'
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server'

// Infer types from router
export type RouterInputs = inferRouterInputs<AppRouter>
export type RouterOutputs = inferRouterOutputs<AppRouter>

// Specific procedure types for common use cases
export type UserProfile = RouterOutputs['user']['getProfile']
export type DocumentUpload = RouterOutputs['documents']['uploadDocument']
export type DocumentStatus = RouterOutputs['documents']['getProcessingStatus']
export type ExamGeneration = RouterOutputs['exams']['generate']
export type ExamDetails = RouterOutputs['exams']['getById']
export type ExamAttempt = RouterOutputs['attempts']['start']
export type AttemptResults = RouterOutputs['attempts']['getResults']
export type PerformanceStats = RouterOutputs['analytics']['getPerformanceStats']
export type SystemHealth = RouterOutputs['system']['health']

// Input types for mutations
export type CreateProfileInput = RouterInputs['user']['createProfile']
export type UpdateProfileInput = RouterInputs['user']['updateProfile']
export type UploadDocumentInput = RouterInputs['documents']['uploadDocument']
export type GenerateExamInput = RouterInputs['exams']['generate']
export type StartAttemptInput = RouterInputs['attempts']['start']
export type SubmitAnswerInput = RouterInputs['attempts']['submitAnswer']

// Utility types for frontend components
export type Document = {
  id: string
  filename: string
  fileType: string
  processingStatus: string
  fileSizeMb: number | null
  contentChunks: number | null
  processingStartedAt: Date | null
  processingCompletedAt: Date | null
  errorMessage: string | null
}

export type Exam = {
  id: string
  questionCount: number
  difficulty: string
  status: string
  createdAt: Date
  sourceDocument: {
    filename?: string
    fileType?: string
  }
}

export type Question = {
  id: string
  questionText: string
  questionType: string
  options: any // JSON field
  correctAnswer?: string
  explanation?: string
  difficulty?: string
}

export type ExamAttemptWithResults = {
  id: string
  status: string
  scorePercentage: number | null
  startedAt: Date
  completedAt: Date | null
  exam: {
    questionCount: number
    difficulty: string
    sourceDocument?: string
  }
}

export type QuestionResult = {
  id: string
  questionText: string
  questionType: string
  options: any
  userAnswer: string | null
  correctAnswer: string
  isCorrect: boolean
  explanation: string | null
  difficulty: string | null
}

// Error types for better error handling
export type TRPCErrorCode = 
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_SUPPORTED'
  | 'TIMEOUT'
  | 'CONFLICT'
  | 'PRECONDITION_FAILED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNPROCESSABLE_CONTENT'
  | 'TOO_MANY_REQUESTS'
  | 'CLIENT_CLOSED_REQUEST'
  | 'INTERNAL_SERVER_ERROR'
  | 'NOT_IMPLEMENTED'
  | 'BAD_GATEWAY'
  | 'SERVICE_UNAVAILABLE'
  | 'GATEWAY_TIMEOUT'

export type TRPCErrorInfo = {
  code: TRPCErrorCode
  message: string
  data?: any
}

// Pagination types
export type PaginatedRequest = {
  limit: number
  offset: number
}

export type PaginatedResponse<T> = {
  items: T[]
  total: number
  hasMore: boolean
}

// Analytics types
export type DifficultyBreakdown = Record<string, {
  count: number
  averageScore: number
}>

export type ScoreHistory = {
  date: Date | null
  score: number
  difficulty: string
}[]

export type StudyStreak = {
  currentStreak: number
  longestStreak: number
  lastStudyDate: Date | null
  streakMilestones: {
    days: number
    title: string
    achieved: boolean
  }[]
}

export type TopicPerformance = {
  topic: string
  attempts: number
  averageScore: number
  bestScore: number
  documentsCount: number
  performance: 'excellent' | 'good' | 'fair' | 'needs-improvement'
}[]

// System types
export type SystemStats = {
  userStats: {
    totalDocuments: number
    totalExams: number
    totalAttempts: number
    recentActivity: {
      date: Date | null
      score: number | null
    }[]
  }
  systemStats: {
    totalUsers: number
    systemUptime: number
    timestamp: string
  }
}

export type QueueStatus = {
  queueStatus: {
    pending: number
    processing: number
    completed: number
    failed: number
  }
  recentProcessing: {
    id: string
    filename: string
    status: string
    startedAt: Date | null
    completedAt: Date | null
    errorMessage: string | null
    duration: number | null
  }[]
}

// Feature flags and configuration
export type AppConfig = {
  features: {
    fileUpload: boolean
    examGeneration: boolean
    analytics: boolean
    multipleChoice: boolean
    trueFalse: boolean
    shortAnswer: boolean
  }
  limits: {
    maxFileSize: number
    maxFilesPerUser: number
    maxExamsPerDocument: number
    maxQuestionsPerExam: number
  }
  supportedFileTypes: string[]
  version: string
  environment: string
}

// Subscription and user tiers
export type SubscriptionTier = 'free' | 'premium'

export type UserTier = {
  name: SubscriptionTier
  limits: {
    documentsPerMonth: number
    examsPerDocument: number
    questionsPerExam: number
    storageGB: number
  }
  features: {
    advancedAnalytics: boolean
    priorityProcessing: boolean
    customQuestionTypes: boolean
    bulkOperations: boolean
  }
}