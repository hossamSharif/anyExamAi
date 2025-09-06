/**
 * Constants for educational content processing and embedding operations
 */

// OpenAI Embeddings Configuration
export const EMBEDDING_CONFIG = {
  MODEL: 'text-embedding-3-small' as const,
  DIMENSIONS: 1536,
  MAX_BATCH_SIZE: 2048,
  RATE_LIMIT_RPM: 3000,
  COST_PER_TOKEN: 0.00002 / 1000, // $0.00002 per 1k tokens
} as const

// Content Processing Configuration  
export const CONTENT_CONFIG = {
  MIN_CHUNK_SIZE: 200,
  MAX_CHUNK_SIZE: 3000,
  MIN_CONTENT_LENGTH: 50,
  MAX_CONTENT_LENGTH: 8000,
  DEFAULT_OVERLAP_SIZE: 150,
  WORDS_PER_MINUTE_READING: 200,
} as const

// Token Estimation Constants
export const TOKEN_CONFIG = {
  WORDS_TO_TOKENS_RATIO: 0.75,
  CHARS_TO_TOKENS_RATIO: 1.3,
} as const

// Database Configuration
export const DATABASE_CONFIG = {
  EMBEDDING_VECTOR_SIZE: 1536,
  BATCH_SIZE: 100,
  HNSW_INDEX_M: 16,
  HNSW_INDEX_EF_CONSTRUCTION: 64,
} as const

// Quality Thresholds
export const QUALITY_THRESHOLDS = {
  MIN_QUALITY_SCORE: 0.5,
  MIN_READABILITY_SCORE: 30,
  MAX_READABILITY_SCORE: 70,
  MIN_SIMILARITY_THRESHOLD: 0.7,
} as const