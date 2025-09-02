# Technical Assumptions

## Repository Structure: Monorepo

Next.js 15 App Router monorepo structure with organized directories for tRPC API layer, Prisma schema, and shadcn/ui components to maintain development efficiency and deployment simplicity.

## Service Architecture

**Serverless-first hybrid architecture** combining:
- **Next.js 15 App Router** for frontend and API routes
- **Supabase backend services** (Auth, PostgreSQL with pgvector, Storage, Realtime)
- **Vercel Edge Functions** for optimized document processing
- **tRPC procedures** for type-safe API communication throughout the application

## Testing Requirements

**Unit + Integration testing approach:**
- **Unit tests** for utility functions, tRPC procedures, and React components using Jest
- **Integration tests** for API endpoints and database operations with Prisma
- **End-to-end testing** for critical user flows (upload → process → exam generation → completion)
- **Manual testing convenience** through development tools and seed data for rapid iteration

## Additional Technical Assumptions and Requests

**Core Technology Stack:**
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict mode), Tailwind CSS v3.4.17, shadcn/ui components
- **Backend:** Supabase (PostgreSQL + pgvector), Prisma ORM, tRPC for APIs
- **State Management:** Zustand + TanStack Query for data fetching and caching
- **Document Processing:** Server-side PDF.js, mammoth.js, Cheerio/Playwright parsing
- **AI Integration:** Claude API (exam generation), OpenAI API (embeddings)
- **Payments & Communication:** Stripe subscriptions, Resend email service
- **Hosting:** Vercel (frontend), Supabase (backend services)

**Database Design:**
- **pgvector extension** for OpenAI embedding storage and similarity search
- **Prisma ORM** with optimized queries and TanStack Query caching
- **Vector similarity search** for both uploaded documents and curated content

**Performance & Scalability:**
- **Sub-30 second processing** through pre-computed embeddings and optimized parsing
- **Concurrent user handling** during peak periods using Supabase scaling capabilities  
- **API cost optimization** maintaining costs below 40% of revenue through efficient token usage

**Security & Compliance:**
- **Educational data privacy compliance** with secure document storage
- **Supabase Auth integration** for user management and session handling
- **API key management** and secure environment variable handling

**Development & Deployment:**
- **Single developer workflow** optimized for rapid iteration and deployment
- **Vercel deployment pipeline** with automatic builds and previews
- **Type-safe development** with full TypeScript coverage across frontend and backend
