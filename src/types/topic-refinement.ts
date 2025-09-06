// Topic refinement types for intelligent prompting and subject specificity detection

export type DifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'

export interface CuratedContent {
  id: string
  subject: string
  topic: string
  title: string
  difficulty_level: DifficultyLevel
  content_text: string
  source_attribution?: string
}

// Subject specificity levels
export type SubjectSpecificity = 'GENERAL' | 'SEMI_SPECIFIC' | 'SPECIFIC'

export interface SubjectAnalysis {
  subject: string
  specificity: SubjectSpecificity
  specificityScore: number // 0-1, where 0 is most general, 1 is most specific
  availableTopics: TopicInfo[]
  recommendedRefinement: boolean
}

export interface TopicInfo {
  id: string
  name: string
  subject: string
  contentCount: number
  difficultyDistribution: Record<DifficultyLevel, number>
  popularity?: number
}

// Multi-topic selection types
export interface TopicSelection {
  id: string
  subject: string
  topic: string
  selected: boolean
  contentPreview?: ContentPreview
}

export interface ContentPreview {
  totalItems: number
  estimatedQuestions: number
  difficultyBreakdown: Record<DifficultyLevel, number>
  sampleTitles: string[]
}

// Topic recommendation types
export interface TopicRecommendation {
  topics: string[]
  reason: 'POPULAR_COMBINATION' | 'COURSE_SEQUENCE' | 'DIFFICULTY_PROGRESSION' | 'CONTENT_SIMILARITY'
  confidence: number // 0-1
  description: string
}

export interface PopularCombination {
  topics: string[]
  frequency: number
  averageScore?: number
  description: string
}

// Refinement state management
export interface TopicRefinementState {
  originalSubject: string
  subjectAnalysis: SubjectAnalysis | null
  selectedTopics: TopicSelection[]
  recommendations: TopicRecommendation[]
  popularCombinations: PopularCombination[]
  isRefining: boolean
  hasUnsavedChanges: boolean
}

// API response types
export interface TopicRefinementResponse {
  analysis: SubjectAnalysis
  recommendations: TopicRecommendation[]
  popularCombinations: PopularCombination[]
}

export interface TopicPreviewResponse {
  selectedTopics: string[]
  combinedPreview: ContentPreview
  estimatedExamMetrics: {
    totalQuestions: number
    difficultyDistribution: Record<DifficultyLevel, number>
    estimatedDuration: number // in minutes
  }
  warnings?: string[] // e.g., low content for certain topics
}

// Component props types
export interface TopicRefinementModalProps {
  isOpen: boolean
  onClose: () => void
  subject: string
  onTopicsSelected: (topics: string[]) => void
}

export interface MultiTopicSelectorProps {
  availableTopics: TopicInfo[]
  selectedTopics: string[]
  onSelectionChange: (topics: string[]) => void
  showRecommendations?: boolean
}

export interface SelectedTopicsSummaryProps {
  selectedTopics: TopicSelection[]
  combinedPreview: ContentPreview
  onEdit: () => void
  onProceed: () => void
}