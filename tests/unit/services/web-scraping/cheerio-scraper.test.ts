import { describe, it, expect } from 'vitest';
import { CheerioScrapingService } from '../../../../src/lib/services/web-scraping/cheerio-scraper';

describe('CheerioScrapingService', () => {
  let cheerioService: CheerioScrapingService;

  beforeEach(() => {
    cheerioService = new CheerioScrapingService();
  });

  describe('Content Extraction', () => {
    it('should extract title from h1 tag', async () => {
      const html = `
        <html>
          <head><title>Page Title</title></head>
          <body>
            <h1>Main Article Title</h1>
            <p>Some content here.</p>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      expect(result.title).toBe('Main Article Title');
    });

    it('should extract description from meta tag', async () => {
      const html = `
        <html>
          <head>
            <meta name="description" content="This is a test article description">
            <title>Test Article</title>
          </head>
          <body>
            <h1>Test Article</h1>
            <p>Article content goes here.</p>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      expect(result.description).toBe('This is a test article description');
    });

    it('should extract structured content including headings and paragraphs', async () => {
      const html = `
        <html>
          <body>
            <main>
              <h1>Introduction</h1>
              <p>This is an introduction paragraph with meaningful content.</p>
              <h2>Section 1</h2>
              <p>This is section 1 content with educational material.</p>
              <ul>
                <li>Point 1</li>
                <li>Point 2</li>
              </ul>
              <h2>Section 2</h2>
              <p>This is section 2 content with more learning material.</p>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      
      // Check structured content
      expect(result.structuredContent).toBeDefined();
      expect(result.structuredContent.length).toBeGreaterThan(0);
      
      // Check for headings
      const headings = result.structuredContent.filter(item => item.type === 'heading');
      expect(headings.length).toBe(3); // h1 and 2 h2s
      expect(headings[0].text).toBe('Introduction');
      expect(headings[0].level).toBe(1);
      
      // Check for paragraphs
      const paragraphs = result.structuredContent.filter(item => item.type === 'paragraph');
      expect(paragraphs.length).toBeGreaterThan(2);
    });

    it('should remove unwanted elements', async () => {
      const html = `
        <html>
          <body>
            <header>Header content to remove</header>
            <nav>Navigation to remove</nav>
            <main>
              <h1>Main Content Title</h1>
              <p>This is the main educational content that should remain.</p>
              <div class="advertisement">Ad content to remove</div>
              <p>More educational content.</p>
            </main>
            <aside class="sidebar">Sidebar to remove</aside>
            <footer>Footer to remove</footer>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      
      // Check that unwanted content is not in the extracted text
      expect(result.content).not.toContain('Header content to remove');
      expect(result.content).not.toContain('Navigation to remove');
      expect(result.content).not.toContain('Ad content to remove');
      expect(result.content).not.toContain('Sidebar to remove');
      expect(result.content).not.toContain('Footer to remove');
      
      // Check that main content remains
      expect(result.content).toContain('Main Content Title');
      expect(result.content).toContain('main educational content');
      expect(result.content).toContain('More educational content');
    });

    it('should prioritize educational content selectors', async () => {
      const html = `
        <html>
          <body>
            <div class="sidebar">Some sidebar content</div>
            <div class="lesson-content">
              <h1>Educational Lesson</h1>
              <p>This is educational content from a lesson that should be prioritized.</p>
              <p>More lesson content here with learning objectives.</p>
            </div>
            <main>
              <p>Some general main content</p>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      
      // Should prioritize lesson content over main content
      expect(result.content).toContain('Educational Lesson');
      expect(result.content).toContain('educational content from a lesson');
      expect(result.title).toBe('Educational Lesson');
    });
  });

  describe('Content Quality Assessment', () => {
    it('should assess high quality educational content', async () => {
      const html = `
        <html>
          <body>
            <main>
              <h1>Introduction to Machine Learning</h1>
              <p>Machine learning is a method of data analysis that automates analytical model building. This comprehensive guide will teach you the fundamental concepts and principles.</p>
              
              <h2>What is Machine Learning?</h2>
              <p>Machine learning is a branch of artificial intelligence that focuses on the development of algorithms. Students will learn how these algorithms can learn from and make predictions on data.</p>
              
              <h2>Key Concepts</h2>
              <ul>
                <li>Supervised Learning</li>
                <li>Unsupervised Learning</li>
                <li>Reinforcement Learning</li>
              </ul>
              
              <h2>Practice Exercises</h2>
              <p>Complete these exercises to reinforce your understanding of the material covered in this lesson.</p>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/ml-tutorial');
      
      // Check quality indicators
      expect(result.quality.score).toBeGreaterThan(5);
      expect(result.quality.indicators.has_meaningful_headings).toBe(true);
      expect(result.quality.indicators.has_sufficient_content).toBe(true);
      expect(result.quality.indicators.educational_indicators.length).toBeGreaterThan(0);
      
      // Should find educational keywords
      expect(result.quality.indicators.educational_indicators).toContain('learn');
      expect(result.quality.indicators.educational_indicators).toContain('lesson');
    });

    it('should assess low quality content', async () => {
      const html = `
        <html>
          <body>
            <main>
              <p>Short content</p>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.com/short');
      
      // Check quality indicators for low quality content
      expect(result.quality.score).toBeLessThan(5);
      expect(result.quality.indicators.has_meaningful_headings).toBe(false);
      expect(result.quality.indicators.has_sufficient_content).toBe(false);
    });
  });

  describe('Metadata Generation', () => {
    it('should generate comprehensive metadata', async () => {
      const html = `
        <html>
          <head>
            <title>Test Article</title>
            <meta name="description" content="Test description">
          </head>
          <body>
            <main>
              <h1>Main Heading</h1>
              <h2>Sub Heading</h2>
              <p>Content paragraph with sufficient length for testing.</p>
              <img src="test.jpg" alt="Test image">
              <a href="https://example.com">Test link</a>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      
      // Check metadata
      expect(result.metadata.extraction_method).toBe('CHEERIO');
      expect(result.metadata.scraped_content_length).toBeGreaterThan(0);
      expect(result.metadata.source_title).toBe('Main Heading');
      expect(result.metadata.source_description).toBe('Test description');
      expect(result.metadata.selectors_used).toBeDefined();
      expect(result.metadata.dom_elements_found).toBeGreaterThan(0);
      expect(result.metadata.images_found).toBe(1);
      expect(result.metadata.links_found).toBe(1);
      expect(result.metadata.headings_structure).toBeDefined();
      expect(result.metadata.headings_structure.length).toBe(2);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty HTML', async () => {
      const html = '<html><body></body></html>';

      const result = await cheerioService.extractContent(html, 'https://example.com/empty');
      
      expect(result.title).toBe('Untitled Document');
      expect(result.content).toBe('');
      expect(result.structuredContent).toEqual([]);
    });

    it('should handle HTML with only unwanted elements', async () => {
      const html = `
        <html>
          <body>
            <nav>Navigation</nav>
            <header>Header</header>
            <footer>Footer</footer>
            <script>console.log('script');</script>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.com/unwanted');
      
      expect(result.content.trim()).toBe('');
      expect(result.quality.score).toBeLessThanOrEqual(2);
    });

    it('should extract fallback description from first paragraph', async () => {
      const html = `
        <html>
          <body>
            <main>
              <h1>Article Title</h1>
              <p>This should become the description since there is no meta description tag in the HTML.</p>
              <p>This is a second paragraph.</p>
            </main>
          </body>
        </html>
      `;

      const result = await cheerioService.extractContent(html, 'https://example.edu/article');
      
      expect(result.description).toContain('This should become the description');
    });
  });
});