# Data Models

## User

**Purpose:** Represents authenticated students using the platform for exam generation and tracking study progress.

**Key Attributes:**
- id: string (UUID) - Primary identifier from Supabase Auth
- email: string - User authentication email
- name: string - Display name for personalization
- subscription_tier: enum - Free/Premium tier for feature gating
- created_at: timestamp - Account creation date
- last_active: timestamp - Session tracking for analytics

### TypeScript Interface
```typescript
interface User {
  id: string;
  email: string;
  name: string | null;
  subscription_tier: 'free' | 'premium';
  created_at: Date;
  last_active: Date;
  // Supabase Auth integration
  auth_id: string;
}
```

### Relationships
- One-to-many with Documents (uploaded materials)
- One-to-many with Exams (generated tests)
- One-to-many with ExamAttempts (test sessions)

## Document

**Purpose:** Stores uploaded student materials (PDF, DOCX, images, web links) with processing status and extracted content metadata.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- user_id: string - Foreign key to User
- filename: string - Original file name
- file_type: enum - PDF/DOCX/IMAGE/WEB_LINK
- processing_status: enum - PENDING/PROCESSING/COMPLETED/FAILED
- storage_path: string - Supabase Storage location
- content_chunks: number - Count of processed text segments

### TypeScript Interface
```typescript
interface Document {
  id: string;
  user_id: string;
  filename: string;
  file_type: 'PDF' | 'DOCX' | 'IMAGE' | 'WEB_LINK';
  processing_status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  storage_path: string;
  file_size_mb: number;
  content_chunks: number;
  processing_started_at: Date | null;
  processing_completed_at: Date | null;
  error_message: string | null;
  created_at: Date;
}
```

### Relationships
- Many-to-one with User (owner)
- One-to-many with ContentChunks (processed text segments)

## CuratedContent

**Purpose:** Pre-populated educational materials with computed embeddings, organized by subject and topic for instant exam generation.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- subject: string - Major subject area (e.g., "Mathematics", "Chemistry")
- topic: string - Specific topic (e.g., "Calculus I", "Organic Chemistry")
- title: string - Content title for display
- source_attribution: string - Academic source reference
- difficulty_level: enum - Content complexity rating

### TypeScript Interface
```typescript
interface CuratedContent {
  id: string;
  subject: string;
  topic: string;
  title: string;
  content_text: string;
  source_attribution: string;
  difficulty_level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  embedding: number[]; // Vector embedding from OpenAI
  chunk_index: number;
  created_at: Date;
  last_updated: Date;
}
```

### Relationships
- One-to-many with ContentChunks (shared processing logic)
- Referenced by Exams for source tracking

## ContentChunk

**Purpose:** Unified text segments with vector embeddings from both uploaded documents and curated content, enabling consistent similarity search.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- source_type: enum - UPLOADED_DOCUMENT/CURATED_CONTENT
- source_id: string - Foreign key to Document or CuratedContent
- content_text: string - Processed text content
- embedding: vector - OpenAI embedding for semantic search
- chunk_order: number - Sequential position within source

### TypeScript Interface
```typescript
interface ContentChunk {
  id: string;
  source_type: 'UPLOADED_DOCUMENT' | 'CURATED_CONTENT';
  source_id: string;
  content_text: string;
  embedding: number[]; // pgvector compatible
  chunk_order: number;
  token_count: number;
  created_at: Date;
}
```

### Relationships
- Polymorphic relationship to Document OR CuratedContent
- Referenced by Questions for source attribution

## Exam

**Purpose:** Generated practice tests containing questions derived from either pathway, with configuration and metadata for tracking.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- user_id: string - Foreign key to User
- title: string - Exam name/description
- content_source: enum - UPLOADED/CURATED/MIXED
- question_count: number - Total questions (5-50)
- estimated_duration: number - Minutes to complete

### TypeScript Interface
```typescript
interface Exam {
  id: string;
  user_id: string;
  title: string;
  content_source: 'UPLOADED' | 'CURATED' | 'MIXED';
  question_count: number;
  estimated_duration_minutes: number;
  generation_prompt: string;
  source_content_ids: string[]; // Referenced chunks/documents
  created_at: Date;
  is_active: boolean;
}
```

### Relationships
- Many-to-one with User (owner)
- One-to-many with Questions (exam content)
- One-to-many with ExamAttempts (student sessions)

## Question

**Purpose:** Individual exam questions with answers, explanations, and source attribution for learning feedback.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- exam_id: string - Foreign key to Exam
- question_text: string - The actual question
- question_type: enum - MULTIPLE_CHOICE/SHORT_ANSWER/ESSAY
- correct_answer: string - Expected response
- explanation: string - Learning feedback

### TypeScript Interface
```typescript
interface Question {
  id: string;
  exam_id: string;
  question_text: string;
  question_type: 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'ESSAY';
  correct_answer: string;
  multiple_choice_options: string[] | null;
  explanation: string;
  difficulty_level: 'EASY' | 'MEDIUM' | 'HARD';
  source_chunk_id: string; // Reference to ContentChunk
  points_possible: number;
  order_index: number;
}
```

### Relationships
- Many-to-one with Exam (container)
- References ContentChunk (source attribution)
- One-to-many with StudentAnswers (responses)

## ExamAttempt

**Purpose:** Student exam sessions with timing, scoring, and progress tracking for performance analysis.

**Key Attributes:**
- id: string (UUID) - Primary identifier
- user_id: string - Foreign key to User
- exam_id: string - Foreign key to Exam
- status: enum - IN_PROGRESS/COMPLETED/ABANDONED
- score_percentage: number - Final grade
- time_spent_minutes: number - Actual completion time

### TypeScript Interface
```typescript
interface ExamAttempt {
  id: string;
  user_id: string;
  exam_id: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  score_percentage: number | null;
  points_earned: number;
  points_possible: number;
  time_spent_minutes: number;
  started_at: Date;
  completed_at: Date | null;
}
```

### Relationships
- Many-to-one with User (student)
- Many-to-one with Exam (test taken)
- One-to-many with StudentAnswers (individual responses)
