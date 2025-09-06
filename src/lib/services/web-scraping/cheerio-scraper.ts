import * as cheerio from 'cheerio';
import type {
  ScrapingMethod,
  WebScrapingMetadata
} from '../../../types/web-scraping';

/**
 * Content extraction result from Cheerio scraping
 */
export interface CheerioExtractionResult {
  title: string;
  description: string;
  content: string;
  metadata: CheerioScrapingMetadata;
  structuredContent: StructuredContent[];
  quality: ContentQuality;
}

/**
 * Cheerio-specific scraping metadata
 */
export interface CheerioScrapingMetadata extends WebScrapingMetadata {
  selectors_used: string[];
  dom_elements_found: number;
  text_nodes_extracted: number;
  images_found: number;
  links_found: number;
  headings_structure: HeadingStructure[];
}

/**
 * Structured content extracted from the page
 */
export interface StructuredContent {
  type: 'heading' | 'paragraph' | 'list' | 'table' | 'blockquote' | 'code';
  level?: number; // For headings
  text: string;
  html?: string;
  attributes?: Record<string, string>;
  children?: StructuredContent[];
}

/**
 * Heading structure for document outline
 */
export interface HeadingStructure {
  level: number;
  text: string;
  id?: string;
}

/**
 * Content quality assessment
 */
export interface ContentQuality {
  score: number; // 0-10
  indicators: {
    has_meaningful_headings: boolean;
    has_sufficient_content: boolean;
    content_to_noise_ratio: number;
    educational_indicators: string[];
    readability_score: number;
  };
}

/**
 * CheerioScrapingService handles static HTML parsing and content extraction
 * using CSS selectors for educational content identification
 */
export class CheerioScrapingService {
  private commonContentSelectors = [
    'main',
    'article',
    '[role="main"]',
    '.content',
    '.article-body',
    '.post-content',
    '.entry-content',
    '.page-content'
  ];

  private removeSelectors = [
    'nav',
    'header',
    'footer',
    'aside',
    '.sidebar',
    '.advertisement',
    '.ad',
    '.social-share',
    '.comments',
    '.related-posts',
    'script',
    'style',
    'noscript'
  ];

  private educationalSelectors = [
    '.lesson-content',
    '.course-content',
    '.educational-material',
    '.tutorial-content',
    '.academic-content'
  ];

  /**
   * Extracts content from HTML using Cheerio
   */
  async extractContent(html: string, url: string): Promise<CheerioExtractionResult> {
    const $ = cheerio.load(html);
    
    // Remove unwanted elements first
    this.removeUnwantedElements($);
    
    // Extract basic metadata
    const title = this.extractTitle($);
    const description = this.extractDescription($);
    
    // Find main content area
    const contentArea = this.findMainContentArea($);
    
    // Extract structured content
    const structuredContent = this.extractStructuredContent($, contentArea);
    
    // Extract plain text content
    const content = this.extractCleanText($, contentArea);
    
    // Create metadata
    const metadata = this.generateMetadata($, content, url);
    
    // Assess content quality
    const quality = this.assessContentQuality($, content, structuredContent);
    
    return {
      title,
      description,
      content,
      metadata,
      structuredContent,
      quality
    };
  }

  /**
   * Removes unwanted elements from the DOM
   */
  private removeUnwantedElements($: cheerio.CheerioAPI): void {
    this.removeSelectors.forEach(selector => {
      $(selector).remove();
    });
    
    // Remove hidden elements
    $('[style*="display: none"], [style*="display:none"]').remove();
    $('[hidden]').remove();
    
    // Remove elements with common ad/tracking attributes
    $('[class*="ad"], [id*="ad"], [class*="advertisement"]').remove();
    $('[class*="tracking"], [class*="analytics"]').remove();
  }

  /**
   * Extracts page title
   */
  private extractTitle($: cheerio.CheerioAPI): string {
    // Try multiple selectors for title
    const titleSelectors = [
      'h1',
      'title',
      '[property="og:title"]',
      '.page-title',
      '.article-title',
      '.post-title'
    ];
    
    for (const selector of titleSelectors) {
      const element = $(selector).first();
      if (element.length > 0) {
        const title = selector === '[property="og:title"]' 
          ? element.attr('content') 
          : element.text();
        if (title && title.trim().length > 0) {
          return title.trim();
        }
      }
    }
    
    return 'Untitled Document';
  }

  /**
   * Extracts page description
   */
  private extractDescription($: cheerio.CheerioAPI): string {
    // Try meta description first
    const metaDesc = $('meta[name="description"]').attr('content');
    if (metaDesc && metaDesc.trim().length > 0) {
      return metaDesc.trim();
    }
    
    // Try Open Graph description
    const ogDesc = $('meta[property="og:description"]').attr('content');
    if (ogDesc && ogDesc.trim().length > 0) {
      return ogDesc.trim();
    }
    
    // Try first paragraph
    const firstPara = $('p').first().text().trim();
    if (firstPara.length > 0) {
      return firstPara.substring(0, 200) + (firstPara.length > 200 ? '...' : '');
    }
    
    return '';
  }

  /**
   * Finds the main content area of the page
   */
  private findMainContentArea($: cheerio.CheerioAPI): cheerio.Cheerio<cheerio.Element> {
    // Try educational content selectors first
    for (const selector of this.educationalSelectors) {
      const element = $(selector);
      if (element.length > 0 && element.text().trim().length > 100) {
        return element.first();
      }
    }
    
    // Try common content selectors
    for (const selector of this.commonContentSelectors) {
      const element = $(selector);
      if (element.length > 0 && element.text().trim().length > 100) {
        return element.first();
      }
    }
    
    // Fallback to body
    return $('body');
  }

  /**
   * Extracts structured content elements
   */
  private extractStructuredContent(
    $: cheerio.CheerioAPI, 
    contentArea: cheerio.Cheerio<cheerio.Element>
  ): StructuredContent[] {
    const structured: StructuredContent[] = [];
    
    // Extract headings
    contentArea.find('h1, h2, h3, h4, h5, h6').each((_, element) => {
      const $el = $(element);
      const tagName = element.tagName.toLowerCase();
      const level = parseInt(tagName.substring(1));
      
      structured.push({
        type: 'heading',
        level,
        text: $el.text().trim(),
        attributes: {
          id: $el.attr('id') || '',
          class: $el.attr('class') || ''
        }
      });
    });
    
    // Extract paragraphs
    contentArea.find('p').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      if (text.length > 20) { // Only meaningful paragraphs
        structured.push({
          type: 'paragraph',
          text,
          html: $el.html() || ''
        });
      }
    });
    
    // Extract lists
    contentArea.find('ul, ol').each((_, element) => {
      const $el = $(element);
      const items: StructuredContent[] = [];
      
      $el.find('li').each((_, li) => {
        items.push({
          type: 'paragraph',
          text: $(li).text().trim()
        });
      });
      
      structured.push({
        type: 'list',
        text: $el.text().trim(),
        children: items
      });
    });
    
    // Extract tables
    contentArea.find('table').each((_, element) => {
      const $el = $(element);
      structured.push({
        type: 'table',
        text: $el.text().trim(),
        html: $el.html() || ''
      });
    });
    
    // Extract blockquotes
    contentArea.find('blockquote').each((_, element) => {
      const $el = $(element);
      structured.push({
        type: 'blockquote',
        text: $el.text().trim(),
        html: $el.html() || ''
      });
    });
    
    // Extract code blocks
    contentArea.find('pre, code').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      if (text.length > 10) { // Only meaningful code blocks
        structured.push({
          type: 'code',
          text,
          html: $el.html() || ''
        });
      }
    });
    
    return structured;
  }

  /**
   * Extracts clean text content
   */
  private extractCleanText(
    $: cheerio.CheerioAPI, 
    contentArea: cheerio.Cheerio<cheerio.Element>
  ): string {
    // Get text and clean it up
    let text = contentArea.text();
    
    // Normalize whitespace
    text = text.replace(/\s+/g, ' ');
    text = text.replace(/\n\s*\n/g, '\n\n');
    
    // Remove excessive punctuation
    text = text.replace(/\.{3,}/g, '...');
    text = text.replace(/!{2,}/g, '!');
    text = text.replace(/\?{2,}/g, '?');
    
    return text.trim();
  }

  /**
   * Generates scraping metadata
   */
  private generateMetadata(
    $: cheerio.CheerioAPI, 
    content: string, 
    url: string
  ): CheerioScrapingMetadata {
    const now = new Date();
    
    return {
      scraped_content_length: content.length,
      extraction_method: 'CHEERIO',
      content_quality_score: 0, // Will be set by quality assessment
      ads_removed: true,
      navigation_filtered: true,
      last_modified: now,
      source_title: this.extractTitle($),
      source_description: this.extractDescription($),
      selectors_used: [...this.commonContentSelectors, ...this.educationalSelectors],
      dom_elements_found: $('*').length,
      text_nodes_extracted: $('*').contents().filter((_, node) => node.type === 'text').length,
      images_found: $('img').length,
      links_found: $('a').length,
      headings_structure: this.extractHeadingStructure($)
    };
  }

  /**
   * Extracts heading structure for document outline
   */
  private extractHeadingStructure($: cheerio.CheerioAPI): HeadingStructure[] {
    const headings: HeadingStructure[] = [];
    
    $('h1, h2, h3, h4, h5, h6').each((_, element) => {
      const $el = $(element);
      const tagName = element.tagName.toLowerCase();
      const level = parseInt(tagName.substring(1));
      
      headings.push({
        level,
        text: $el.text().trim(),
        id: $el.attr('id')
      });
    });
    
    return headings;
  }

  /**
   * Assesses content quality for educational value
   */
  private assessContentQuality(
    $: cheerio.CheerioAPI,
    content: string,
    structuredContent: StructuredContent[]
  ): ContentQuality {
    const indicators = {
      has_meaningful_headings: false,
      has_sufficient_content: false,
      content_to_noise_ratio: 0,
      educational_indicators: [] as string[],
      readability_score: 0
    };
    
    // Check for meaningful headings
    const headings = structuredContent.filter(item => item.type === 'heading');
    indicators.has_meaningful_headings = headings.length >= 2 && 
      headings.some(h => h.text.length > 10);
    
    // Check for sufficient content
    indicators.has_sufficient_content = content.length > 500;
    
    // Calculate content to noise ratio
    const totalElements = $('*').length;
    const contentElements = structuredContent.length;
    indicators.content_to_noise_ratio = contentElements / Math.max(totalElements, 1);
    
    // Check for educational indicators
    const educationalKeywords = [
      'learn', 'study', 'education', 'tutorial', 'guide', 'lesson',
      'course', 'chapter', 'section', 'example', 'exercise', 'practice',
      'theory', 'concept', 'principle', 'method', 'technique', 'skill'
    ];
    
    const lowerContent = content.toLowerCase();
    educationalKeywords.forEach(keyword => {
      if (lowerContent.includes(keyword)) {
        indicators.educational_indicators.push(keyword);
      }
    });
    
    // Simple readability score (based on sentence and word length)
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const words = content.split(/\s+/).filter(w => w.length > 0);
    const avgWordsPerSentence = words.length / Math.max(sentences.length, 1);
    const avgCharsPerWord = words.reduce((sum, word) => sum + word.length, 0) / Math.max(words.length, 1);
    
    // Readability score (0-10, higher is more readable)
    indicators.readability_score = Math.max(0, Math.min(10, 
      10 - (avgWordsPerSentence / 3) - (avgCharsPerWord / 2)
    ));
    
    // Calculate overall quality score
    let score = 0;
    
    if (indicators.has_meaningful_headings) score += 2;
    if (indicators.has_sufficient_content) score += 2;
    score += indicators.content_to_noise_ratio * 2;
    score += Math.min(2, indicators.educational_indicators.length * 0.5);
    score += indicators.readability_score * 0.2;
    
    return {
      score: Math.min(10, Math.max(0, score)),
      indicators
    };
  }
}