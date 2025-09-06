import * as cheerio from 'cheerio';
import type { CheerioExtractionResult } from './cheerio-scraper';

/**
 * Content cleaning configuration
 */
export interface ContentCleaningConfig {
  removeAdvertisements: boolean;
  removeNavigation: boolean;
  removeBoilerplate: boolean;
  preserveEducationalContent: boolean;
  minimumContentLength: number;
  qualityThreshold: number;
}

/**
 * Content cleaning result
 */
export interface ContentCleaningResult {
  originalContent: string;
  cleanedContent: string;
  removedElements: string[];
  qualityScore: number;
  isEducationalContent: boolean;
  cleaningActions: ContentCleaningAction[];
}

/**
 * Content cleaning action taken
 */
export interface ContentCleaningAction {
  action: 'remove' | 'preserve' | 'enhance' | 'filter';
  selector: string;
  reason: string;
  elementsCount: number;
}

/**
 * Advertisement detection patterns
 */
interface AdDetectionPattern {
  selector: string;
  attributes: string[];
  keywords: string[];
  confidence: number;
}

/**
 * ContentCleaningService handles removal of advertisements, navigation,
 * and boilerplate content while preserving educational material
 */
export class ContentCleaningService {
  private config: ContentCleaningConfig;

  // Advertisement detection patterns
  private adPatterns: AdDetectionPattern[] = [
    {
      selector: '[class*="ad"], [id*="ad"]',
      attributes: ['class', 'id'],
      keywords: ['advertisement', 'ad-banner', 'sponsored', 'promo'],
      confidence: 0.9
    },
    {
      selector: '[class*="banner"], [class*="popup"]',
      attributes: ['class'],
      keywords: ['banner', 'popup', 'modal', 'overlay'],
      confidence: 0.8
    },
    {
      selector: 'iframe[src*="doubleclick"], iframe[src*="googlesyndication"]',
      attributes: ['src'],
      keywords: ['doubleclick', 'googlesyndication', 'adsystem'],
      confidence: 1.0
    }
  ];

  // Navigation elements to remove
  private navigationSelectors = [
    'nav',
    '.navigation',
    '.navbar',
    '.menu',
    '.breadcrumb',
    '[role="navigation"]',
    '.site-header',
    '.main-header',
    '.top-bar'
  ];

  // Sidebar elements to remove
  private sidebarSelectors = [
    'aside',
    '.sidebar',
    '.side-panel',
    '.widget-area',
    '.secondary',
    '[role="complementary"]'
  ];

  // Footer elements to remove
  private footerSelectors = [
    'footer',
    '.footer',
    '.site-footer',
    '.page-footer',
    '[role="contentinfo"]'
  ];

  // Boilerplate text patterns (common CMS templates)
  private boilerplatePatterns = [
    /^Posted by .* on .*/,
    /^Share this article.*/,
    /^Follow us on.*/,
    /^Subscribe to our newsletter.*/,
    /^Related articles?:?\s*$/,
    /^Tags?:?\s*$/,
    /^Categories?:?\s*$/,
    /^Read more.*/,
    /^Continue reading.*/,
    /^\s*Comments?\s*$/,
    /^Leave a comment.*/
  ];

  // Educational content indicators
  private educationalIndicators = [
    'lesson', 'tutorial', 'course', 'chapter', 'section', 'exercise',
    'example', 'definition', 'concept', 'theory', 'principle', 'method',
    'learning', 'study', 'education', 'academic', 'research', 'analysis',
    'explanation', 'instruction', 'guide', 'syllabus', 'curriculum'
  ];

  constructor(config?: Partial<ContentCleaningConfig>) {
    this.config = {
      removeAdvertisements: true,
      removeNavigation: true,
      removeBoilerplate: true,
      preserveEducationalContent: true,
      minimumContentLength: 200,
      qualityThreshold: 5.0,
      ...config
    };
  }

  /**
   * Cleans and filters web content
   */
  async cleanContent(
    extractionResult: CheerioExtractionResult,
    originalHtml: string
  ): Promise<ContentCleaningResult> {
    const $ = cheerio.load(originalHtml);
    const cleaningActions: ContentCleaningAction[] = [];
    
    // Step 1: Remove advertisements
    if (this.config.removeAdvertisements) {
      const adActions = this.removeAdvertisements($);
      cleaningActions.push(...adActions);
    }

    // Step 2: Remove navigation elements
    if (this.config.removeNavigation) {
      const navActions = this.removeNavigationElements($);
      cleaningActions.push(...navActions);
    }

    // Step 3: Remove boilerplate content
    if (this.config.removeBoilerplate) {
      const boilerplateActions = this.removeBoilerplateContent($, extractionResult);
      cleaningActions.push(...boilerplateActions);
    }

    // Step 4: Enhance educational content
    if (this.config.preserveEducationalContent) {
      const enhanceActions = this.enhanceEducationalContent($);
      cleaningActions.push(...enhanceActions);
    }

    // Step 5: Apply content quality filtering
    const qualityActions = this.applyQualityFiltering($);
    cleaningActions.push(...qualityActions);

    // Extract cleaned content
    const cleanedContent = this.extractCleanedText($);
    
    // Assess if content is educational
    const isEducationalContent = this.assessEducationalContent(cleanedContent);
    
    // Calculate quality score
    const qualityScore = this.calculateContentQuality(cleanedContent, cleaningActions);

    return {
      originalContent: extractionResult.content,
      cleanedContent,
      removedElements: cleaningActions
        .filter(a => a.action === 'remove')
        .map(a => a.selector),
      qualityScore,
      isEducationalContent,
      cleaningActions
    };
  }

  /**
   * Removes advertisement content
   */
  private removeAdvertisements($: cheerio.CheerioAPI): ContentCleaningAction[] {
    const actions: ContentCleaningAction[] = [];
    
    for (const pattern of this.adPatterns) {
      const elements = $(pattern.selector);
      if (elements.length > 0) {
        // Additional verification based on keywords and attributes
        elements.each((_, element) => {
          const $el = $(element);
          const text = $el.text().toLowerCase();
          const className = $el.attr('class') || '';
          const id = $el.attr('id') || '';
          
          const hasAdKeywords = pattern.keywords.some(keyword => 
            text.includes(keyword) || 
            className.includes(keyword) || 
            id.includes(keyword)
          );
          
          if (hasAdKeywords || pattern.confidence >= 0.9) {
            $el.remove();
          }
        });
        
        actions.push({
          action: 'remove',
          selector: pattern.selector,
          reason: `Advertisement detected (confidence: ${pattern.confidence})`,
          elementsCount: elements.length
        });
      }
    }

    // Remove elements with ad-related attributes
    const adAttributeSelectors = [
      '[data-ad]',
      '[data-advertisement]',
      '[data-sponsor]',
      '[data-promoted]'
    ];
    
    for (const selector of adAttributeSelectors) {
      const elements = $(selector);
      if (elements.length > 0) {
        elements.remove();
        actions.push({
          action: 'remove',
          selector,
          reason: 'Advertisement attribute detected',
          elementsCount: elements.length
        });
      }
    }

    return actions;
  }

  /**
   * Removes navigation and structural elements
   */
  private removeNavigationElements($: cheerio.CheerioAPI): ContentCleaningAction[] {
    const actions: ContentCleaningAction[] = [];
    
    const allNavSelectors = [
      ...this.navigationSelectors,
      ...this.sidebarSelectors,
      ...this.footerSelectors
    ];
    
    for (const selector of allNavSelectors) {
      const elements = $(selector);
      if (elements.length > 0) {
        // Check if elements contain educational content before removing
        let shouldRemove = true;
        
        elements.each((_, element) => {
          const $el = $(element);
          const text = $el.text().toLowerCase();
          
          // Preserve if contains significant educational content
          if (text.length > 100 && this.hasEducationalIndicators(text)) {
            shouldRemove = false;
          }
        });
        
        if (shouldRemove) {
          elements.remove();
          actions.push({
            action: 'remove',
            selector,
            reason: 'Navigation/structural element',
            elementsCount: elements.length
          });
        } else {
          actions.push({
            action: 'preserve',
            selector,
            reason: 'Contains educational content',
            elementsCount: elements.length
          });
        }
      }
    }

    return actions;
  }

  /**
   * Removes boilerplate content from common CMS templates
   */
  private removeBoilerplateContent(
    $: cheerio.CheerioAPI,
    extractionResult: CheerioExtractionResult
  ): ContentCleaningAction[] {
    const actions: ContentCleaningAction[] = [];
    
    // Remove elements with boilerplate text patterns
    $('p, div, span').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      
      if (text.length > 0 && text.length < 200) { // Only check short text snippets
        for (const pattern of this.boilerplatePatterns) {
          if (pattern.test(text)) {
            $el.remove();
            actions.push({
              action: 'remove',
              selector: `${element.tagName}:contains("${text.substring(0, 30)}...")`,
              reason: 'Boilerplate text pattern',
              elementsCount: 1
            });
            break;
          }
        }
      }
    });

    // Remove common CMS-generated elements
    const cmsSelectors = [
      '.wp-block-social-links', // WordPress
      '.post-meta',
      '.entry-meta',
      '.byline',
      '.posted-on',
      '.cat-links',
      '.tags-links',
      '.edit-link',
      '.share-buttons',
      '.social-share',
      '.author-bio',
      '.related-posts',
      '.comments-area'
    ];
    
    for (const selector of cmsSelectors) {
      const elements = $(selector);
      if (elements.length > 0) {
        elements.remove();
        actions.push({
          action: 'remove',
          selector,
          reason: 'CMS boilerplate element',
          elementsCount: elements.length
        });
      }
    }

    return actions;
  }

  /**
   * Enhances educational content preservation
   */
  private enhanceEducationalContent($: cheerio.CheerioAPI): ContentCleaningAction[] {
    const actions: ContentCleaningAction[] = [];
    
    // Preserve elements with educational class names
    const educationalSelectors = [
      '.lesson',
      '.tutorial',
      '.course-content',
      '.educational',
      '.academic',
      '.learning',
      '.instruction',
      '.example',
      '.exercise',
      '.definition',
      '[data-lesson]',
      '[data-tutorial]'
    ];
    
    for (const selector of educationalSelectors) {
      const elements = $(selector);
      if (elements.length > 0) {
        // Mark as important (add data attribute for preservation)
        elements.each((_, element) => {
          $(element).attr('data-educational', 'true');
        });
        
        actions.push({
          action: 'preserve',
          selector,
          reason: 'Educational content indicator',
          elementsCount: elements.length
        });
      }
    }

    // Enhance code blocks and examples
    $('pre, code, .code-example, .highlight').each((_, element) => {
      const $el = $(element);
      if ($el.text().trim().length > 10) {
        $el.attr('data-educational', 'true');
      }
    });

    return actions;
  }

  /**
   * Applies content quality filtering
   */
  private applyQualityFiltering($: cheerio.CheerioAPI): ContentCleaningAction[] {
    const actions: ContentCleaningAction[] = [];
    
    // Remove very short paragraphs that are likely noise
    $('p').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      
      if (text.length > 0 && text.length < 20 && !this.hasEducationalIndicators(text)) {
        // Check if it's not an important short text (like definitions)
        const parent = $el.parent();
        const hasEducationalContext = parent.hasClass('definition') || 
                                      parent.hasClass('key-term') ||
                                      parent.attr('data-educational');
        
        if (!hasEducationalContext) {
          $el.remove();
          actions.push({
            action: 'filter',
            selector: `p:contains("${text.substring(0, 15)}...")`,
            reason: 'Low quality short text',
            elementsCount: 1
          });
        }
      }
    });

    // Remove duplicate content
    const seenTexts = new Set<string>();
    $('p, div').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      
      if (text.length > 50) {
        const normalized = text.toLowerCase().replace(/\s+/g, ' ');
        
        if (seenTexts.has(normalized)) {
          $el.remove();
          actions.push({
            action: 'filter',
            selector: element.tagName,
            reason: 'Duplicate content',
            elementsCount: 1
          });
        } else {
          seenTexts.add(normalized);
        }
      }
    });

    return actions;
  }

  /**
   * Extracts cleaned text from the processed DOM
   */
  private extractCleanedText($: cheerio.CheerioAPI): string {
    // Focus on main content areas
    const mainContentSelectors = [
      'main',
      'article',
      '.content',
      '.main-content',
      '[data-educational="true"]'
    ];
    
    let content = '';
    
    for (const selector of mainContentSelectors) {
      const element = $(selector);
      if (element.length > 0) {
        content = element.first().text();
        break;
      }
    }
    
    // Fallback to body if no main content found
    if (!content.trim()) {
      content = $('body').text();
    }
    
    // Clean up whitespace
    return content
      .replace(/\s+/g, ' ')
      .replace(/\n\s*\n/g, '\n\n')
      .trim();
  }

  /**
   * Checks if text contains educational indicators
   */
  private hasEducationalIndicators(text: string): boolean {
    const lowerText = text.toLowerCase();
    return this.educationalIndicators.some(indicator => 
      lowerText.includes(indicator)
    );
  }

  /**
   * Assesses if content is educational
   */
  private assessEducationalContent(content: string): boolean {
    const lowerContent = content.toLowerCase();
    
    // Count educational indicators
    const indicatorCount = this.educationalIndicators
      .filter(indicator => lowerContent.includes(indicator))
      .length;
    
    // Check for educational patterns
    const hasEducationalPatterns = [
      /\b(learn|study|understand|concept|theory|principle)\b/gi,
      /\b(example|exercise|practice|homework|assignment)\b/gi,
      /\b(chapter|section|lesson|unit|module)\b/gi,
      /\b(definition|explanation|description|analysis)\b/gi
    ].some(pattern => pattern.test(content));
    
    // Check content structure
    const hasGoodStructure = content.length > this.config.minimumContentLength &&
                             content.split(/[.!?]+/).length > 5; // Has multiple sentences
    
    return indicatorCount >= 2 && hasEducationalPatterns && hasGoodStructure;
  }

  /**
   * Calculates overall content quality score
   */
  private calculateContentQuality(
    content: string,
    actions: ContentCleaningAction[]
  ): number {
    let score = 5.0; // Base score
    
    // Content length bonus
    if (content.length > 1000) score += 1.0;
    else if (content.length > 500) score += 0.5;
    else if (content.length < 200) score -= 2.0;
    
    // Educational content bonus
    if (this.assessEducationalContent(content)) score += 2.0;
    
    // Cleaning effectiveness bonus
    const removalActions = actions.filter(a => a.action === 'remove').length;
    const preservationActions = actions.filter(a => a.action === 'preserve').length;
    
    if (removalActions > 0) score += Math.min(1.0, removalActions * 0.1);
    if (preservationActions > 0) score += Math.min(0.5, preservationActions * 0.1);
    
    // Content quality indicators
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 10);
    const avgSentenceLength = sentences.length > 0 
      ? content.length / sentences.length 
      : 0;
    
    if (avgSentenceLength > 20 && avgSentenceLength < 200) {
      score += 0.5; // Good sentence length
    }
    
    // Penalize very repetitive content
    const words = content.toLowerCase().split(/\s+/);
    const uniqueWords = new Set(words);
    const uniqueRatio = uniqueWords.size / words.length;
    
    if (uniqueRatio < 0.3) score -= 1.0; // Very repetitive
    else if (uniqueRatio > 0.6) score += 0.5; // Good vocabulary diversity
    
    return Math.max(0, Math.min(10, score));
  }
}