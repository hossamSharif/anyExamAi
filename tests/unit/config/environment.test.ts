import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock environment variables
const mockEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  NEXTAUTH_SECRET: 'test-secret',
  NEXTAUTH_URL: 'http://localhost:3000',
  RESEND_API_KEY: 'test-resend-key',
  NEXT_PUBLIC_FROM_EMAIL: 'test@example.com'
}

// Mock process.env
vi.stubGlobal('process', {
  ...process,
  env: { ...process.env, ...mockEnv }
})

describe('Environment Configuration', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  describe('Config Loading', () => {
    it('loads all required configuration values', async () => {
      const { config } = await import('@/lib/config')
      
      expect(config.app.environment).toBe('test')
      expect(config.database.url).toBe(mockEnv.DATABASE_URL)
      expect(config.supabase.url).toBe(mockEnv.NEXT_PUBLIC_SUPABASE_URL)
      expect(config.supabase.anonKey).toBe(mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      expect(config.supabase.serviceRoleKey).toBe(mockEnv.SUPABASE_SERVICE_ROLE_KEY)
      expect(config.auth.nextAuthSecret).toBe(mockEnv.NEXTAUTH_SECRET)
      expect(config.auth.nextAuthUrl).toBe(mockEnv.NEXTAUTH_URL)
      expect(config.email.resendApiKey).toBe(mockEnv.RESEND_API_KEY)
      expect(config.email.fromEmail).toBe(mockEnv.NEXT_PUBLIC_FROM_EMAIL)
    })

    it('provides default values for optional configuration', async () => {
      const { config } = await import('@/lib/config')
      
      expect(config.app.version).toBeDefined()
      expect(config.database.directUrl).toBeDefined()
      expect(config.email.fromEmail).toBeDefined()
    })

    it('handles missing optional environment variables', async () => {
      // Test with minimal required env vars only
      vi.stubGlobal('process', {
        ...process,
        env: {
          NODE_ENV: 'test',
          DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
          NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
          SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
          NEXTAUTH_SECRET: 'test-secret',
          NEXTAUTH_URL: 'http://localhost:3000',
          RESEND_API_KEY: 'test-resend-key'
        }
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.ai.openaiApiKey).toBeUndefined()
      expect(config.ai.anthropicApiKey).toBeUndefined()
      expect(config.monitoring.sentryDsn).toBeUndefined()
      expect(config.analytics.vercelAnalyticsId).toBeUndefined()
    })
  })

  describe('Environment-specific Behavior', () => {
    it('behaves correctly in development environment', async () => {
      vi.stubGlobal('process', {
        ...process,
        env: { ...mockEnv, NODE_ENV: 'development' }
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.app.environment).toBe('development')
    })

    it('behaves correctly in production environment', async () => {
      vi.stubGlobal('process', {
        ...process,
        env: { ...mockEnv, NODE_ENV: 'production' }
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.app.environment).toBe('production')
    })

    it('handles missing NODE_ENV', async () => {
      const envWithoutNodeEnv = { ...mockEnv }
      delete envWithoutNodeEnv.NODE_ENV

      vi.stubGlobal('process', {
        ...process,
        env: envWithoutNodeEnv
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.app.environment).toBe('development') // Default fallback
    })
  })

  describe('URL Configuration', () => {
    it('uses NEXTAUTH_URL as primary app URL', async () => {
      const { config } = await import('@/lib/config')
      
      expect(config.app.url).toBe(mockEnv.NEXTAUTH_URL)
    })

    it('falls back to NEXT_PUBLIC_APP_URL if NEXTAUTH_URL is not set', async () => {
      const envWithoutNextAuth = { ...mockEnv }
      delete envWithoutNextAuth.NEXTAUTH_URL
      envWithoutNextAuth.NEXT_PUBLIC_APP_URL = 'https://app.example.com'

      vi.stubGlobal('process', {
        ...process,
        env: envWithoutNextAuth
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.app.url).toBe('https://app.example.com')
    })

    it('uses localhost default when no URL is configured', async () => {
      const envWithoutUrls = { ...mockEnv }
      delete envWithoutUrls.NEXTAUTH_URL
      delete envWithoutUrls.NEXT_PUBLIC_APP_URL

      vi.stubGlobal('process', {
        ...process,
        env: envWithoutUrls
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.app.url).toBe('http://localhost:3000')
    })
  })

  describe('Database Configuration', () => {
    it('uses DIRECT_URL when provided', async () => {
      const envWithDirectUrl = { 
        ...mockEnv, 
        DIRECT_URL: 'postgresql://direct:connection@localhost:5432/direct' 
      }

      vi.stubGlobal('process', {
        ...process,
        env: envWithDirectUrl
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.database.directUrl).toBe('postgresql://direct:connection@localhost:5432/direct')
    })

    it('falls back to DATABASE_URL for direct connection', async () => {
      const { config } = await import('@/lib/config')
      
      expect(config.database.directUrl).toBe(mockEnv.DATABASE_URL)
    })
  })

  describe('Email Configuration', () => {
    it('provides default from email when not configured', async () => {
      const envWithoutFromEmail = { ...mockEnv }
      delete envWithoutFromEmail.NEXT_PUBLIC_FROM_EMAIL

      vi.stubGlobal('process', {
        ...process,
        env: envWithoutFromEmail
      })

      vi.resetModules()
      const { config } = await import('@/lib/config')
      
      expect(config.email.fromEmail).toBe('noreply@example.com')
    })
  })

  describe('Configuration Validation', () => {
    it('has immutable config object', async () => {
      const { config } = await import('@/lib/config')
      
      // Attempt to modify config should not work (due to 'as const')
      expect(() => {
        // @ts-ignore - Testing runtime immutability
        config.app.environment = 'modified'
      }).toThrow()
    })

    it('exposes correct configuration structure', async () => {
      const { config } = await import('@/lib/config')
      
      expect(config).toHaveProperty('app')
      expect(config).toHaveProperty('database')
      expect(config).toHaveProperty('supabase')
      expect(config).toHaveProperty('auth')
      expect(config).toHaveProperty('email')
      expect(config).toHaveProperty('ai')
      expect(config).toHaveProperty('monitoring')
      expect(config).toHaveProperty('analytics')
    })
  })
})