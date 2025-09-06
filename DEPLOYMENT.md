# Deployment Guide

## Environment Variables Setup

This application requires several environment variables to be configured in Vercel for production deployment.

### Required Environment Variables

#### Database Configuration
```bash
# PostgreSQL connection string from Supabase
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres"
DIRECT_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres"
```

#### Supabase Configuration
```bash
# Public URL and anonymous key (safe for client-side)
NEXT_PUBLIC_SUPABASE_URL="https://[PROJECT_REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

# Service role key (server-side only, keep secret)
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

#### Email Service (Resend)
```bash
# Resend API key for transactional emails
RESEND_API_KEY="re_AbCdEfGh_1234567890abcdef"
NEXT_PUBLIC_FROM_EMAIL="noreply@yourdomain.com"
```

#### AI Services
```bash
# OpenAI API key for GPT models
OPENAI_API_KEY="sk-proj-abcd1234..."

# Anthropic API key for Claude models
ANTHROPIC_API_KEY="sk-ant-api-abcd1234..."
```

#### Application Configuration
```bash
# NextAuth secret (generate with: openssl rand -base64 32)
NEXTAUTH_SECRET="your-random-32-char-secret-key"
NEXTAUTH_URL="https://your-domain.vercel.app"

# Environment
NODE_ENV="production"
NEXT_TELEMETRY_DISABLED="1"
```

### Optional Environment Variables

#### Monitoring (Sentry)
```bash
SENTRY_DSN="https://abc123@o123456.ingest.sentry.io/123456"
SENTRY_ORG="your-org-name"
SENTRY_PROJECT="anyexam-student"
```

#### Analytics
```bash
VERCEL_ANALYTICS_ID="your-analytics-id"
```

## Vercel Deployment Setup

### 1. Connect Repository
1. Log in to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click "New Project"
3. Import your Git repository
4. Select the framework preset: **Next.js**

### 2. Configure Build Settings
```json
{
  "framework": "nextjs",
  "buildCommand": "npm run build",
  "outputDirectory": ".next",
  "installCommand": "npm install"
}
```

### 3. Set Environment Variables
1. Go to your project settings in Vercel
2. Navigate to **Environment Variables**
3. Add each variable from the list above
4. Set appropriate environments:
   - **Production**: All variables
   - **Preview**: Same as production (for staging)
   - **Development**: Optional (use local .env.local)

### 4. Deploy
1. Push to your main branch
2. Vercel will automatically deploy
3. Check the health endpoint: `https://your-domain.vercel.app/api/health`

## Database Migration

After deployment, run database migrations:

```bash
# Using Vercel CLI locally
npx prisma migrate deploy

# Or set up a deployment script in package.json
npm run db:migrate
```

## Health Check

The application includes a health check endpoint:
- **URL**: `/api/health`
- **Method**: GET or HEAD
- **Response**: JSON with system status and service health

Example response:
```json
{
  "status": "healthy",
  "timestamp": "2025-09-03T15:00:00.000Z",
  "services": {
    "database": true,
    "storage": true
  },
  "version": "0.1.0",
  "environment": "production",
  "uptime": 1234.56
}
```

## Monitoring Setup

### Vercel Analytics
1. Enable in Vercel dashboard
2. Add `VERCEL_ANALYTICS_ID` environment variable
3. Analytics will automatically track page views and performance

### Sentry Error Tracking
1. Create a Sentry project
2. Add Sentry environment variables
3. Errors and performance metrics will be automatically captured

## Troubleshooting

### Common Issues
1. **Database connection errors**: Check DATABASE_URL format and credentials
2. **Authentication issues**: Verify Supabase keys and JWT secret
3. **Email delivery failures**: Confirm Resend API key and domain setup
4. **Build failures**: Check TypeScript errors and dependency issues

### Debug Commands
```bash
# Check environment variables (locally)
npm run pre-deploy

# Test database connection
npm run db:generate

# Run type checking
npm run typecheck

# Test build process
npm run build
```