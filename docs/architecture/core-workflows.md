# Core Workflows

## Upload-Based Exam Generation Workflow

```mermaid
sequenceDiagram
    participant Student as Student (Browser)
    participant Frontend as Next.js Frontend
    participant tRPC as tRPC API
    participant DocService as Document Processing Service
    participant VectorEngine as Vector Search Engine
    participant ExamService as Exam Generation Service
    participant Supabase as Supabase Platform
    participant OpenAI as OpenAI API
    participant Claude as Claude API
    participant Realtime as Real-time Progress

    Student->>Frontend: Upload document (PDF/DOCX)
    Frontend->>tRPC: documents.upload(file, metadata)
    tRPC->>Supabase: Create document record
    tRPC->>Supabase: Generate signed upload URL
    tRPC-->>Frontend: Return uploadUrl, documentId
    Frontend->>Supabase: Upload file to Storage
    Frontend->>Realtime: Subscribe to processing updates
    
    tRPC->>DocService: Trigger async processing
    DocService->>Realtime: Update status: PROCESSING
    DocService->>DocService: Parse document (PDF.js/mammoth.js)
    DocService->>DocService: Chunk content semantically
    DocService->>OpenAI: Generate embeddings (batch)
    OpenAI-->>DocService: Return vector embeddings
    DocService->>VectorEngine: Store chunks with embeddings
    DocService->>Realtime: Update status: COMPLETED
    DocService->>Supabase: Update document record
    
    Realtime-->>Frontend: Processing complete notification
    Frontend->>Student: Show "Document ready for exam generation"
    
    Student->>Frontend: Configure exam (question count, difficulty)
    Frontend->>tRPC: exams.generate(config, documentId)
    tRPC->>VectorEngine: Retrieve relevant content chunks
    VectorEngine-->>tRPC: Return ranked content chunks
    tRPC->>ExamService: Generate questions from chunks
    ExamService->>Claude: Create questions with context
    Claude-->>ExamService: Return generated questions
    ExamService->>Supabase: Store exam and questions
    tRPC-->>Frontend: Return examId
    Frontend->>Student: Navigate to exam interface
```

## Curated Content Exam Generation Workflow

```mermaid
sequenceDiagram
    participant Student as Student (Browser)
    participant Frontend as Next.js Frontend
    participant tRPC as tRPC API
    participant ContentService as Content Browser
    participant VectorEngine as Vector Search Engine
    participant ExamService as Exam Generation Service
    participant Claude as Claude API
    participant Supabase as Supabase Platform

    Student->>Frontend: Browse subjects/categories
    Frontend->>tRPC: content.getCategories()
    tRPC->>Supabase: Query curated content hierarchy
    tRPC-->>Frontend: Return subject tree
    Frontend->>Student: Display category browser
    
    Student->>Frontend: Select "Chemistry" (general subject)
    Frontend->>tRPC: content.getTopics("Chemistry")
    tRPC->>ContentService: Trigger topic refinement
    ContentService-->>tRPC: Return subtopics (Organic, Inorganic, Physical)
    tRPC-->>Frontend: Return refinement options
    Frontend->>Student: Show topic refinement prompt
    
    Student->>Frontend: Select "Organic Chemistry" + "Physical Chemistry"
    Frontend->>tRPC: content.getContentPreview(selectedTopics)
    tRPC->>VectorEngine: Query content statistics
    VectorEngine-->>tRPC: Return estimated question count
    tRPC-->>Frontend: Show preview (est. 45 questions available)
    
    Student->>Frontend: Configure exam (25 questions, mixed difficulty)
    Frontend->>tRPC: exams.generate(config, curatedContentIds)
    tRPC->>VectorEngine: Search similar content for topics
    VectorEngine->>Supabase: Execute pgvector similarity search
    Supabase-->>VectorEngine: Return ranked content chunks
    VectorEngine-->>tRPC: Return diverse content selection
    
    tRPC->>ExamService: Generate questions from curated content
    ExamService->>Claude: Create questions with educational context
    Claude-->>ExamService: Return generated questions with explanations
    ExamService->>Supabase: Store exam with source attribution
    tRPC-->>Frontend: Return examId and metadata
    Frontend->>Student: Navigate to exam taking interface
```

## Interactive Exam Taking Workflow

```mermaid
sequenceDiagram
    participant Student as Student (Browser)
    participant Frontend as Next.js Frontend
    participant tRPC as tRPC API
    participant ExamService as Exam Generation Service
    participant Claude as Claude API (for evaluation)
    participant Supabase as Supabase Platform
    participant LocalStorage as Browser Storage

    Student->>Frontend: Start exam attempt
    Frontend->>tRPC: attempts.start(examId)
    tRPC->>Supabase: Create exam attempt record
    tRPC->>Supabase: Retrieve exam questions
    tRPC-->>Frontend: Return attemptId, questions, timeLimit
    Frontend->>LocalStorage: Cache questions for offline access
    Frontend->>Student: Display first question
    
    loop Question Answering Loop
        Student->>Frontend: Answer question
        Frontend->>LocalStorage: Auto-save answer locally
        Frontend->>tRPC: attempts.submitAnswer(attemptId, questionId, answer)
        tRPC->>Supabase: Store answer with timestamp
        
        alt Multiple Choice Question
            tRPC->>ExamService: Validate answer immediately
            ExamService-->>tRPC: Return correct/incorrect
            tRPC-->>Frontend: Immediate feedback
        else Short Answer Question
            tRPC->>Claude: Evaluate answer against correct response
            Claude-->>tRPC: Return score and feedback
            tRPC-->>Frontend: AI-evaluated feedback
        end
        
        Frontend->>Student: Show next question or results
    end
    
    Student->>Frontend: Complete exam
    Frontend->>tRPC: attempts.complete(attemptId, finalAnswers)
    tRPC->>ExamService: Calculate final score
    ExamService->>Supabase: Update attempt with results
    tRPC->>ExamService: Generate performance analysis
    ExamService-->>tRPC: Return detailed results
    tRPC-->>Frontend: Return comprehensive results
    Frontend->>Student: Display results dashboard with analytics
    Frontend->>LocalStorage: Clear cached exam data
```
