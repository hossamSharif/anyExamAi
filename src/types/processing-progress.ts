export interface ProcessingStage {
  stage_name: string;
  stage_order: number;
  progress_percent: number;
  started_at: Date;
  completed_at: Date | null;
  error_message: string | null;
  stage_metadata: Record<string, any>;
  estimated_duration_seconds: number;
}

export interface ProcessingProgress {
  document_id: string;
  current_stage: string;
  overall_progress_percent: number;
  stages: ProcessingStage[];
  estimated_completion_time: Date | null;
  processing_errors: string[];
  can_cancel: boolean;
  user_id: string;
}

export interface ProcessingStageUpdate {
  documentId: string;
  stageName: string;
  progressPercent: number;
  stageMetadata?: Record<string, any>;
  errorMessage?: string;
}

export interface ProcessingCancellation {
  documentId: string;
  userId: string;
  reason?: string;
  timestamp: Date;
}

export type ProcessingStageType = 'PARSING' | 'EMBEDDING' | 'ANALYSIS' | 'COMPLETED';

export interface StageConfiguration {
  name: ProcessingStageType;
  order: number;
  estimatedWeight: number; // Percentage of total processing time
  description: string;
}

export const DEFAULT_STAGE_CONFIG: StageConfiguration[] = [
  {
    name: 'PARSING',
    order: 1,
    estimatedWeight: 40,
    description: 'Extracting text content from document'
  },
  {
    name: 'EMBEDDING',
    order: 2,
    estimatedWeight: 45,
    description: 'Generating semantic embeddings'
  },
  {
    name: 'ANALYSIS',
    order: 3,
    estimatedWeight: 15,
    description: 'Analyzing content quality and structure'
  }
];