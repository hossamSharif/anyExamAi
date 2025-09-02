# Development Workflow

## Local Development Setup

### Prerequisites

```bash
# Install Node.js 18+ and npm
node --version  # Should be 18+
npm --version   # Should be 9+

# Install Supabase CLI
npm install -g supabase

# Verify installations
supabase --version
```

### Initial Setup

```bash
# Clone repository and install dependencies
git clone <repository-url> anyExamAi
cd anyExamAi
npm install

# Setup environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase and API keys

# Initialize Supabase local development
supabase init
supabase start

# Run database migrations
npm run db:migrate

# Seed development data
npm run db:seed
```

### Development Commands

```bash
# Start all services
npm run dev

# Start frontend only
npm run dev:web

# Start backend only
npm run dev:api

# Run tests
npm run test        # All tests
npm run test:unit   # Unit tests only
npm run test:e2e    # E2E tests only
```

## Environment Configuration

### Required Environment Variables

```bash
# Frontend (.env.local)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Backend (.env)
DATABASE_URL=your_postgres_connection_string
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
CLAUDE_API_KEY=your_claude_api_key
OPENAI_API_KEY=your_openai_api_key

# Shared
RESEND_API_KEY=your_resend_api_key
NODE_ENV=development
```
