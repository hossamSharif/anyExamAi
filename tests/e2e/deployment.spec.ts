import { test, expect } from '@playwright/test'

// End-to-end deployment verification tests
test.describe('Deployment E2E Tests', () => {
  test.describe('Landing Page', () => {
    test('loads successfully and displays key elements', async ({ page }) => {
      await page.goto('/')
      
      // Check page title and main heading
      await expect(page).toHaveTitle(/AnyExam AI/i)
      await expect(page.locator('h1')).toContainText('AnyExam AI')
      await expect(page.locator('h1')).toContainText('Student Portal')
      
      // Check for authentication buttons
      await expect(page.getByRole('link', { name: /sign in/i })).toBeVisible()
      await expect(page.getByRole('link', { name: /create/i })).toBeVisible()
    })

    test('has responsive design on mobile', async ({ page, isMobile }) => {
      await page.goto('/')
      
      // Test mobile-specific behaviors
      if (isMobile) {
        // Check that buttons stack vertically on mobile
        const buttons = page.locator('div').filter({ has: page.getByRole('link', { name: /sign in/i }) })
        await expect(buttons).toHaveClass(/flex-col/)
      }
    })

    test('displays feature cards', async ({ page }) => {
      await page.goto('/')
      
      // Check for feature cards
      await expect(page.getByText('Document Upload')).toBeVisible()
      await expect(page.getByText('AI-Generated Questions')).toBeVisible()
      await expect(page.getByText('Instant Feedback')).toBeVisible()
      await expect(page.getByText('Progress Tracking')).toBeVisible()
      await expect(page.getByText('Adaptive Learning')).toBeVisible()
      await expect(page.getByText('Study Analytics')).toBeVisible()
    })

    test('shows "How It Works" section', async ({ page }) => {
      await page.goto('/')
      
      await expect(page.getByText('How It Works')).toBeVisible()
      await expect(page.getByText('Upload Documents')).toBeVisible()
      await expect(page.getByText('AI Creates Exams')).toBeVisible()
      await expect(page.getByText('Learn & Improve')).toBeVisible()
    })
  })

  test.describe('Authentication Flow', () => {
    test('navigates to login page', async ({ page }) => {
      await page.goto('/')
      
      await page.getByRole('link', { name: /sign in/i }).first().click()
      
      await expect(page).toHaveURL(/.*\/login/)
      await expect(page.locator('h1, h2')).toContainText(/sign in|login/i)
    })

    test('navigates to registration page', async ({ page }) => {
      await page.goto('/')
      
      await page.getByRole('link', { name: /create account|register/i }).first().click()
      
      await expect(page).toHaveURL(/.*\/register/)
      await expect(page.locator('h1, h2')).toContainText(/create account|register/i)
    })

    test('login form is properly rendered', async ({ page }) => {
      await page.goto('/login')
      
      // Check for form elements
      await expect(page.getByLabel(/email/i)).toBeVisible()
      await expect(page.getByLabel(/password/i)).toBeVisible()
      await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
    })

    test('registration form is properly rendered', async ({ page }) => {
      await page.goto('/register')
      
      // Check for form elements
      await expect(page.getByLabel(/email/i)).toBeVisible()
      await expect(page.getByLabel(/^password$/i)).toBeVisible()
      await expect(page.getByLabel(/confirm password/i)).toBeVisible()
      await expect(page.getByRole('button', { name: /create account/i })).toBeVisible()
    })
  })

  test.describe('Health Check Integration', () => {
    test('health endpoint returns valid response', async ({ request }) => {
      const response = await request.get('/api/health')
      
      expect(response.status()).toBe(200)
      
      const data = await response.json()
      
      expect(data).toHaveProperty('status')
      expect(data).toHaveProperty('timestamp')
      expect(data).toHaveProperty('services')
      expect(['healthy', 'degraded', 'unhealthy']).toContain(data.status)
    })

    test('monitoring endpoint returns metrics', async ({ request }) => {
      const response = await request.get('/api/monitoring')
      
      expect([200, 401, 403]).toContain(response.status())
      
      if (response.status() === 200) {
        const data = await response.json()
        expect(data).toHaveProperty('health')
        expect(data).toHaveProperty('metrics')
        expect(data).toHaveProperty('performance')
      }
    })
  })

  test.describe('Performance', () => {
    test('landing page loads within performance budget', async ({ page }) => {
      const startTime = Date.now()
      
      await page.goto('/', { waitUntil: 'networkidle' })
      
      const loadTime = Date.now() - startTime
      
      // Should load within 10 seconds
      expect(loadTime).toBeLessThan(10000)
    })

    test('health check is fast', async ({ request }) => {
      const startTime = Date.now()
      
      const response = await request.get('/api/health')
      
      const responseTime = Date.now() - startTime
      
      expect(response.status()).toBe(200)
      expect(responseTime).toBeLessThan(5000) // Should respond within 5 seconds
    })
  })

  test.describe('Security', () => {
    test('protected routes redirect to login', async ({ page }) => {
      // Try to access dashboard without authentication
      await page.goto('/dashboard')
      
      // Should redirect to login
      await expect(page).toHaveURL(/.*\/login/)
    })

    test('health endpoint has security headers', async ({ request }) => {
      const response = await request.get('/api/health')
      
      expect(response.headers()['cache-control']).toBe('no-cache, no-store, must-revalidate')
      expect(response.headers()['pragma']).toBe('no-cache')
      expect(response.headers()['expires']).toBe('0')
    })
  })

  test.describe('Accessibility', () => {
    test('landing page has proper heading hierarchy', async ({ page }) => {
      await page.goto('/')
      
      // Check for proper heading structure
      const h1 = page.locator('h1')
      const h2 = page.locator('h2')
      const h3 = page.locator('h3')
      
      await expect(h1).toHaveCount(1) // Should have exactly one H1
      await expect(h2.first()).toBeVisible() // Should have H2s
      await expect(h3.first()).toBeVisible() // Should have H3s
    })

    test('forms have proper labels', async ({ page }) => {
      await page.goto('/login')
      
      // Check that form inputs have associated labels
      const emailInput = page.getByLabel(/email/i)
      const passwordInput = page.getByLabel(/password/i)
      
      await expect(emailInput).toBeVisible()
      await expect(passwordInput).toBeVisible()
    })

    test('buttons have accessible text', async ({ page }) => {
      await page.goto('/')
      
      // Check that buttons have meaningful text
      const signInButton = page.getByRole('link', { name: /sign in/i })
      const createAccountButton = page.getByRole('link', { name: /create/i })
      
      await expect(signInButton).toBeVisible()
      await expect(createAccountButton).toBeVisible()
    })
  })

  test.describe('Cross-browser Compatibility', () => {
    test('works in different viewports', async ({ page }) => {
      // Test different screen sizes
      const viewports = [
        { width: 375, height: 667 },  // Mobile
        { width: 768, height: 1024 }, // Tablet
        { width: 1920, height: 1080 } // Desktop
      ]

      for (const viewport of viewports) {
        await page.setViewportSize(viewport)
        await page.goto('/')
        
        // Key elements should be visible at all sizes
        await expect(page.locator('h1')).toBeVisible()
        await expect(page.getByRole('link', { name: /sign in/i })).toBeVisible()
      }
    })
  })
})