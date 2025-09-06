export interface QuestionFeedback {
  id: string
  question_id: string
  user_id: string
  feedback_type: 'ACCURACY' | 'CLARITY' | 'DIFFICULTY' | 'RELEVANCE'
  description: string
  status: 'PENDING' | 'REVIEWED' | 'RESOLVED'
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  created_at: Date
  updated_at: Date
  resolved_at?: Date
  resolver_id?: string
  
  // Extended data
  user_name?: string
  question_text?: string
  resolver_name?: string
  resolution_notes?: string
}

export interface FeedbackSubmissionData {
  question_id: string
  feedback_type: 'ACCURACY' | 'CLARITY' | 'DIFFICULTY' | 'RELEVANCE'
  description: string
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  additional_context?: string
}

export interface FeedbackAnalytics {
  total_feedback: number
  pending_feedback: number
  resolved_feedback: number
  by_type: {
    accuracy: number
    clarity: number
    difficulty: number
    relevance: number
  }
  by_severity: {
    low: number
    medium: number
    high: number
    critical: number
  }
  resolution_time_avg: number // in hours
  most_reported_questions: {
    question_id: string
    question_text: string
    feedback_count: number
    primary_issues: string[]
  }[]
  feedback_trends: {
    date: string
    count: number
    resolved_count: number
  }[]
}

export interface FeedbackResolution {
  feedback_id: string
  resolver_id: string
  resolution_action: 'FIXED' | 'QUESTION_UPDATED' | 'QUESTION_REMOVED' | 'NO_ACTION_NEEDED' | 'DUPLICATE_REPORT'
  resolution_notes: string
  question_updates?: {
    field: string
    old_value: string
    new_value: string
  }[]
}

export interface FeedbackFilter {
  status?: 'PENDING' | 'REVIEWED' | 'RESOLVED'
  feedback_type?: 'ACCURACY' | 'CLARITY' | 'DIFFICULTY' | 'RELEVANCE'
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  date_from?: Date
  date_to?: Date
  question_id?: string
  user_id?: string
}