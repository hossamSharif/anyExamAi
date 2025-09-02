# Tech Stack

## Technology Stack Table

| Category | Technology | Version | Purpose | Rationale |
|----------|------------|---------|---------|-----------|
| Frontend Language | TypeScript | 5.3+ | Type-safe frontend development | Prevents runtime errors, enables better IDE support, required for tRPC integration |
| Frontend Framework | Next.js | 15.0+ | Full-stack React framework | App Router for file-based routing, built-in API routes, optimal Vercel deployment |
| UI Component Library | shadcn/ui | Latest | Reusable UI components | Tailwind-based, accessible components, consistent design system for exam interfaces |
| State Management | Zustand + TanStack Query | 4.4+ / 5.0+ | Client state and server state | Lightweight store + powerful data fetching, perfect for exam state and API caching |
| Backend Language | TypeScript | 5.3+ | Server-side logic | Shared types with frontend, tRPC compatibility, single language across stack |
| Backend Framework | Next.js API Routes + tRPC | 15.0+ / 10.45+ | Type-safe API layer | End-to-end type safety, excellent DX, integrated with Next.js deployment |
| API Style | tRPC | 10.45+ | Type-safe API procedures | Eliminates API documentation drift, full TypeScript integration, excellent caching |
| Database | PostgreSQL + pgvector | 15+ / 0.5+ | Relational data + vector search | ACID compliance for user data, native vector similarity search for embeddings |
| Cache | Redis (via Supabase) | 7.0+ | Session and query caching | Fast session storage, tRPC query caching, real-time subscription management |
| File Storage | Supabase Storage | Latest | Document and asset storage | Integrated with auth, CDN distribution, automatic image optimization |
| Authentication | Supabase Auth | Latest | User management and sessions | Social providers, email verification, JWT tokens, integrated with database |
| Frontend Testing | Vitest + Testing Library | 1.0+ / 14.0+ | Unit and component testing | Fast test runner, React component testing, matches Next.js dev experience |
| Backend Testing | Vitest + Supertest | 1.0+ / 6.3+ | API endpoint testing | Consistent testing across stack, tRPC procedure testing, database integration tests |
| E2E Testing | Playwright | 1.40+ | End-to-end user flows | Cross-browser testing, exam workflow validation, upload processing verification |
| Build Tool | Next.js | 15.0+ | Build optimization | Built-in bundling, code splitting, production optimization for Vercel |
| Bundler | Turbopack | Built-in | Development bundling | Next.js 15 default, faster dev builds, optimized for monorepo structure |
| IaC Tool | Supabase CLI | Latest | Database migrations and config | Version-controlled schema, environment management, automated deployments |
| CI/CD | Vercel + GitHub Actions | Latest | Automated deployment pipeline | Integrated Next.js builds, preview deployments, automated testing workflows |
| Monitoring | Vercel Analytics + Sentry | Latest / 7.0+ | Performance and error tracking | Real-time performance metrics, error aggregation, user experience monitoring |
| Logging | Vercel Functions Logs | Built-in | Application logging | Centralized logging, real-time debugging, performance profiling |
| CSS Framework | Tailwind CSS | 3.4.17 | Utility-first styling | Rapid UI development, consistent design tokens, optimized bundle sizes |
