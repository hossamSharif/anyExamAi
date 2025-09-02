# Project Brief: anyExamAi

## Executive Summary

anyExamAi is a micro-SaaS platform that generates customized exams and quizzes from user-uploaded documents using AI. The platform solves the critical problem of students struggling to create effective practice materials from their study resources during high-stress periods like finals week. Our primary target market consists of college students, particularly in demanding fields like computer science, who need rapid, reliable exam generation. The key value proposition is transforming passive study materials into interactive practice exams within minutes, not hours.

## Problem Statement

**Current State:** Students spend excessive time manually creating practice questions from their study materials, often resulting in poor-quality questions that don't effectively test their knowledge. During critical periods like finals week, this time constraint becomes a major barrier to effective studying.

**Pain Points Identified:**
- Manual question creation is time-consuming and inefficient
- Students lack expertise in creating high-quality, varied question types
- Processing delays in existing tools lead to platform abandonment during high-stress periods
- Multiple file formats create friction in the upload and processing workflow
- Static PDF outputs provide limited engagement and learning value

**Impact:** Students are forced to choose between spending valuable study time creating practice materials or studying with inadequate resources, directly impacting their academic performance.

**Why Existing Solutions Fall Short:** Current exam generation tools suffer from slow processing times, limited file format support, and static output formats that don't engage students effectively.

**Urgency:** With the rise of AI literacy in education and increasing academic pressure, students need reliable, fast, and intelligent study tools that can keep pace with their demanding schedules.

## Proposed Solution

**Core Concept:** A Next.js + Supabase-powered platform that rapidly processes uploaded documents using specialized parsing libraries (PDF.js, mammoth.js, Cheerio/Playwright) and generates customized exams through a hybrid AI workflow: OpenAI embeddings API creates vector representations stored in pgvector, enabling semantic search to retrieve relevant content for Claude API's intelligent exam generation.

**Key Differentiators:**
- **Speed-First Architecture:** Optimized processing through Supabase Edge Functions and Next.js API routes
- **Multi-Modal Input Support:** Seamless processing of various file types without user friction  
- **Interactive Web-Based Exams:** Dynamic, engaging exam interface instead of static PDFs built with shadcn/ui components
- **Variable Exam Lengths:** From mini-exams (5 questions) to comprehensive exams (200 questions)
- **Real-Time Progress Indicators:** Transparent processing status using shadcn/ui progress components to maintain user engagement

**Why This Solution Will Succeed:** By prioritizing processing speed and user experience over perfect accuracy, we address the primary pain point that causes users to abandon competitor platforms. Our focus on the Next.js/Supabase ecosystem ensures scalable, maintainable growth.

**High-Level Vision:** Transform anyExamAi from a document processing tool into an intelligent study companion that learns from user patterns and generates increasingly personalized learning experiences.

## Target Users

### Primary User Segment: College Students in STEM Fields

**Profile:** 
- Age: 18-25
- Field: Computer Science, Engineering, Pre-Med, Business
- Tech-savvy with high expectations for digital tool performance
- Heavy study workload with multiple simultaneous courses

**Current Behaviors:**
- Upload study materials in various formats (PDFs, lecture slides, handwritten notes)
- Expect instant gratification, especially during exam periods
- Abandon tools that don't provide immediate value
- Share useful resources and tools with classmates

**Specific Needs:**
- Fast, reliable document processing during high-stress periods
- Support for mixed file types without format conversion hassles
- Practice exams that simulate real test conditions
- Tools that work seamlessly within their existing study workflow

**Goals:** Maximize study efficiency, improve test performance, reduce time spent on manual preparation tasks

### Secondary User Segment: Graduate Students and Professional Learners

**Profile:**
- Age: 25-35
- Advanced degree seekers or professional certification candidates
- Balancing study with work/family responsibilities
- Higher willingness to pay for premium features

**Specific Needs:**
- Advanced question types and difficulty levels
- Longer, comprehensive exam formats
- Integration with professional development goals
- Higher quality thresholds for generated content

## Goals & Success Metrics

### Business Objectives
- **User Acquisition:** 1,000 active users within 6 months
- **Revenue Target:** $10,000 MRR by month 12 through tiered subscriptions
- **Processing Efficiency:** Sub-30 second average processing time for standard documents
- **User Retention:** 60% monthly active user retention rate
- **Cost Management:** Maintain API costs below 40% of revenue

### User Success Metrics
- **Time Savings:** Average 2+ hours saved per study session compared to manual creation
- **Engagement Rate:** 80%+ completion rate for generated exams
- **Accuracy Satisfaction:** 85%+ user satisfaction with question quality and relevance
- **Format Adoption:** 70% of users prefer interactive web exams over PDF downloads

### Key Performance Indicators (KPIs)
- **Processing Success Rate:** 95%+ successful document processing without errors
- **User Activation Rate:** 70% of users generate their first exam within 24 hours of signup
- **Premium Conversion:** 15% conversion rate from free to paid tiers
- **Support Ticket Volume:** <2% of sessions require customer support intervention

## MVP Scope

### Core Features (Must Have)
- **Document Upload & Processing:** Support for PDF (PDF.js), DOCX (mammoth.js), images (OCR), and web links (Cheerio/Playwright scraping) with progress indicators
- **AI-Powered Exam Generation:** OpenAI embeddings API for vector storage and similarity search, Claude API for intelligent question generation from relevant document chunks
- **Variable Exam Lengths:** User-selectable question counts (5-50 questions for MVP)
- **Interactive Web Interface:** Dynamic exam-taking experience with immediate feedback
- **Basic User Management:** Account creation, authentication, and exam history via Supabase Auth
- **Real-Time Progress Tracking:** Visual indicators during document processing and exam generation

### Out of Scope for MVP
- Collaborative exam creation and sharing features
- Advanced analytics and performance tracking
- Multi-modal processing (audio, video content)
- Institutional integrations or white-label solutions
- Advanced adaptive difficulty algorithms
- Mobile app development

### MVP Success Criteria
Users can successfully upload a document, generate a practice exam, and complete it in an interactive web interface within 3 minutes of initial upload, with 90% of users rating the experience as "satisfactory" or better.

## Post-MVP Vision

### Phase 2 Features
- **Multi-Language Support:** Full internationalization with next-intl supporting major student languages (Spanish, French, German, Chinese, Japanese)
- **Collaborative Study Tools:** Real-time exam sharing and group study sessions using Supabase Realtime
- **Advanced Analytics:** Performance tracking, knowledge gap identification, and study recommendations
- **Enhanced Processing:** Multi-modal support for audio transcriptions and video content extraction
- **Social Features:** Exam template sharing, study group integration, leaderboards

### Long-term Vision
Transform anyExamAi into a comprehensive AI-powered learning companion that adapts to individual learning styles, integrates with institutional systems, and becomes an essential tool for academic success across multiple educational levels.

### Expansion Opportunities
- **B2B Institutional Sales:** White-label solutions for universities and training organizations
- **Professional Certification Market:** Specialized tools for industry certifications and professional development
- **International Markets:** Comprehensive multi-language support with next-intl for global student populations
- **Adjacent EdTech Tools:** Study scheduling, note organization, and academic planning integrations

## Technical Considerations

### Platform Requirements
- **Target Platforms:** Web-first responsive design, optimized for desktop and mobile browsers
- **Browser/OS Support:** Chrome, Firefox, Safari, Edge; Windows, macOS, iOS, Android
- **Performance Requirements:** <30 second document processing, <2 second page load times, 99.5% uptime

### Technology Preferences
- **Frontend:** Next.js 15 (App Router) with React 19, TypeScript (strict mode), Tailwind CSS v3.4.17 with RTL/LTR support, shadcn/ui components
- **Backend:** Next.js 15 App Router API routes, Supabase (PostgreSQL + Auth + Storage + Realtime), Prisma ORM, tRPC for type-safe APIs
- **Database:** Supabase PostgreSQL with pgvector extension for OpenAI embedding storage and similarity search
- **State Management:** Zustand + TanStack Query (React Query) for efficient data fetching and caching
- **Document Processing:** Server-side parsing (PDF.js, mammoth.js for DOCX) and web scraping (Cheerio/Playwright)
- **Internationalization:** next-intl for comprehensive multi-language support
- **Payments:** Stripe integration for subscription management
- **Email Services:** Resend for transactional emails
- **Hosting/Infrastructure:** Vercel for frontend, Supabase for backend services and database

### Architecture Considerations
- **Repository Structure:** Next.js 15 App Router monorepo with tRPC API layer and Prisma schema organization
- **Service Architecture:** Serverless-first with Supabase backend services, Vercel edge functions, and type-safe tRPC procedures
- **Integration Requirements:** Claude API (exam generation), OpenAI API (embeddings), Stripe (payments), Resend (emails)
- **Data Layer:** Prisma ORM with Supabase PostgreSQL, optimized queries with TanStack Query caching
- **Real-time Features:** Supabase Realtime for collaborative features and live progress tracking
- **Security/Compliance:** Educational data privacy compliance, secure document handling, API key management, Supabase Auth integration

## Constraints & Assumptions

### Constraints
- **Budget:** Bootstrap/self-funded through initial revenue generation
- **Timeline:** 3-month MVP development timeline with single developer
- **Resources:** Solo developer with full-stack Next.js/Supabase expertise
- **Technical:** Limited to Supabase/Vercel ecosystem to minimize complexity and operational overhead

### Key Assumptions
- Students will pay $10-30/month for reliable, fast exam generation tools
- Both Claude API and OpenAI embedding costs will remain stable and predictable during scaling phase
- Supabase services (Auth, Realtime, Storage) can handle concurrent user sessions at required scale
- Next.js 15 App Router with tRPC provides sufficient performance for real-time features
- Educational fair use provides sufficient legal protection for document processing
- Prisma ORM with Supabase PostgreSQL can efficiently handle vector similarity searches at scale
- International students prefer localized interfaces (next-intl) over English-only tools
- Students prefer web-based tools over native mobile apps for study activities

## Risks & Open Questions

### Key Risks
- **Multi-API Dependency:** Critical dependence on Claude API, OpenAI API, and Supabase services creates compound availability and cost risks
- **Performance Bottlenecks:** tRPC with Prisma ORM may not scale efficiently for complex vector similarity queries during peak usage
- **Legal Compliance:** Potential copyright issues with textbook and proprietary document processing across multiple languages
- **Localization Complexity:** next-intl implementation for complex educational content may require extensive translation and cultural adaptation
- **Competitive Response:** Major EdTech companies or universities could develop similar solutions with more resources

### Open Questions
- How will major universities react to students using AI-generated practice exams?
- What's the optimal balance between processing speed and question quality for user satisfaction?
- How can legal compliance become a competitive advantage rather than a constraint?
- What pricing model maximizes both accessibility and revenue sustainability across different international markets?
- Which languages should be prioritized for initial next-intl localization based on student demographics?
- How will cultural differences in educational approaches affect exam generation preferences?

### Areas Needing Further Research
- Educational fair use legal boundaries and best practices across different countries
- Competitive landscape analysis of existing exam generation and EdTech platforms
- University institutional policies regarding AI-assisted study tools globally
- User acquisition strategies and cost-effective marketing channels for international college students
- Localization requirements for educational content in different cultural contexts
- Performance optimization strategies for tRPC and Prisma with large-scale vector operations

## Appendices

### A. Research Summary

**Brainstorming Session Key Findings (September 1, 2025):**
- Processing speed is more critical than perfect accuracy for student users during high-stress periods
- Multiple file format support is a user expectation, not optional feature
- Interactive formats provide significantly more value than static PDF outputs
- Social and collaborative features could differentiate from individual-focused competitors
- Next.js/Supabase architectural decisions directly impact business model sustainability

**Priority Insights:**
- Student tolerance for processing delays is extremely low during exam periods
- Crisis planning (legal, technical, financial) should inform architectural decisions from the start
- Feature combinations create more value than isolated capabilities

### B. Stakeholder Input
- **Primary Developer:** Confirmed technical feasibility within Next.js/Supabase ecosystem
- **Target Users (Informal feedback):** Processing speed and multi-format support identified as primary concerns
- **Business Analysis:** Revenue potential validated through subscription model research

### C. References
- Brainstorming Session Results: `docs/brainstorming-session-results.md`
- BMAD-METHOD™ framework insights and competitive analysis recommendations
- Next.js and Supabase documentation for technical implementation guidance

## Next Steps

### Immediate Actions
1. **Technical Architecture Setup:** Initialize Next.js 15 App Router project with Supabase, Prisma ORM, tRPC, and Zustand state management
2. **Document Processing Pipeline:** Implement PDF.js, mammoth.js, Cheerio/Playwright parsing with OpenAI embeddings and pgvector storage via Prisma
3. **Type-Safe API Layer:** Set up tRPC procedures for document processing, user management, and exam generation with full TypeScript coverage
4. **Multi-Language Foundation:** Configure next-intl for internationalization with initial English/Spanish support
5. **MVP UI Development:** Create shadcn/ui components with RTL/LTR support, Stripe integration, and TanStack Query data fetching
6. **Testing & Email Setup:** Establish automated testing framework and Resend email service integration

### PM Handoff

This Project Brief provides the full context for anyExamAi. Please start in 'PRD Generation Mode', review the brief thoroughly to work with the user to create the PRD section by section as the template indicates, asking for any necessary clarification or suggesting improvements.

---

*Document generated using BMAD™ Core Business Analyst framework*