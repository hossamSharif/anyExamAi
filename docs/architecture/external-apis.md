# External APIs

## Claude API

- **Purpose:** AI-powered exam question generation and answer evaluation using advanced language modeling
- **Documentation:** https://docs.anthropic.com/claude/reference/getting-started
- **Base URL(s):** https://api.anthropic.com/v1/
- **Authentication:** API Key authentication via `x-api-key` header
- **Rate Limits:** 1,000 requests/minute, 40,000 tokens/minute for Tier 1

**Key Endpoints Used:**
- `POST /messages` - Generate exam questions from content chunks
- `POST /messages` - Evaluate short answer responses with scoring
- `POST /messages` - Create explanations for incorrect answers

**Integration Notes:** 
- Implement request batching for multiple questions to optimize token usage and stay under 40% revenue cost target
- Use structured prompts with content chunk context for consistent question quality
- Implement retry logic with exponential backoff for rate limit handling
- Cache common question patterns to reduce API calls

## OpenAI Embeddings API

- **Purpose:** Generate semantic vector embeddings for both uploaded documents and curated content
- **Documentation:** https://platform.openai.com/docs/api-reference/embeddings
- **Base URL(s):** https://api.openai.com/v1/
- **Authentication:** Bearer token authentication
- **Rate Limits:** 3,000 requests/minute for text-embedding-3-small

**Key Endpoints Used:**
- `POST /embeddings` - Generate embeddings for document chunks during processing
- `POST /embeddings` - Create embeddings for search queries in curated content

**Integration Notes:**
- Use `text-embedding-3-small` model for cost optimization while maintaining quality
- Batch multiple text chunks in single requests (up to 2048 inputs per request)
- Implement embedding caching to avoid reprocessing identical content
- Pre-compute all curated content embeddings during database seeding

## Supabase Platform APIs

- **Purpose:** Comprehensive backend services including authentication, database, storage, and real-time subscriptions
- **Documentation:** https://supabase.com/docs/reference/javascript
- **Base URL(s):** https://{project-ref}.supabase.co/
- **Authentication:** JWT tokens and service role key
- **Rate Limits:** Varies by plan, generally 500 requests/second

**Key Endpoints Used:**
- `POST /auth/v1/signup` - User registration with email verification
- `POST /auth/v1/token` - Session management and token refresh  
- `POST /storage/v1/object/{bucket}` - Document upload and retrieval
- `GET /rest/v1/{table}` - Database queries with PostgREST
- `WebSocket /realtime/v1` - Real-time progress updates

**Integration Notes:**
- Use Row Level Security (RLS) policies for data isolation between users
- Implement connection pooling for database operations during peak usage
- Leverage Supabase Edge Functions for document processing workflows
- Use Supabase Realtime for WebSocket-based progress tracking

## Resend Email API

- **Purpose:** Transactional email delivery for user verification, notifications, and exam results
- **Documentation:** https://resend.com/docs/api-reference
- **Base URL(s):** https://api.resend.com/
- **Authentication:** API Key via `Authorization: Bearer` header
- **Rate Limits:** 100 emails/second for Pro plan

**Key Endpoints Used:**
- `POST /emails` - Send email verification during registration
- `POST /emails` - Deliver exam completion notifications with results
- `POST /emails` - Send weekly progress summaries to engaged users

**Integration Notes:**
- Use email templates for consistent branding and accessibility
- Implement webhook handling for delivery status tracking
- Queue email sending during peak periods to respect rate limits
- Include unsubscribe links for compliance with email regulations

## Vercel Analytics API

- **Purpose:** Performance monitoring and user analytics for optimization insights
- **Documentation:** https://vercel.com/docs/analytics/web-analytics
- **Base URL(s):** Built into Vercel deployment platform
- **Authentication:** Integrated with Vercel project
- **Rate Limits:** No explicit limits, usage-based pricing

**Key Endpoints Used:**
- Built-in web vitals tracking for Core Web Vitals monitoring
- Custom event tracking for exam completion rates and user engagement
- Performance monitoring for API response times and error rates

**Integration Notes:**
- Automatic integration with Next.js deployment on Vercel
- Custom events for tracking exam generation success rates
- Performance budgets aligned with sub-30 second processing targets
- Privacy-compliant analytics without personal data collection
