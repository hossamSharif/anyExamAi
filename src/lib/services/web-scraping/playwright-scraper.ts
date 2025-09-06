import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import type {
  ScrapingMethod,
  WebScrapingMetadata
} from '../../../types/web-scraping';
import { CheerioScrapingService, CheerioExtractionResult } from './cheerio-scraper';

/**
 * Playwright scraping options
 */
export interface PlaywrightScrapingOptions {
  waitForSelector?: string;
  waitForTimeout?: number;
  userAgent?: string;
  viewport?: { width: number; height: number };
  javascript?: boolean;
  screenshots?: boolean;
  interactions?: PlaywrightInteraction[];
}

/**
 * Interaction to perform on the page before scraping
 */
export interface PlaywrightInteraction {
  type: 'click' | 'scroll' | 'wait' | 'type' | 'hover';
  selector?: string;
  text?: string;
  delay?: number;
  scrollDistance?: number;
}

/**
 * Playwright-specific scraping metadata
 */
export interface PlaywrightScrapingMetadata extends WebScrapingMetadata {
  page_load_time: number;
  javascript_executed: boolean;
  screenshots_taken: string[];
  interactions_performed: PlaywrightInteraction[];
  dynamic_elements_loaded: number;
  spa_navigation_detected: boolean;
}

/**
 * PlaywrightScrapingService handles dynamic content scraping using Playwright
 * for JavaScript-rendered content and single-page applications
 */
export class PlaywrightScrapingService {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private cheerioService = new CheerioScrapingService();

  constructor() {}

  /**
   * Scrapes dynamic content from a URL using Playwright
   */
  async scrapeContent(
    url: string,
    options: PlaywrightScrapingOptions = {}
  ): Promise<CheerioExtractionResult> {
    const startTime = Date.now();
    
    try {
      await this.initBrowser();
      
      const page = await this.createPage(options);
      const html = await this.loadAndProcessPage(page, url, options);
      
      // Use Cheerio to extract content from the rendered HTML
      const result = await this.cheerioService.extractContent(html, url);
      
      // Enhance metadata with Playwright-specific information
      const playwrightMetadata = this.createPlaywrightMetadata(
        result.metadata,
        startTime,
        options
      );
      
      return {
        ...result,
        metadata: playwrightMetadata
      };
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Initializes Playwright browser
   */
  private async initBrowser(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      });
      
      this.context = await this.browser.newContext({
        userAgent: 'AnyExamAI Educational Content Scraper/1.0 (+https://anyexam.ai)',
        viewport: { width: 1200, height: 800 },
        ignoreHTTPSErrors: true
      });
    }
  }

  /**
   * Creates a new page with configured options
   */
  private async createPage(options: PlaywrightScrapingOptions): Promise<Page> {
    if (!this.context) {
      throw new Error('Browser context not initialized');
    }

    const page = await this.context.newPage();
    
    // Configure user agent if provided
    if (options.userAgent) {
      await page.setUserAgent(options.userAgent);
    }
    
    // Configure viewport if provided
    if (options.viewport) {
      await page.setViewportSize(options.viewport);
    }
    
    // Disable JavaScript if requested
    if (options.javascript === false) {
      await page.context().addInitScript(() => {
        // Minimal JavaScript disable - still allow basic functionality
        Object.defineProperty(window, 'location', { value: null, writable: false });
      });
    }
    
    // Set up request/response interceptors for performance
    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      
      // Block unnecessary resources to speed up loading
      if (['image', 'font', 'media'].includes(resourceType)) {
        route.abort();
      } else {
        route.continue();
      }
    });

    return page;
  }

  /**
   * Loads the page and processes dynamic content
   */
  private async loadAndProcessPage(
    page: Page,
    url: string,
    options: PlaywrightScrapingOptions
  ): Promise<string> {
    // Navigate to the URL
    await page.goto(url, {
      waitUntil: 'networkidle',
      timeout: options.waitForTimeout || 30000
    });
    
    // Wait for specific selector if provided
    if (options.waitForSelector) {
      try {
        await page.waitForSelector(options.waitForSelector, {
          timeout: options.waitForTimeout || 30000
        });
      } catch (error) {
        console.warn(`Selector ${options.waitForSelector} not found within timeout`);
      }
    }
    
    // Perform interactions if specified
    if (options.interactions && options.interactions.length > 0) {
      await this.performInteractions(page, options.interactions);
    }
    
    // Handle common dynamic content patterns
    await this.handleDynamicContent(page);
    
    // Take screenshot if requested
    if (options.screenshots) {
      try {
        await page.screenshot({
          path: `screenshot-${Date.now()}.png`,
          fullPage: true
        });
      } catch (error) {
        console.warn('Screenshot capture failed:', error);
      }
    }
    
    // Get the final HTML after all dynamic content has loaded
    return await page.content();
  }

  /**
   * Performs specified interactions on the page
   */
  private async performInteractions(
    page: Page,
    interactions: PlaywrightInteraction[]
  ): Promise<void> {
    for (const interaction of interactions) {
      try {
        switch (interaction.type) {
          case 'click':
            if (interaction.selector) {
              await page.click(interaction.selector, {
                timeout: 5000
              });
              if (interaction.delay) {
                await page.waitForTimeout(interaction.delay);
              }
            }
            break;
            
          case 'scroll':
            if (interaction.scrollDistance) {
              await page.evaluate((distance) => {
                window.scrollBy(0, distance);
              }, interaction.scrollDistance);
            } else {
              // Scroll to bottom to trigger lazy loading
              await page.evaluate(() => {
                window.scrollTo(0, document.body.scrollHeight);
              });
            }
            await page.waitForTimeout(interaction.delay || 2000);
            break;
            
          case 'wait':
            await page.waitForTimeout(interaction.delay || 1000);
            break;
            
          case 'type':
            if (interaction.selector && interaction.text) {
              await page.fill(interaction.selector, interaction.text);
              if (interaction.delay) {
                await page.waitForTimeout(interaction.delay);
              }
            }
            break;
            
          case 'hover':
            if (interaction.selector) {
              await page.hover(interaction.selector);
              if (interaction.delay) {
                await page.waitForTimeout(interaction.delay);
              }
            }
            break;
        }
      } catch (error) {
        console.warn(`Interaction ${interaction.type} failed:`, error);
      }
    }
  }

  /**
   * Handles common dynamic content loading patterns
   */
  private async handleDynamicContent(page: Page): Promise<void> {
    // Look for common lazy loading indicators
    const lazyLoadSelectors = [
      '.loading',
      '.spinner',
      '[data-loading]',
      '.lazy-load',
      '.infinite-scroll'
    ];
    
    for (const selector of lazyLoadSelectors) {
      try {
        const element = await page.$(selector);
        if (element) {
          // Wait for loading indicator to disappear
          await page.waitForSelector(selector, {
            state: 'detached',
            timeout: 10000
          });
        }
      } catch (error) {
        // Continue if selector not found or timeout
      }
    }
    
    // Handle "Load More" buttons
    const loadMoreSelectors = [
      'button:has-text("Load More")',
      'button:has-text("Show More")',
      '.load-more',
      '.show-more',
      '[data-load-more]'
    ];
    
    for (const selector of loadMoreSelectors) {
      try {
        const button = await page.$(selector);
        if (button && await button.isVisible()) {
          await button.click();
          await page.waitForTimeout(2000); // Wait for content to load
        }
      } catch (error) {
        // Continue if button not found or not clickable
      }
    }
    
    // Handle infinite scroll
    try {
      let previousHeight = 0;
      let currentHeight = await page.evaluate(() => document.body.scrollHeight);
      let scrollAttempts = 0;
      const maxScrollAttempts = 5;
      
      while (currentHeight > previousHeight && scrollAttempts < maxScrollAttempts) {
        previousHeight = currentHeight;
        
        await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
        });
        
        await page.waitForTimeout(2000);
        currentHeight = await page.evaluate(() => document.body.scrollHeight);
        scrollAttempts++;
      }
      
      // Scroll back to top for better content extraction
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(1000);
    } catch (error) {
      console.warn('Dynamic content handling failed:', error);
    }
  }

  /**
   * Creates Playwright-specific metadata
   */
  private createPlaywrightMetadata(
    baseMetadata: any,
    startTime: number,
    options: PlaywrightScrapingOptions
  ): PlaywrightScrapingMetadata {
    const endTime = Date.now();
    
    return {
      ...baseMetadata,
      extraction_method: 'PLAYWRIGHT',
      page_load_time: endTime - startTime,
      javascript_executed: options.javascript !== false,
      screenshots_taken: options.screenshots ? [`screenshot-${Date.now()}.png`] : [],
      interactions_performed: options.interactions || [],
      dynamic_elements_loaded: 0, // Could be enhanced with element counting
      spa_navigation_detected: false // Could be enhanced with SPA detection
    };
  }

  /**
   * Determines if a URL requires Playwright (dynamic content)
   */
  static async requiresPlaywright(url: string): Promise<boolean> {
    // Simple heuristics to determine if content is likely dynamic
    const dynamicIndicators = [
      'react',
      'vue',
      'angular',
      'spa',
      'app',
      'dashboard',
      'admin'
    ];
    
    const lowerUrl = url.toLowerCase();
    return dynamicIndicators.some(indicator => lowerUrl.includes(indicator));
  }

  /**
   * Gets recommended interactions for common educational sites
   */
  static getEducationalSiteInteractions(url: string): PlaywrightInteraction[] {
    const interactions: PlaywrightInteraction[] = [];
    
    // Common patterns for educational sites
    if (url.includes('coursera.org') || url.includes('edx.org')) {
      interactions.push({
        type: 'scroll',
        delay: 2000
      });
      interactions.push({
        type: 'click',
        selector: 'button:has-text("Show more")',
        delay: 1000
      });
    }
    
    if (url.includes('khanacademy.org')) {
      interactions.push({
        type: 'wait',
        delay: 3000
      });
      interactions.push({
        type: 'scroll',
        scrollDistance: 1000,
        delay: 2000
      });
    }
    
    // Generic educational content interactions
    interactions.push({
      type: 'scroll',
      delay: 2000
    });
    
    return interactions;
  }

  /**
   * Cleanup browser resources
   */
  private async cleanup(): Promise<void> {
    try {
      if (this.context) {
        await this.context.close();
        this.context = null;
      }
      
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
    } catch (error) {
      console.warn('Browser cleanup failed:', error);
    }
  }

  /**
   * Public cleanup method
   */
  async close(): Promise<void> {
    await this.cleanup();
  }
}