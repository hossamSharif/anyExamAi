# Epic 1: Foundation & Dual-Pathway Infrastructure

**Epic Goal:** Establish the foundational project infrastructure including Next.js 15 setup, Supabase integration, user authentication, database schema with pgvector extension, and basic document upload capability. This epic delivers a deployable application with user registration, login, and initial upload functionality that serves as the foundation for both curated content and document processing pathways.

## Story 1.1: Project Setup & Development Environment
As a developer,
I want a fully configured Next.js 15 project with Supabase integration,
so that I have a solid foundation for building the anyExamAi platform.

### Acceptance Criteria
1. Next.js 15 App Router project initialized with TypeScript (strict mode) and Tailwind CSS v3.4.17
2. Supabase project created with PostgreSQL database and environment variables configured
3. Prisma ORM setup with initial database schema and pgvector extension enabled
4. shadcn/ui components library installed and configured
5. Development scripts (dev, build, lint, typecheck) functional with error-free execution
6. Git repository initialized with proper .gitignore and initial commit

## Story 1.2: User Authentication & Account Management
As a student,
I want to create an account and securely log in,
so that I can access the platform and save my exam history.

### Acceptance Criteria
1. Supabase Auth integration with email/password authentication
2. User registration form with email validation and secure password requirements
3. Login/logout functionality with session management
4. Protected routes that redirect unauthenticated users to login
5. User profile data stored in PostgreSQL with proper relationships
6. Email verification workflow using Resend integration

## Story 1.3: Database Schema & Core Models
As a developer,
I want a comprehensive database schema supporting both pathways,
so that user data, documents, and curated content can be efficiently stored and queried.

### Acceptance Criteria
1. Prisma schema defined for users, documents, exams, questions, and curated_content tables
2. pgvector extension enabled for embedding storage with proper indexing
3. Database migrations created and tested for all core entities
4. Foreign key relationships established between users, exams, and content
5. Vector similarity search functions implemented and tested
6. Database seeding scripts for development and testing

## Story 1.4: Basic Upload Interface & File Handling
As a student,
I want to upload a document and see confirmation it was received,
so that I can begin the exam generation process.

### Acceptance Criteria
1. Drag-and-drop upload interface using shadcn/ui components
2. File type validation for PDF, DOCX, and image formats
3. File size limits enforced (configurable, initially 10MB)
4. Upload progress indicator with real-time feedback
5. Successful upload confirmation with file metadata display
6. Uploaded files stored securely in Supabase Storage with proper naming

## Story 1.5: tRPC API Layer & Type Safety
As a developer,
I want type-safe API communication throughout the application,
so that I can build reliable features with excellent developer experience.

### Acceptance Criteria
1. tRPC server setup with Next.js 15 App Router integration
2. Authentication middleware for protected tRPC procedures
3. Type-safe procedures for user management and file operations
4. Client-side tRPC integration with TanStack Query
5. Error handling and validation using Zod schemas
6. Development tools for API testing and debugging

## Story 1.6: Basic Health Check & Deployment
As a user,
I want to access a functional application with health monitoring,
so that I can verify the platform is operational.

### Acceptance Criteria
1. Health check endpoint returning system status and database connectivity
2. Vercel deployment pipeline configured with automatic builds
3. Environment variables properly configured in production
4. Basic landing page with authentication options displayed
5. Database migrations run successfully in production environment
6. Monitoring and logging setup for tracking application health
