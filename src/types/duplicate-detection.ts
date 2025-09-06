export interface DuplicateQuestionPair {
  id: string
  question_id_1: string
  question_id_2: string
  similarity_score: number
  detection_method: 'VECTOR_SIMILARITY' | 'MANUAL' | 'AUTOMATED'
  status: 'PENDING' | 'CONFIRMED' | 'DISMISSED'
  reviewed_by?: string
  created_at: Date
  updated_at: Date
  resolved_at?: Date
  
  // Expanded question details
  question_1?: {
    id: string
    question_text: string
    correct_answer: string
    question_type: string
    exam_id: string
  }
  question_2?: {
    id: string
    question_text: string
    correct_answer: string
    question_type: string
    exam_id: string
  }
}

export interface DuplicateDetectionResult {
  total_questions_analyzed: number
  duplicate_pairs_found: number
  high_similarity_pairs: number
  medium_similarity_pairs: number
  low_similarity_pairs: number
  detection_method: string
  analysis_timestamp: Date
  duplicate_pairs: DuplicateQuestionPair[]
}

export interface SimilarityAnalysis {
  text_similarity: number
  answer_similarity: number
  concept_similarity: number
  overall_similarity: number
  similarity_factors: {
    exact_match: boolean
    high_word_overlap: boolean
    similar_concepts: boolean
    same_answer_pattern: boolean
    same_difficulty_level: boolean
  }
}

export interface DuplicateDetectionConfig {
  similarity_threshold: number
  high_threshold: number
  medium_threshold: number
  include_cross_exam: boolean
  ignore_question_types: string[]
  batch_size: number
  use_vector_search: boolean
}

export interface DuplicateManagementAction {
  action: 'MERGE' | 'DELETE' | 'KEEP_BOTH' | 'MARK_REVIEWED'
  primary_question_id?: string
  reason?: string
  reviewer_id: string
}

export interface DuplicateStats {
  total_duplicates: number
  pending_review: number
  confirmed_duplicates: number
  dismissed_duplicates: number
  auto_resolved: number
  by_detection_method: {
    vector_similarity: number
    manual: number
    automated: number
  }
  by_similarity_level: {
    high: number
    medium: number
    low: number
  }
}