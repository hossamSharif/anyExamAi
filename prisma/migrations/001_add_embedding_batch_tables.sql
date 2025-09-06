-- Add embedding batch and quality metrics tables for Story 3.4

-- Extend content_chunks table with new fields for Story 3.4
ALTER TABLE content_chunks 
ADD COLUMN quality_score DECIMAL(3,2),
ADD COLUMN chunk_metadata JSONB DEFAULT '{}',
ADD COLUMN deduplication_hash VARCHAR(64),
ADD COLUMN processing_time_ms INTEGER,
ADD COLUMN batch_id UUID;

-- Create embedding_batches table
CREATE TABLE embedding_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id VARCHAR(255) UNIQUE NOT NULL,
  chunk_ids UUID[] NOT NULL,
  embedding_model VARCHAR(100) NOT NULL,
  api_cost_cents INTEGER NOT NULL DEFAULT 0,
  processing_time_ms INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, PROCESSING, COMPLETED, FAILED
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0
);

-- Create content_quality_metrics table
CREATE TABLE content_quality_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chunk_id UUID NOT NULL REFERENCES content_chunks(id) ON DELETE CASCADE,
  text_length INTEGER NOT NULL,
  information_density DECIMAL(4,3) NOT NULL,
  content_type VARCHAR(20) NOT NULL, -- HEADER, BODY, METADATA, NOISE
  quality_score DECIMAL(4,3) NOT NULL,
  filter_reasons TEXT[] DEFAULT ARRAY[]::TEXT[],
  coherence_score DECIMAL(4,3),
  educational_value DECIMAL(4,3),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(chunk_id)
);

-- Add indexes for performance
CREATE INDEX idx_content_chunks_quality_score ON content_chunks(quality_score);
CREATE INDEX idx_content_chunks_deduplication_hash ON content_chunks(deduplication_hash);
CREATE INDEX idx_content_chunks_batch_id ON content_chunks(batch_id);

CREATE INDEX idx_embedding_batches_status ON embedding_batches(status);
CREATE INDEX idx_embedding_batches_created_at ON embedding_batches(created_at);
CREATE INDEX idx_embedding_batches_batch_id ON embedding_batches(batch_id);

CREATE INDEX idx_content_quality_metrics_chunk_id ON content_quality_metrics(chunk_id);
CREATE INDEX idx_content_quality_metrics_content_type ON content_quality_metrics(content_type);
CREATE INDEX idx_content_quality_metrics_quality_score ON content_quality_metrics(quality_score);

-- Create HNSW index for vector similarity search (if not already exists)
-- Note: This assumes pgvector extension is already installed
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_content_chunks_embedding_hnsw') THEN
        CREATE INDEX idx_content_chunks_embedding_hnsw ON content_chunks 
        USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON TABLE embedding_batches IS 'Tracks OpenAI embedding generation batches with cost and performance metrics';
COMMENT ON TABLE content_quality_metrics IS 'Stores quality assessment metrics for content chunks';
COMMENT ON COLUMN content_chunks.quality_score IS 'Overall quality score for the chunk (0.0 to 1.0)';
COMMENT ON COLUMN content_chunks.chunk_metadata IS 'JSON metadata including headers, formatting, position info';
COMMENT ON COLUMN content_chunks.deduplication_hash IS 'Hash for identifying duplicate content';
COMMENT ON COLUMN content_chunks.processing_time_ms IS 'Time taken to process this chunk in milliseconds';
COMMENT ON COLUMN content_chunks.batch_id IS 'ID of the embedding batch this chunk was processed in';