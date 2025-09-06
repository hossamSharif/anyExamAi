export interface EmbeddingBatch {
  batch_id: string;
  chunk_ids: string[];
  embedding_model: string;
  api_cost_cents: number;
  processing_time_ms: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  created_at: Date;
  completed_at?: Date;
  error_message?: string;
  retry_count: number;
}

export interface EmbeddingGenerationRequest {
  chunkIds: string[];
  model: string;
  batchSize: number;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  userId?: string;
  documentId?: string;
}

export interface EmbeddingGenerationResult {
  batchId: string;
  successfulChunks: number;
  failedChunks: number;
  totalCostCents: number;
  processingTimeMs: number;
  embeddings: Array<{
    chunkId: string;
    embedding: number[];
    tokenCount: number;
  }>;
  errors: Array<{
    chunkId: string;
    error: string;
  }>;
}

export interface OpenAIEmbeddingRequest {
  input: string[];
  model: string;
  encoding_format?: 'float' | 'base64';
  dimensions?: number;
  user?: string;
}

export interface OpenAIEmbeddingResponse {
  object: 'list';
  data: Array<{
    object: 'embedding';
    index: number;
    embedding: number[];
  }>;
  model: string;
  usage: {
    prompt_tokens: number;
    total_tokens: number;
  };
}

export interface EmbeddingCostCalculation {
  model: string;
  totalTokens: number;
  costPerThousandTokens: number;
  totalCostCents: number;
  estimatedCostCents: number;
}

export interface BatchProcessingStatus {
  totalBatches: number;
  completedBatches: number;
  failedBatches: number;
  pendingBatches: number;
  estimatedTimeRemaining: number;
  currentBatch?: EmbeddingBatch;
}