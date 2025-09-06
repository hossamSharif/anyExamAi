// Exam configuration types for curated content exam generation

export type QuestionType = 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'ESSAY'
export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD'

export interface ExamConfiguration {
  questionCount: number
  estimatedDurationMinutes: number
  difficultyDistribution: DifficultyDistribution
  questionTypePreferences: QuestionTypePreferences
  selectedTopics: string[]
}

export interface DifficultyDistribution {
  easy: number // percentage 0-100
  medium: number // percentage 0-100
  hard: number // percentage 0-100
}

export interface QuestionTypePreferences {
  multipleChoice: boolean
  shortAnswer: boolean
  essay: boolean
}

export interface ExamGenerationProgress {
  currentStep: ExamGenerationStep
  stepProgress: number // 0-100 for current step
  overallProgress: number // 0-100 for entire process
  message: string
  canCancel: boolean
}

export type ExamGenerationStep = 
  | 'INITIALIZING'
  | 'SEARCHING_CONTENT'
  | 'GENERATING_QUESTIONS'
  | 'VALIDATING_QUESTIONS'
  | 'STORING_EXAM'
  | 'COMPLETED'
  | 'ERROR'

// Component props types
export interface ExamConfigurationModalProps {
  isOpen: boolean
  onClose: () => void
  selectedTopics: string[]
  onConfigurationComplete: (config: ExamConfiguration) => void
}

export interface ExamGenerationProgressProps {
  isOpen: boolean
  onClose: () => void
  progress: ExamGenerationProgress
  onCancel?: () => void
}

export interface QuestionTypeSelectorProps {
  preferences: QuestionTypePreferences
  onChange: (preferences: QuestionTypePreferences) => void
}

// API types
export interface ExamGenerationRequest {
  configuration: ExamConfiguration
  selectedTopics: string[]
}

export interface ExamGenerationResponse {
  examId: string
  status: 'SUCCESS' | 'ERROR'
  message?: string
}

// Exam metadata for storage
export interface ExamMetadata {
  id: string
  userId: string
  title: string
  contentSource: 'CURATED'
  questionCount: number
  estimatedDurationMinutes: number
  sourceContentIds: string[]
  configuration: ExamConfiguration
  createdAt: Date
}