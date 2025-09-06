// Configuration object following coding standards - never access process.env directly
const config = {
  app: {
    url: process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '1.0.0',
  },
  database: {
    url: process.env.DATABASE_URL!,
    directUrl: process.env.DIRECT_URL || process.env.DATABASE_URL!,
  },
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  },
  auth: {
    nextAuthSecret: process.env.NEXTAUTH_SECRET!,
    nextAuthUrl: process.env.NEXTAUTH_URL!,
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY!,
    fromEmail: process.env.NEXT_PUBLIC_FROM_EMAIL || 'noreply@example.com',
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY!,
    fromEmail: process.env.NEXT_PUBLIC_FROM_EMAIL || 'noreply@example.com',
  },
  ai: {
    openaiApiKey: process.env.OPENAI_API_KEY,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  },
  monitoring: {
    sentryDsn: process.env.SENTRY_DSN,
    sentryOrg: process.env.SENTRY_ORG,
    sentryProject: process.env.SENTRY_PROJECT,
  },
  analytics: {
    vercelAnalyticsId: process.env.VERCEL_ANALYTICS_ID,
  },
} as const

export { config }