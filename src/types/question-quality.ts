export interface QuestionQualityMetrics {
  id: string
  question_id: string
  overall_score: number
  confidence_score: number
  accuracy_score: number
  clarity_score: number
  relevance_score: number
  difficulty_alignment: number
  educational_value: number
  
  // Individual metric details
  quality_factors: {
    question_length: number
    explanation_quality: number
    answer_clarity: number
    distractor_quality: number // For multiple choice
    concept_coverage: number
    content_alignment: number
  }
  
  // AI assessment results
  ai_assessment: {
    confidence_level: 'HIGH' | 'MEDIUM' | 'LOW'
    accuracy_verified: boolean
    clarity_issues: string[]
    improvement_suggestions: string[]
    flagged_content: string[]
  }
  
  // Historical tracking
  generated_at: Date
  last_assessed: Date
  assessment_version: string
}

export interface QualityThresholds {
  minimum_overall: number
  minimum_confidence: number
  minimum_accuracy: number
  minimum_clarity: number
  minimum_relevance: number
  auto_reject_threshold: number
  auto_approve_threshold: number
}

export interface QualityAssessmentRequest {
  question_id: string
  force_reassessment?: boolean
  include_ai_feedback?: boolean
  assessment_criteria?: ('ACCURACY' | 'CLARITY' | 'RELEVANCE' | 'EDUCATIONAL_VALUE')[]
}

export interface QualityTrendData {
  period: string
  average_score: number
  question_count: number
  high_quality_count: number
  low_quality_count: number
  rejection_rate: number
  improvement_rate: number
}

export interface QualityReport {
  summary: {
    total_questions: number
    average_quality: number
    high_quality_percentage: number
    low_quality_percentage: number
    trend_direction: 'IMPROVING' | 'DECLINING' | 'STABLE'
  }
  metrics_breakdown: {
    accuracy_avg: number
    clarity_avg: number
    relevance_avg: number
    confidence_avg: number
  }
  problematic_content: {
    subject: string
    topic: string
    question_count: number
    average_score: number
    common_issues: string[]
  }[]
  trends: QualityTrendData[]
}