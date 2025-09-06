export interface StageTransition {
  from: string;
  to: string;
  timestamp: Date;
  duration_ms: number;
  success: boolean;
  metadata?: Record<string, any>;
}

export interface StageMetrics {
  stage_name: string;
  average_duration_ms: number;
  success_rate: number;
  error_patterns: string[];
  last_updated: Date;
}

export interface ProcessingHistory {
  id: string;
  user_id: string;
  document_id: string;
  total_processing_time_ms: number;
  stage_breakdown: StageMetrics[];
  error_occurrences: number;
  completion_status: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  created_at: Date;
  completed_at: Date | null;
}

export interface StageError {
  stage_name: string;
  error_code: string;
  error_message: string;
  error_context: Record<string, any>;
  timestamp: Date;
  recovery_suggestion?: string;
}

export interface ProgressNotification {
  type: 'STAGE_START' | 'STAGE_PROGRESS' | 'STAGE_COMPLETE' | 'STAGE_ERROR';
  documentId: string;
  stageName: string;
  progress?: number;
  error?: StageError;
  estimatedTimeRemaining?: number;
  message?: string;
}