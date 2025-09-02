# Components

## Frontend Components

### Authentication Service
**Responsibility:** Manages user authentication, session handling, and protected route access using Supabase Auth integration.

**Key Interfaces:**
- `login(email, password)` → Session management
- `register(email, password, name)` → Account creation  
- `logout()` → Session cleanup
- `getCurrentUser()` → User profile data

**Dependencies:** Supabase Auth client, tRPC auth procedures

**Technology Stack:** Supabase Auth SDK, React Context for state management, Next.js middleware for route protection

### Document Processing Client
**Responsibility:** Handles file uploads, progress tracking, and document management with real-time status updates.

**Key Interfaces:**
- `uploadDocument(file, metadata)` → Upload initiation
- `getProcessingStatus(documentId)` → Real-time progress
- `listUserDocuments(filters)` → Document library
- `deleteDocument(documentId)` → Cleanup operations

**Dependencies:** Supabase Storage, tRPC documents router, Zustand for upload state

**Technology Stack:** React Hook Form for file handling, TanStack Query for status polling, shadcn/ui progress components

### Content Browser
**Responsibility:** Provides hierarchical browsing of curated educational content with search and topic refinement capabilities.

**Key Interfaces:**
- `getCategories()` → Subject hierarchy
- `searchContent(query, filters)` → Vector similarity search
- `getTopicRefinement(subject)` → Intelligent prompting
- `previewExamContent(selections)` → Question count estimates

**Dependencies:** tRPC content router, vector search endpoints

**Technology Stack:** React components with shadcn/ui, Fuse.js for client-side search enhancement, React Virtual for large lists

### Exam Generation Engine
**Responsibility:** Orchestrates exam creation from both pathways with progress tracking and configuration management.

**Key Interfaces:**
- `generateExam(config, sources)` → Exam creation workflow
- `getGenerationProgress(examId)` → Real-time status
- `validateConfiguration(config)` → Pre-generation validation
- `estimateDuration(questionCount, difficulty)` → Time calculations

**Dependencies:** tRPC exam procedures, Claude API integration, content chunk retrieval

**Technology Stack:** State machine pattern using Zustand, async queue management, shadcn/ui configuration forms

### Interactive Exam Interface
**Responsibility:** Delivers the exam-taking experience with question navigation, answer persistence, and real-time scoring.

**Key Interfaces:**
- `startExamAttempt(examId)` → Session initialization
- `submitAnswer(questionId, answer)` → Answer persistence
- `getExamProgress()` → Navigation state
- `completeExam(finalAnswers)` → Scoring and results

**Dependencies:** tRPC attempts router, local storage for persistence, timer management

**Technology Stack:** React Hook Form for answer validation, React Context for exam state, Web Workers for background auto-save

## Backend Components

### Document Processing Service
**Responsibility:** Handles multi-format document parsing, content extraction, and embedding generation using serverless functions.

**Key Interfaces:**
- `parseDocument(fileUrl, type)` → Content extraction
- `generateEmbeddings(textChunks)` → Vector computation
- `updateProcessingStatus(documentId, status)` → Progress tracking
- `cleanupFailedProcessing(documentId)` → Error handling

**Dependencies:** PDF.js, mammoth.js, Playwright, OpenAI Embeddings API, Supabase Storage

**Technology Stack:** Vercel Edge Functions for parsing, Node.js streams for large files, pgvector for storage

### Vector Search Engine
**Responsibility:** Provides semantic similarity search across both uploaded documents and curated content using pgvector.

**Key Interfaces:**
- `searchSimilarContent(embedding, filters)` → Ranked results
- `indexNewContent(chunks, metadata)` → Vector storage
- `optimizeSearchIndex()` → Performance maintenance
- `getContentStatistics()` → Analytics support

**Dependencies:** PostgreSQL with pgvector extension, OpenAI embeddings, content chunk models

**Technology Stack:** Raw SQL with Prisma for vector operations, HNSW indexing, connection pooling

### Exam Generation Service
**Responsibility:** Uses Claude API to generate diverse, contextually appropriate questions from retrieved content chunks.

**Key Interfaces:**
- `generateQuestions(contentChunks, config)` → Question creation
- `evaluateAnswers(responses, correctAnswers)` → AI scoring
- `validateQuestionQuality(questions)` → Quality assurance
- `createExplanations(questions, context)` → Learning feedback

**Dependencies:** Claude API, vector search results, question validation logic

**Technology Stack:** Claude SDK, prompt engineering templates, async processing queues

### Real-time Progress Service
**Responsibility:** Manages WebSocket connections and status broadcasting for document processing and exam generation.

**Key Interfaces:**
- `subscribeToProgress(userId, resourceId)` → WebSocket connection
- `broadcastStatusUpdate(resourceId, status)` → Real-time updates
- `cleanupStaleConnections()` → Connection management
- `getActiveSubscriptions()` → Monitoring support

**Dependencies:** Supabase Realtime, Redis for connection state, tRPC subscription patterns

**Technology Stack:** Supabase Realtime subscriptions, Redis pub/sub, WebSocket fallbacks

### Authentication & Authorization Service
**Responsibility:** Integrates with Supabase Auth and provides role-based access control throughout the application.

**Key Interfaces:**
- `validateJWTToken(token)` → Session verification
- `checkResourceAccess(userId, resourceId)` → Authorization
- `createUserProfile(authData)` → Account initialization
- `handleAuthEvents(event, session)` → Lifecycle management

**Dependencies:** Supabase Auth webhooks, user profile management, database row-level security

**Technology Stack:** Supabase Auth integration, JWT validation middleware, Prisma with RLS

## Component Diagrams

```mermaid
graph TB
    subgraph "Frontend Layer"
        AUTH[Authentication Service]
        DOC[Document Processing Client]
        BROWSE[Content Browser]
        EXAMGEN[Exam Generation Engine]
        EXAMUI[Interactive Exam Interface]
    end
    
    subgraph "API Layer"
        TRPC[tRPC Router]
        MIDDLEWARE[Auth Middleware]
    end
    
    subgraph "Backend Services"
        DOCPROC[Document Processing Service]
        VECTOR[Vector Search Engine]
        EXAMSVC[Exam Generation Service]
        REALTIME[Real-time Progress Service]
        AUTHSVC[Auth & Authorization Service]
    end
    
    subgraph "External APIs"
        SUPABASE[Supabase Platform]
        CLAUDE[Claude API]
        OPENAI[OpenAI API]
    end
    
    AUTH --> TRPC
    DOC --> TRPC
    BROWSE --> TRPC
    EXAMGEN --> TRPC
    EXAMUI --> TRPC
    
    TRPC --> MIDDLEWARE
    MIDDLEWARE --> DOCPROC
    MIDDLEWARE --> VECTOR
    MIDDLEWARE --> EXAMSVC
    MIDDLEWARE --> REALTIME
    MIDDLEWARE --> AUTHSVC
    
    DOCPROC --> OPENAI
    EXAMSVC --> CLAUDE
    AUTHSVC --> SUPABASE
    REALTIME --> SUPABASE
    VECTOR --> SUPABASE
```
