-- Optimize pgvector HNSW indexes for better performance
-- Drop existing HNSW indexes and recreate with optimized parameters

-- Drop existing HNSW indexes
DROP INDEX IF EXISTS "curated_content_embedding_idx";
DROP INDEX IF EXISTS "content_chunks_embedding_idx";

-- Create optimized HNSW indexes with better parameters for performance
-- m=32 (higher connectivity for better recall), ef_construction=200 (better build quality)
CREATE INDEX "curated_content_embedding_hnsw_idx" ON "curated_content" 
USING hnsw ("embedding" vector_cosine_ops) 
WITH (m = 32, ef_construction = 200);

CREATE INDEX "content_chunks_embedding_hnsw_idx" ON "content_chunks" 
USING hnsw ("embedding" vector_cosine_ops) 
WITH (m = 32, ef_construction = 200);

-- Add composite indexes for common filtering patterns
CREATE INDEX "curated_content_subject_difficulty_idx" ON "curated_content"("subject", "difficulty_level");
CREATE INDEX "curated_content_topic_difficulty_idx" ON "curated_content"("topic", "difficulty_level");
CREATE INDEX "curated_content_validation_status_idx" ON "curated_content"("validation_status");
CREATE INDEX "curated_content_source_verification_idx" ON "curated_content"("source_verification_status");

-- Composite index for content chunks with source filtering
CREATE INDEX "content_chunks_source_type_embedding_idx" ON "content_chunks"("source_type", "embedding");

-- Add missing validation fields to curated_content table (from schema.prisma)
ALTER TABLE "curated_content" ADD COLUMN IF NOT EXISTS "validation_status" TEXT DEFAULT 'PENDING';
ALTER TABLE "curated_content" ADD COLUMN IF NOT EXISTS "quality_score" DOUBLE PRECISION;
ALTER TABLE "curated_content" ADD COLUMN IF NOT EXISTS "last_validated" TIMESTAMP(3);
ALTER TABLE "curated_content" ADD COLUMN IF NOT EXISTS "source_verification_status" TEXT DEFAULT 'PENDING';
ALTER TABLE "curated_content" ADD COLUMN IF NOT EXISTS "validation_details" TEXT;

-- Add missing quality tracking fields to exam_questions table
ALTER TABLE "exam_questions" ADD COLUMN IF NOT EXISTS "confidence_score" DOUBLE PRECISION;
ALTER TABLE "exam_questions" ADD COLUMN IF NOT EXISTS "quality_flags" TEXT[] DEFAULT '{}';
ALTER TABLE "exam_questions" ADD COLUMN IF NOT EXISTS "feedback_count" INTEGER DEFAULT 0;
ALTER TABLE "exam_questions" ADD COLUMN IF NOT EXISTS "last_quality_check" TIMESTAMP(3);

-- Add indexes for quality and performance tracking
CREATE INDEX "exam_questions_confidence_score_idx" ON "exam_questions"("confidence_score");
CREATE INDEX "exam_questions_feedback_count_idx" ON "exam_questions"("feedback_count");

-- Create content_validations table
CREATE TABLE IF NOT EXISTS "content_validations" (
    "id" TEXT NOT NULL,
    "content_id" TEXT NOT NULL,
    "validation_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "validator_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_validations_pkey" PRIMARY KEY ("id")
);

-- Create question_feedback table
CREATE TABLE IF NOT EXISTS "question_feedback" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "feedback_type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolver_id" TEXT,

    CONSTRAINT "question_feedback_pkey" PRIMARY KEY ("id")
);

-- Create duplicate_questions table
CREATE TABLE IF NOT EXISTS "duplicate_questions" (
    "id" TEXT NOT NULL,
    "question_id_1" TEXT NOT NULL,
    "question_id_2" TEXT NOT NULL,
    "similarity_score" DOUBLE PRECISION NOT NULL,
    "detection_method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewed_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "duplicate_questions_pkey" PRIMARY KEY ("id")
);

-- Add indexes for the new tables
CREATE INDEX "content_validations_content_id_idx" ON "content_validations"("content_id");
CREATE INDEX "content_validations_validation_type_idx" ON "content_validations"("validation_type");
CREATE INDEX "content_validations_status_idx" ON "content_validations"("status");

CREATE INDEX "question_feedback_question_id_idx" ON "question_feedback"("question_id");
CREATE INDEX "question_feedback_user_id_idx" ON "question_feedback"("user_id");
CREATE INDEX "question_feedback_feedback_type_idx" ON "question_feedback"("feedback_type");
CREATE INDEX "question_feedback_status_idx" ON "question_feedback"("status");
CREATE INDEX "question_feedback_severity_idx" ON "question_feedback"("severity");

CREATE UNIQUE INDEX "duplicate_questions_question_id_1_question_id_2_key" ON "duplicate_questions"("question_id_1", "question_id_2");
CREATE INDEX "duplicate_questions_similarity_score_idx" ON "duplicate_questions"("similarity_score");
CREATE INDEX "duplicate_questions_status_idx" ON "duplicate_questions"("status");

-- Add foreign key constraints
ALTER TABLE "content_validations" ADD CONSTRAINT "content_validations_content_id_fkey" 
FOREIGN KEY ("content_id") REFERENCES "curated_content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "question_feedback" ADD CONSTRAINT "question_feedback_question_id_fkey" 
FOREIGN KEY ("question_id") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "question_feedback" ADD CONSTRAINT "question_feedback_user_id_fkey" 
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "duplicate_questions" ADD CONSTRAINT "duplicate_questions_question_id_1_fkey" 
FOREIGN KEY ("question_id_1") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "duplicate_questions" ADD CONSTRAINT "duplicate_questions_question_id_2_fkey" 
FOREIGN KEY ("question_id_2") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;