import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PlaywrightScrapingService } from '../../../../src/lib/services/web-scraping/playwright-scraper';

// Mock Playwright
vi.mock('@playwright/test', () => ({
  chromium: {
    launch: vi.fn().mockResolvedValue({
      newContext: vi.fn().mockResolvedValue({
        newPage: vi.fn().mockResolvedValue({
          setUserAgent: vi.fn(),
          setViewportSize: vi.fn(),
          context: vi.fn().mockReturnValue({
            addInitScript: vi.fn()
          }),
          route: vi.fn(),
          goto: vi.fn().mockResolvedValue(undefined),
          waitForSelector: vi.fn().mockResolvedValue(undefined),
          content: vi.fn().mockResolvedValue(`
            <html>
              <head><title>Dynamic Content Test</title></head>
              <body>
                <div id="dynamic-content">
                  <h1>Dynamically Loaded Content</h1>
                  <p>This content was loaded via JavaScript.</p>
                </div>
              </body>
            </html>
          `),
          screenshot: vi.fn(),
          click: vi.fn(),
          fill: vi.fn(),
          hover: vi.fn(),
          waitForTimeout: vi.fn(),
          evaluate: vi.fn().mockResolvedValue(1000),
          $: vi.fn().mockResolvedValue(null),
          isVisible: vi.fn().mockResolvedValue(false),
          close: vi.fn()
        }),
        close: vi.fn()
      }),
      close: vi.fn()
    })
  }
}));

describe('PlaywrightScrapingService', () => {
  let playwrightService: PlaywrightScrapingService;

  beforeEach(() => {
    playwrightService = new PlaywrightScrapingService();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await playwrightService.close();
  });

  describe('Content Scraping', () => {
    it('should scrape dynamic content successfully', async () => {
      const url = 'https://example.edu/dynamic-course';
      
      const result = await playwrightService.scrapeContent(url);
      
      expect(result).toBeDefined();
      expect(result.title).toBe('Dynamically Loaded Content');
      expect(result.content).toContain('loaded via JavaScript');
      expect(result.metadata.extraction_method).toBe('PLAYWRIGHT');
    });

    it('should handle scraping options', async () => {
      const url = 'https://example.edu/interactive-lesson';
      const options = {
        waitForSelector: '#lesson-content',
        waitForTimeout: 10000,
        userAgent: 'Custom Educational Bot/1.0',
        viewport: { width: 1024, height: 768 },
        javascript: true,
        screenshots: true
      };
      
      const result = await playwrightService.scrapeContent(url, options);
      
      expect(result).toBeDefined();
      expect(result.metadata.javascript_executed).toBe(true);
      expect(result.metadata.page_load_time).toBeGreaterThan(0);
    });

    it('should perform interactions before scraping', async () => {
      const url = 'https://example.edu/expandable-content';
      const options = {
        interactions: [
          { type: 'click' as const, selector: '.expand-button', delay: 1000 },
          { type: 'scroll' as const, scrollDistance: 500, delay: 2000 },
          { type: 'wait' as const, delay: 1000 }
        ]
      };
      
      const result = await playwrightService.scrapeContent(url, options);
      
      expect(result).toBeDefined();
      expect(result.metadata.interactions_performed).toEqual(options.interactions);
    });

    it('should handle network errors gracefully', async () => {
      const { chromium } = await import('@playwright/test');
      const mockBrowser = await chromium.launch();
      const mockContext = await mockBrowser.newContext();
      const mockPage = await mockContext.newPage();
      
      // Mock page.goto to throw an error
      vi.mocked(mockPage.goto).mockRejectedValueOnce(new Error('Network timeout'));
      
      await expect(
        playwrightService.scrapeContent('https://invalid-url.example')
      ).rejects.toThrow();
    });
  });

  describe('Dynamic Content Detection', () => {
    it('should detect URLs that require Playwright', async () => {
      const dynamicUrls = [
        'https://react-app.example.edu/course',
        'https://vue-dashboard.university.edu/modules',
        'https://angular-spa.edu/learning',
        'https://app.learningplatform.com/course'
      ];
      
      for (const url of dynamicUrls) {
        const requiresPlaywright = await PlaywrightScrapingService.requiresPlaywright(url);
        expect(requiresPlaywright).toBe(true);
      }
    });

    it('should detect URLs that do not require Playwright', async () => {
      const staticUrls = [
        'https://wikipedia.org/wiki/Machine_Learning',
        'https://example.edu/static-article.html',
        'https://university.edu/course-catalog',
        'https://blog.education.com/learning-theory'
      ];
      
      for (const url of staticUrls) {
        const requiresPlaywright = await PlaywrightScrapingService.requiresPlaywright(url);
        expect(requiresPlaywright).toBe(false);
      }
    });
  });

  describe('Educational Site Interactions', () => {
    it('should provide Coursera-specific interactions', () => {
      const url = 'https://coursera.org/learn/machine-learning';
      const interactions = PlaywrightScrapingService.getEducationalSiteInteractions(url);
      
      expect(interactions).toBeDefined();
      expect(interactions.length).toBeGreaterThan(0);
      expect(interactions.some(i => i.type === 'scroll')).toBe(true);
    });

    it('should provide Khan Academy-specific interactions', () => {
      const url = 'https://khanacademy.org/computing/computer-science';
      const interactions = PlaywrightScrapingService.getEducationalSiteInteractions(url);
      
      expect(interactions).toBeDefined();
      expect(interactions.length).toBeGreaterThan(0);
      expect(interactions.some(i => i.type === 'wait')).toBe(true);
    });

    it('should provide generic educational interactions', () => {
      const url = 'https://university.edu/online-course';
      const interactions = PlaywrightScrapingService.getEducationalSiteInteractions(url);
      
      expect(interactions).toBeDefined();
      expect(interactions.length).toBeGreaterThan(0);
    });
  });

  describe('Metadata Generation', () => {
    it('should generate Playwright-specific metadata', async () => {
      const url = 'https://example.edu/dynamic-lesson';
      const options = {
        javascript: true,
        screenshots: true,
        interactions: [
          { type: 'scroll' as const, delay: 1000 }
        ]
      };
      
      const result = await playwrightService.scrapeContent(url, options);
      
      expect(result.metadata.extraction_method).toBe('PLAYWRIGHT');
      expect(result.metadata.page_load_time).toBeGreaterThan(0);
      expect(result.metadata.javascript_executed).toBe(true);
      expect(result.metadata.interactions_performed).toEqual(options.interactions);
    });
  });

  describe('Error Handling', () => {
    it('should cleanup resources on error', async () => {
      const { chromium } = await import('@playwright/test');
      const mockBrowser = await chromium.launch();
      const mockContext = await mockBrowser.newContext();
      
      // Mock an error during page creation
      vi.mocked(mockContext.newPage).mockRejectedValueOnce(new Error('Page creation failed'));
      
      await expect(
        playwrightService.scrapeContent('https://example.edu/test')
      ).rejects.toThrow();
      
      // Verify cleanup methods were called
      expect(mockContext.close).toHaveBeenCalled();
      expect(mockBrowser.close).toHaveBeenCalled();
    });

    it('should handle missing selectors gracefully', async () => {
      const url = 'https://example.edu/content';
      const options = {
        waitForSelector: '#non-existent-selector',
        waitForTimeout: 1000
      };
      
      // Should not throw error, just log warning
      const result = await playwrightService.scrapeContent(url, options);
      expect(result).toBeDefined();
    });
  });

  describe('Browser Management', () => {
    it('should close browser resources properly', async () => {
      const service = new PlaywrightScrapingService();
      
      // Perform a scraping operation to initialize browser
      await service.scrapeContent('https://example.edu/test');
      
      // Close should work without throwing
      await expect(service.close()).resolves.not.toThrow();
    });

    it('should handle multiple close calls gracefully', async () => {
      const service = new PlaywrightScrapingService();
      
      await service.scrapeContent('https://example.edu/test');
      
      // Multiple close calls should not throw
      await service.close();
      await expect(service.close()).resolves.not.toThrow();
    });
  });
});