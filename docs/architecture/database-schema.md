# Database Schema

## PostgreSQL Schema with pgvector Extension

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgvector";

-- Users table (integrated with Supabase Auth)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    auth_id UUID NOT NULL UNIQUE, -- Supabase Auth user ID
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255),
    subscription_tier VARCHAR(20) NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'premium')),
    preferences JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    last_active TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Indexes for common queries
    INDEX idx_users_auth_id ON users(auth_id),
    INDEX idx_users_email ON users(email),
    INDEX idx_users_subscription ON users(subscription_tier)
);

-- Documents table for uploaded materials
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename VARCHAR(500) NOT NULL,
    file_type VARCHAR(20) NOT NULL CHECK (file_type IN ('PDF', 'DOCX', 'IMAGE', 'WEB_LINK')),
    processing_status VARCHAR(20) NOT NULL DEFAULT 'PENDING' 
        CHECK (processing_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
    storage_path TEXT NOT NULL, -- Supabase Storage path
    file_size_mb DECIMAL(10,2),
    content_chunks INTEGER DEFAULT 0,
    processing_started_at TIMESTAMP WITH TIME ZONE,
    processing_completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    metadata JSONB DEFAULT '{}', -- Flexible storage for file-specific data
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Performance indexes
    INDEX idx_documents_user_id ON documents(user_id),
    INDEX idx_documents_status ON documents(processing_status),
    INDEX idx_documents_created ON documents(created_at DESC)
);

-- Curated educational content with pre-computed embeddings
CREATE TABLE curated_content (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject VARCHAR(100) NOT NULL, -- e.g., "Mathematics", "Chemistry"
    topic VARCHAR(200) NOT NULL,   -- e.g., "Calculus I", "Organic Chemistry"
    title TEXT NOT NULL,
    content_text TEXT NOT NULL,
    source_attribution TEXT NOT NULL,
    difficulty_level VARCHAR(20) NOT NULL DEFAULT 'INTERMEDIATE'
        CHECK (difficulty_level IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')),
    embedding vector(1536), -- OpenAI text-embedding-3-small dimensions
    chunk_index INTEGER NOT NULL DEFAULT 1,
    token_count INTEGER,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Vector similarity search index (HNSW for performance)
    INDEX idx_curated_content_embedding ON curated_content 
        USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64),
    -- Category browsing indexes
    INDEX idx_curated_subject ON curated_content(subject),
    INDEX idx_curated_topic ON curated_content(topic),
    INDEX idx_curated_difficulty ON curated_content(difficulty_level),
    -- Composite index for common queries
    INDEX idx_curated_subject_topic ON curated_content(subject, topic)
);

-- Unified content chunks for both uploaded and curated content
CREATE TABLE content_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('UPLOADED_DOCUMENT', 'CURATED_CONTENT')),
    source_id UUID NOT NULL, -- References documents.id OR curated_content.id
    content_text TEXT NOT NULL,
    embedding vector(1536), -- Consistent embedding dimensions
    chunk_order INTEGER NOT NULL,
    token_count INTEGER,
    metadata JSONB DEFAULT '{}', -- Source-specific metadata
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- High-performance vector search index
    INDEX idx_content_chunks_embedding ON content_chunks 
        USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64),
    -- Source lookup indexes
    INDEX idx_content_chunks_source ON content_chunks(source_type, source_id),
    INDEX idx_content_chunks_order ON content_chunks(source_id, chunk_order)
);

-- Generated exams
CREATE TABLE exams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(500) NOT NULL,
    content_source VARCHAR(20) NOT NULL CHECK (content_source IN ('UPLOADED', 'CURATED', 'MIXED')),
    question_count INTEGER NOT NULL CHECK (question_count BETWEEN 5 AND 50),
    estimated_duration_minutes INTEGER,
    generation_prompt TEXT,
    source_content_ids UUID[] NOT NULL, -- Array of referenced content IDs
    configuration JSONB DEFAULT '{}', -- Exam generation settings
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- User exam queries
    INDEX idx_exams_user_id ON exams(user_id),
    INDEX idx_exams_created ON exams(user_id, created_at DESC),
    INDEX idx_exams_content_source ON exams(content_source),
    -- GIN index for array searches
    INDEX idx_exams_source_content ON exams USING gin(source_content_ids)
);

-- Individual exam questions
CREATE TABLE questions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    question_type VARCHAR(20) NOT NULL CHECK (question_type IN ('MULTIPLE_CHOICE', 'SHORT_ANSWER', 'ESSAY')),
    correct_answer TEXT NOT NULL,
    multiple_choice_options TEXT[], -- NULL for non-multiple choice
    explanation TEXT NOT NULL,
    difficulty_level VARCHAR(10) NOT NULL DEFAULT 'MEDIUM'
        CHECK (difficulty_level IN ('EASY', 'MEDIUM', 'HARD')),
    source_chunk_id UUID REFERENCES content_chunks(id),
    points_possible INTEGER NOT NULL DEFAULT 1,
    order_index INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Exam question retrieval
    INDEX idx_questions_exam_id ON questions(exam_id),
    INDEX idx_questions_order ON questions(exam_id, order_index),
    INDEX idx_questions_source ON questions(source_chunk_id)
);

-- Exam attempt sessions
CREATE TABLE exam_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS'
        CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'ABANDONED')),
    score_percentage DECIMAL(5,2), -- 0.00 to 100.00
    points_earned INTEGER DEFAULT 0,
    points_possible INTEGER NOT NULL,
    time_spent_minutes INTEGER DEFAULT 0,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Performance tracking queries
    INDEX idx_attempts_user_id ON exam_attempts(user_id),
    INDEX idx_attempts_exam_id ON exam_attempts(exam_id),
    INDEX idx_attempts_status ON exam_attempts(status),
    INDEX idx_attempts_completed ON exam_attempts(user_id, completed_at DESC) 
        WHERE completed_at IS NOT NULL,
    -- Unique constraint for active attempts
    UNIQUE(user_id, exam_id, status) WHERE status = 'IN_PROGRESS'
);

-- Individual student answers
CREATE TABLE student_answers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    answer_text TEXT,
    is_correct BOOLEAN,
    points_earned INTEGER DEFAULT 0,
    time_spent_seconds INTEGER DEFAULT 0,
    answered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Answer retrieval and analysis
    INDEX idx_answers_attempt_id ON student_answers(attempt_id),
    INDEX idx_answers_question_id ON student_answers(question_id),
    -- Ensure one answer per question per attempt
    UNIQUE(attempt_id, question_id)
);

-- Row Level Security (RLS) for Supabase integration
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_answers ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user data isolation
CREATE POLICY "Users can only see their own profile" ON users
    FOR ALL USING (auth_id = auth.uid());

CREATE POLICY "Users can only access their own documents" ON documents
    FOR ALL USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));

CREATE POLICY "Users can only access their own exams" ON exams
    FOR ALL USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));

CREATE POLICY "Users can only access their own attempts" ON exam_attempts
    FOR ALL USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));

CREATE POLICY "Users can only see their own answers" ON student_answers
    FOR ALL USING (attempt_id IN (
        SELECT id FROM exam_attempts WHERE user_id IN (
            SELECT id FROM users WHERE auth_id = auth.uid()
        )
    ));

-- Public access for curated content and related tables
CREATE POLICY "Curated content is publicly readable" ON curated_content
    FOR SELECT USING (true);

CREATE POLICY "Content chunks are publicly readable for curated content" ON content_chunks
    FOR SELECT USING (source_type = 'CURATED_CONTENT');

-- Performance optimization functions
CREATE OR REPLACE FUNCTION update_last_active()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE users SET last_active = NOW() WHERE id = NEW.user_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for automatic timestamp updates
CREATE TRIGGER update_user_last_active
    AFTER INSERT OR UPDATE ON exam_attempts
    FOR EACH ROW
    EXECUTE FUNCTION update_last_active();

-- Vector similarity search function
CREATE OR REPLACE FUNCTION search_similar_content(
    query_embedding vector(1536),
    similarity_threshold float8 DEFAULT 0.7,
    max_results integer DEFAULT 10,
    content_source text DEFAULT NULL
)
RETURNS TABLE (
    id uuid,
    content_text text,
    similarity float8,
    source_type text,
    metadata jsonb
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        cc.id,
        cc.content_text,
        1 - (cc.embedding <=> query_embedding) as similarity,
        cc.source_type,
        cc.metadata
    FROM content_chunks cc
    WHERE 
        (content_source IS NULL OR cc.source_type = content_source)
        AND 1 - (cc.embedding <=> query_embedding) > similarity_threshold
    ORDER BY cc.embedding <=> query_embedding
    LIMIT max_results;
END;
$$ LANGUAGE plpgsql;
```
