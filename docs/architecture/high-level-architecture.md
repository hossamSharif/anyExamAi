# High Level Architecture

## Technical Summary

anyExamAi employs a **serverless-first hybrid architecture** built on Next.js 15 App Router with Supabase backend services. The system implements dual content pathways—upload processing and curated library browsing—both utilizing pgvector for semantic similarity search. Frontend React components communicate through tRPC procedures with Vercel Edge Functions handling document parsing, while Supabase manages authentication, PostgreSQL storage, and real-time progress updates. This architecture achieves sub-30 second processing times through pre-computed embeddings and optimized Claude API integration, supporting concurrent users during peak academic periods.

## Platform and Infrastructure Choice

**Platform:** Vercel + Supabase
**Key Services:** Vercel (Edge Functions, hosting), Supabase (PostgreSQL + pgvector, Auth, Storage, Realtime)
**Deployment Host and Regions:** Vercel global edge network, Supabase US-East-1 primary

## Repository Structure

**Structure:** Monorepo with Next.js 15 App Router
**Monorepo Tool:** Native npm workspaces (minimal setup, Next.js optimized)
**Package Organization:** Shared types/utilities package, separate API layer organization

## High Level Architecture Diagram

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web App - Next.js 15]
        MOBILE[Mobile Web]
    end
    
    subgraph "Vercel Edge"
        EDGE[Edge Functions]
        STATIC[Static Hosting]
    end
    
    subgraph "API Layer"
        TRPC[tRPC Procedures]
        API[Next.js API Routes]
    end
    
    subgraph "Processing Layer"
        PARSE[Document Parser]
        EMBED[Embedding Generator]
        EXAM[Exam Generator]
    end
    
    subgraph "Supabase Backend"
        AUTH[Supabase Auth]
        DB[(PostgreSQL + pgvector)]
        STORAGE[File Storage]
        RT[Realtime]
    end
    
    subgraph "External APIs"
        CLAUDE[Claude API]
        OPENAI[OpenAI Embeddings]
        RESEND[Resend Email]
    end
    
    WEB --> STATIC
    MOBILE --> STATIC
    STATIC --> TRPC
    TRPC --> API
    API --> PARSE
    PARSE --> EMBED
    EMBED --> EXAM
    API --> AUTH
    API --> DB
    API --> STORAGE
    API --> RT
    EXAM --> CLAUDE
    EMBED --> OPENAI
    AUTH --> RESEND
    EDGE --> PARSE
```

## Architectural Patterns

- **Jamstack Architecture:** Static generation with serverless APIs - _Rationale:_ Optimal performance and global distribution for educational content delivery
- **Component-Based UI:** Reusable React components with shadcn/ui - _Rationale:_ Consistent design system and rapid development for exam interfaces
- **Repository Pattern:** Abstract data access through Prisma ORM - _Rationale:_ Type safety and database agnostic design for future scalability
- **API Gateway Pattern:** Centralized tRPC procedures - _Rationale:_ Type-safe client-server communication with integrated validation
- **Event-Driven Processing:** Asynchronous document processing with progress updates - _Rationale:_ Non-blocking user experience during upload processing
- **Vector Similarity Search:** pgvector-based semantic content retrieval - _Rationale:_ Intelligent question generation from both uploaded and curated content
