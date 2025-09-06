import { ContentQualityMetrics, ContentChunkExtended } from '@/types/content-analysis';
import { logger } from '@/lib/monitoring/logger';
import { prisma } from '@/lib/prisma';

export interface QualityAssessmentConfig {
  minTextLength: number;
  maxTextLength: number;
  minInformationDensity: number;
  minQualityScore: number;
  enableCoherenceAnalysis: boolean;
  enableEducationalValueAnalysis: boolean;
  customFilterRules: QualityFilterRule[];
}

export interface QualityFilterRule {
  name: string;
  pattern: RegExp;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  contentType?: 'HEADER' | 'BODY' | 'METADATA' | 'NOISE';
  action: 'FLAG' | 'REJECT' | 'WARN';
}

export interface QualityAssessmentResult {
  chunk: ContentChunkExtended;
  qualityMetrics: ContentQualityMetrics;
  passed: boolean;
  filterReasons: string[];
  recommendations: string[];
}

export class ContentQualityService {
  private static readonly DEFAULT_CONFIG: QualityAssessmentConfig = {
    minTextLength: 50,
    maxTextLength: 8000,
    minInformationDensity: 0.1,
    minQualityScore: 0.3,
    enableCoherenceAnalysis: true,
    enableEducationalValueAnalysis: true,
    customFilterRules: []
  };

  private static readonly DEFAULT_FILTER_RULES: QualityFilterRule[] = [
    {
      name: 'advertisement_content',
      pattern: /advertisement|ads|sponsored|click here|subscribe|newsletter|promotion/gi,
      severity: 'HIGH',
      contentType: 'NOISE',
      action: 'REJECT'
    },
    {
      name: 'navigation_content',
      pattern: /home|menu|navigation|breadcrumb|back to top|skip to content/gi,
      severity: 'MEDIUM',
      contentType: 'NOISE',
      action: 'REJECT'
    },
    {
      name: 'legal_boilerplate',
      pattern: /privacy policy|terms of service|cookie policy|copyright|all rights reserved/gi,
      severity: 'MEDIUM',
      contentType: 'METADATA',
      action: 'FLAG'
    },
    {
      name: 'social_media_noise',
      pattern: /like|share|follow|tweet|facebook|instagram|twitter|linkedin/gi,
      severity: 'MEDIUM',
      contentType: 'NOISE',
      action: 'REJECT'
    },
    {
      name: 'empty_or_minimal_content',
      pattern: /^\s*\.{3,}\s*$|^\s*-{3,}\s*$|^\s*_{3,}\s*$/gm,
      severity: 'HIGH',
      action: 'REJECT'
    },
    {
      name: 'page_numbers_only',
      pattern: /^page\s*\d+\s*$/gi,
      severity: 'MEDIUM',
      contentType: 'METADATA',
      action: 'REJECT'
    },
    {
      name: 'table_of_contents',
      pattern: /^table of contents|^contents$|^index$/gi,
      severity: 'LOW',
      contentType: 'METADATA',
      action: 'FLAG'
    },
    {
      name: 'repetitive_content',
      pattern: /(.{20,})\1{2,}/gi,
      severity: 'MEDIUM',
      action: 'FLAG'
    }
  ];

  private config: QualityAssessmentConfig;

  constructor(config?: Partial<QualityAssessmentConfig>) {
    this.config = {
      ...ContentQualityService.DEFAULT_CONFIG,
      ...config,
      customFilterRules: [
        ...ContentQualityService.DEFAULT_FILTER_RULES,
        ...(config?.customFilterRules || [])
      ]
    };
  }

  /**
   * Assesses the quality of a single content chunk
   */
  async assessChunkQuality(chunk: ContentChunkExtended): Promise<QualityAssessmentResult> {
    const startTime = Date.now();

    try {
      logger.debug('Starting quality assessment', {
        chunkId: chunk.id,
        contentLength: chunk.content_text.length
      });

      // Calculate basic metrics
      const basicMetrics = this.calculateBasicMetrics(chunk);
      
      // Analyze content type and structure
      const contentTypeAnalysis = this.analyzeContentType(chunk);
      
      // Apply filter rules
      const filterResults = this.applyFilterRules(chunk);
      
      // Calculate information density
      const informationDensity = this.calculateInformationDensity(chunk);
      
      // Calculate coherence score if enabled
      const coherenceScore = this.config.enableCoherenceAnalysis 
        ? this.calculateCoherenceScore(chunk) 
        : undefined;
      
      // Calculate educational value if enabled
      const educationalValue = this.config.enableEducationalValueAnalysis 
        ? this.calculateEducationalValue(chunk) 
        : undefined;
      
      // Combine all metrics into quality score
      const qualityScore = this.calculateOverallQualityScore(
        basicMetrics,
        informationDensity,
        coherenceScore,
        educationalValue,
        filterResults
      );

      // Create quality metrics object
      const qualityMetrics: ContentQualityMetrics = {
        chunk_id: chunk.id,
        text_length: basicMetrics.textLength,
        information_density: informationDensity,
        content_type: contentTypeAnalysis.type,
        quality_score: qualityScore,
        filter_reasons: filterResults.reasons,
        coherence_score: coherenceScore,
        educational_value: educationalValue
      };

      // Determine if chunk passes quality threshold
      const passed = this.determineQualityPass(qualityMetrics, filterResults);
      
      // Generate recommendations
      const recommendations = this.generateRecommendations(qualityMetrics, filterResults);

      const result: QualityAssessmentResult = {
        chunk,
        qualityMetrics,
        passed,
        filterReasons: filterResults.reasons,
        recommendations
      };

      // Store metrics in database
      await this.storeQualityMetrics(qualityMetrics);

      const processingTime = Date.now() - startTime;
      logger.debug('Quality assessment completed', {
        chunkId: chunk.id,
        qualityScore,
        passed,
        processingTimeMs: processingTime
      });

      return result;
    } catch (error) {
      const processingTime = Date.now() - startTime;
      logger.error('Quality assessment failed', {
        chunkId: chunk.id,
        processingTimeMs: processingTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Quality assessment failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Assesses quality for multiple chunks in batch
   */
  async assessBatchQuality(chunks: ContentChunkExtended[]): Promise<QualityAssessmentResult[]> {
    const results: QualityAssessmentResult[] = [];
    
    logger.info('Starting batch quality assessment', {
      chunkCount: chunks.length
    });

    for (const chunk of chunks) {
      try {
        const result = await this.assessChunkQuality(chunk);
        results.push(result);
      } catch (error) {
        logger.error('Failed to assess chunk quality in batch', {
          chunkId: chunk.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        // Create failed result
        results.push({
          chunk,
          qualityMetrics: {
            chunk_id: chunk.id,
            text_length: chunk.content_text.length,
            information_density: 0,
            content_type: 'NOISE',
            quality_score: 0,
            filter_reasons: ['ASSESSMENT_FAILED']
          },
          passed: false,
          filterReasons: ['ASSESSMENT_FAILED'],
          recommendations: ['Manual review required due to assessment failure']
        });
      }
    }

    const passedCount = results.filter(r => r.passed).length;
    logger.info('Batch quality assessment completed', {
      totalChunks: chunks.length,
      passedChunks: passedCount,
      failedChunks: chunks.length - passedCount
    });

    return results;
  }

  /**
   * Calculates basic text metrics
   */
  private calculateBasicMetrics(chunk: ContentChunkExtended): {
    textLength: number;
    wordCount: number;
    sentenceCount: number;
    averageWordsPerSentence: number;
    averageSentenceLength: number;
  } {
    const text = chunk.content_text.trim();
    const words = text.split(/\s+/).filter(word => word.length > 0);
    const sentences = text.split(/[.!?]+/).filter(sentence => sentence.trim().length > 0);

    return {
      textLength: text.length,
      wordCount: words.length,
      sentenceCount: sentences.length,
      averageWordsPerSentence: sentences.length > 0 ? words.length / sentences.length : 0,
      averageSentenceLength: sentences.length > 0 ? text.length / sentences.length : 0
    };
  }

  /**
   * Analyzes content type and structure
   */
  private analyzeContentType(chunk: ContentChunkExtended): {
    type: 'HEADER' | 'BODY' | 'METADATA' | 'NOISE';
    confidence: number;
  } {
    const text = chunk.content_text.trim();
    const textLength = text.length;
    
    // Use metadata if available
    if (chunk.chunk_metadata?.contentType) {
      return {
        type: chunk.chunk_metadata.contentType,
        confidence: 0.9
      };
    }

    // Header detection
    if (textLength < 200 && /^[A-Z]/.test(text) && !text.endsWith('.')) {
      return { type: 'HEADER', confidence: 0.8 };
    }

    // Metadata detection
    if (this.looksLikeMetadata(text)) {
      return { type: 'METADATA', confidence: 0.7 };
    }

    // Noise detection
    if (this.looksLikeNoise(text)) {
      return { type: 'NOISE', confidence: 0.8 };
    }

    // Default to body content
    return { type: 'BODY', confidence: 0.6 };
  }

  /**
   * Applies quality filter rules to content
   */
  private applyFilterRules(chunk: ContentChunkExtended): {
    reasons: string[];
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'NONE';
    shouldReject: boolean;
  } {
    const text = chunk.content_text;
    const reasons: string[] = [];
    let maxSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'NONE' = 'NONE';
    let shouldReject = false;

    for (const rule of this.config.customFilterRules) {
      if (rule.pattern.test(text)) {
        reasons.push(rule.name);
        
        // Update max severity
        const severityLevels = { 'LOW': 1, 'MEDIUM': 2, 'HIGH': 3, 'CRITICAL': 4, 'NONE': 0 };
        if (severityLevels[rule.severity] > severityLevels[maxSeverity]) {
          maxSeverity = rule.severity;
        }
        
        // Check if should reject
        if (rule.action === 'REJECT') {
          shouldReject = true;
        }
      }
    }

    return { reasons, severity: maxSeverity, shouldReject };
  }

  /**
   * Calculates information density score
   */
  private calculateInformationDensity(chunk: ContentChunkExtended): number {
    const text = chunk.content_text;
    const textLength = text.length;
    
    if (textLength === 0) return 0;

    // Count unique words
    const words = text.toLowerCase().split(/\s+/);
    const uniqueWords = new Set(words);
    
    // Count meaningful punctuation
    const meaningfulPunctuation = (text.match(/[.!?;:]/g) || []).length;
    
    // Count numbers (potential data/facts)
    const numbers = (text.match(/\d+/g) || []).length;
    
    // Count capitalized words (potential proper nouns/important terms)
    const capitalizedWords = (text.match(/\b[A-Z][a-z]+/g) || []).length;
    
    // Calculate density metrics
    const uniqueWordRatio = uniqueWords.size / words.length;
    const punctuationDensity = meaningfulPunctuation / textLength * 100;
    const numberDensity = numbers / words.length;
    const capitalizedWordRatio = capitalizedWords / words.length;
    
    // Weighted combination
    const informationDensity = 
      (uniqueWordRatio * 0.4) + 
      (Math.min(punctuationDensity, 5) / 5 * 0.2) + 
      (Math.min(numberDensity, 0.2) / 0.2 * 0.2) + 
      (Math.min(capitalizedWordRatio, 0.3) / 0.3 * 0.2);

    return Math.min(Math.max(informationDensity, 0), 1);
  }

  /**
   * Calculates coherence score based on text structure
   */
  private calculateCoherenceScore(chunk: ContentChunkExtended): number {
    const text = chunk.content_text;
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    
    if (sentences.length < 2) return 0.5;

    let coherenceScore = 0;
    let factors = 0;

    // Sentence length consistency
    const sentenceLengths = sentences.map(s => s.length);
    const avgLength = sentenceLengths.reduce((a, b) => a + b, 0) / sentenceLengths.length;
    const variance = sentenceLengths.reduce((acc, len) => acc + Math.pow(len - avgLength, 2), 0) / sentenceLengths.length;
    const consistencyScore = Math.max(0, 1 - (Math.sqrt(variance) / avgLength));
    coherenceScore += consistencyScore * 0.3;
    factors += 0.3;

    // Transition words presence
    const transitionWords = /\b(however|therefore|furthermore|moreover|additionally|consequently|meanwhile|nevertheless|thus|hence)\b/gi;
    const transitionCount = (text.match(transitionWords) || []).length;
    const transitionScore = Math.min(transitionCount / sentences.length, 0.3) / 0.3;
    coherenceScore += transitionScore * 0.2;
    factors += 0.2;

    // Pronoun reference coherence
    const pronouns = (text.match(/\b(this|that|these|those|it|they|them)\b/gi) || []).length;
    const pronounScore = Math.min(pronouns / sentences.length, 0.5) / 0.5;
    coherenceScore += pronounScore * 0.2;
    factors += 0.2;

    // Topic consistency (simplified - repeated key terms)
    const words = text.toLowerCase().split(/\s+/);
    const wordFreq: Record<string, number> = {};
    words.forEach(word => {
      if (word.length > 4) { // Only consider meaningful words
        wordFreq[word] = (wordFreq[word] || 0) + 1;
      }
    });
    
    const repeatedTerms = Object.values(wordFreq).filter(count => count > 1).length;
    const topicScore = Math.min(repeatedTerms / Object.keys(wordFreq).length, 0.5) / 0.5;
    coherenceScore += topicScore * 0.3;
    factors += 0.3;

    return Math.min(Math.max(coherenceScore / factors, 0), 1);
  }

  /**
   * Calculates educational value score
   */
  private calculateEducationalValue(chunk: ContentChunkExtended): number {
    const text = chunk.content_text;
    let educationalScore = 0;
    let factors = 0;

    // Educational keywords
    const educationalKeywords = /\b(learn|understand|explain|definition|concept|theory|principle|method|process|analysis|example|study|research)\b/gi;
    const keywordCount = (text.match(educationalKeywords) || []).length;
    const keywordScore = Math.min(keywordCount / 10, 1);
    educationalScore += keywordScore * 0.3;
    factors += 0.3;

    // Question patterns (good for learning)
    const questionPatterns = /\?|what|how|why|when|where|who/gi;
    const questionCount = (text.match(questionPatterns) || []).length;
    const questionScore = Math.min(questionCount / 5, 1);
    educationalScore += questionScore * 0.2;
    factors += 0.2;

    // Instructional language
    const instructionalWords = /\b(first|second|third|next|then|finally|step|process|procedure|follow|complete)\b/gi;
    const instructionalCount = (text.match(instructionalWords) || []).length;
    const instructionalScore = Math.min(instructionalCount / 5, 1);
    educationalScore += instructionalScore * 0.2;
    factors += 0.2;

    // Technical terms (indicates depth)
    const technicalTerms = text.match(/\b[A-Z][a-z]+(?:[A-Z][a-z]*)*\b/g) || []; // CamelCase words
    const acronyms = text.match(/\b[A-Z]{2,}\b/g) || []; // Acronyms
    const technicalScore = Math.min((technicalTerms.length + acronyms.length) / 10, 1);
    educationalScore += technicalScore * 0.15;
    factors += 0.15;

    // Factual content (numbers, dates, statistics)
    const factualContent = /\b\d{4}\b|\d+%|\d+\.\d+|\$\d+/g; // Years, percentages, decimals, money
    const factualCount = (text.match(factualContent) || []).length;
    const factualScore = Math.min(factualCount / 5, 1);
    educationalScore += factualScore * 0.15;
    factors += 0.15;

    return Math.min(Math.max(educationalScore / factors, 0), 1);
  }

  /**
   * Calculates overall quality score from all metrics
   */
  private calculateOverallQualityScore(
    basicMetrics: any,
    informationDensity: number,
    coherenceScore?: number,
    educationalValue?: number,
    filterResults?: any
  ): number {
    let score = 0;
    let weightSum = 0;

    // Length score (optimal range)
    const lengthScore = this.calculateLengthScore(basicMetrics.textLength);
    score += lengthScore * 0.2;
    weightSum += 0.2;

    // Information density
    score += informationDensity * 0.3;
    weightSum += 0.3;

    // Coherence score
    if (coherenceScore !== undefined) {
      score += coherenceScore * 0.25;
      weightSum += 0.25;
    }

    // Educational value
    if (educationalValue !== undefined) {
      score += educationalValue * 0.25;
      weightSum += 0.25;
    }

    // Penalty for filter violations
    if (filterResults && filterResults.shouldReject) {
      score *= 0.1; // Heavy penalty for rejection-worthy content
    } else if (filterResults && filterResults.severity === 'HIGH') {
      score *= 0.5;
    } else if (filterResults && filterResults.severity === 'MEDIUM') {
      score *= 0.7;
    }

    return Math.min(Math.max(score / weightSum, 0), 1);
  }

  /**
   * Calculates score based on text length (optimal range scoring)
   */
  private calculateLengthScore(length: number): number {
    const minLength = this.config.minTextLength;
    const maxLength = this.config.maxTextLength;
    const optimalMin = 200;
    const optimalMax = 1500;

    if (length < minLength || length > maxLength) {
      return 0;
    }

    if (length >= optimalMin && length <= optimalMax) {
      return 1;
    }

    if (length < optimalMin) {
      return (length - minLength) / (optimalMin - minLength);
    } else {
      return 1 - ((length - optimalMax) / (maxLength - optimalMax));
    }
  }

  /**
   * Determines if chunk passes quality threshold
   */
  private determineQualityPass(
    metrics: ContentQualityMetrics, 
    filterResults: any
  ): boolean {
    // Immediate rejection for severe filter violations
    if (filterResults.shouldReject) {
      return false;
    }

    // Check minimum thresholds
    if (metrics.quality_score < this.config.minQualityScore) {
      return false;
    }

    if (metrics.information_density < this.config.minInformationDensity) {
      return false;
    }

    if (metrics.text_length < this.config.minTextLength) {
      return false;
    }

    if (metrics.text_length > this.config.maxTextLength) {
      return false;
    }

    // Content type specific rules
    if (metrics.content_type === 'NOISE') {
      return false;
    }

    return true;
  }

  /**
   * Generates improvement recommendations
   */
  private generateRecommendations(
    metrics: ContentQualityMetrics, 
    filterResults: any
  ): string[] {
    const recommendations: string[] = [];

    if (metrics.quality_score < 0.5) {
      recommendations.push('Content quality is below average - consider editorial review');
    }

    if (metrics.information_density < 0.2) {
      recommendations.push('Low information density - content may be too sparse or repetitive');
    }

    if (metrics.text_length < 100) {
      recommendations.push('Content is very short - consider combining with adjacent chunks');
    }

    if (metrics.text_length > 3000) {
      recommendations.push('Content is very long - consider splitting into smaller chunks');
    }

    if (metrics.content_type === 'NOISE') {
      recommendations.push('Content appears to be navigation or advertising - consider removal');
    }

    if (filterResults.reasons.length > 0) {
      recommendations.push(`Content flagged for: ${filterResults.reasons.join(', ')}`);
    }

    if (metrics.coherence_score && metrics.coherence_score < 0.3) {
      recommendations.push('Low coherence score - content may lack logical flow');
    }

    if (metrics.educational_value && metrics.educational_value < 0.3) {
      recommendations.push('Low educational value - content may not be suitable for learning');
    }

    return recommendations;
  }

  /**
   * Stores quality metrics in database
   */
  private async storeQualityMetrics(metrics: ContentQualityMetrics): Promise<void> {
    try {
      await prisma.content_quality_metrics.upsert({
        where: {
          chunk_id: metrics.chunk_id
        },
        update: {
          text_length: metrics.text_length,
          information_density: metrics.information_density,
          content_type: metrics.content_type,
          quality_score: metrics.quality_score,
          filter_reasons: metrics.filter_reasons,
          coherence_score: metrics.coherence_score,
          educational_value: metrics.educational_value
        },
        create: {
          chunk_id: metrics.chunk_id,
          text_length: metrics.text_length,
          information_density: metrics.information_density,
          content_type: metrics.content_type,
          quality_score: metrics.quality_score,
          filter_reasons: metrics.filter_reasons,
          coherence_score: metrics.coherence_score,
          educational_value: metrics.educational_value
        }
      });
    } catch (error) {
      logger.error('Failed to store quality metrics', {
        chunkId: metrics.chunk_id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Helper method to identify metadata content
   */
  private looksLikeMetadata(text: string): boolean {
    const metadataPatterns = [
      /copyright|©|\(c\)/i,
      /page\s+\d+/i,
      /chapter\s+\d+/i,
      /table\s+of\s+contents/i,
      /bibliography|references/i,
      /author:|date:|title:/i,
      /isbn|doi|issn/i
    ];

    return metadataPatterns.some(pattern => pattern.test(text));
  }

  /**
   * Helper method to identify noise content
   */
  private looksLikeNoise(text: string): boolean {
    const noisePatterns = [
      /click\s+here/i,
      /advertisement|ads/i,
      /subscribe|newsletter/i,
      /cookie\s+policy/i,
      /privacy\s+policy/i,
      /terms\s+of\s+service/i,
      /navigation|menu/i,
      /^\s*\d+\s*$/, // Just numbers
      /^\s*[^\w\s]{3,}\s*$/ // Just punctuation
    ];

    const wordCount = text.trim().split(/\s+/).length;
    if (wordCount < 3) return true; // Too short to be meaningful

    return noisePatterns.some(pattern => pattern.test(text));
  }

  /**
   * Gets quality report for a document
   */
  async getDocumentQualityReport(documentId: string): Promise<{
    totalChunks: number;
    passedChunks: number;
    failedChunks: number;
    averageQualityScore: number;
    contentTypeDistribution: Record<string, number>;
    commonFilterReasons: Array<{reason: string, count: number}>;
  }> {
    const qualityMetrics = await prisma.content_quality_metrics.findMany({
      where: {
        chunk_id: {
          in: await prisma.content_chunks.findMany({
            where: { document_id: documentId },
            select: { id: true }
          }).then(chunks => chunks.map(c => c.id))
        }
      }
    });

    const totalChunks = qualityMetrics.length;
    const passedChunks = qualityMetrics.filter(m => m.quality_score >= this.config.minQualityScore).length;
    const averageQualityScore = totalChunks > 0 
      ? qualityMetrics.reduce((sum, m) => sum + (m.quality_score?.toNumber() || 0), 0) / totalChunks
      : 0;

    const contentTypeDistribution: Record<string, number> = {};
    qualityMetrics.forEach(m => {
      contentTypeDistribution[m.content_type] = (contentTypeDistribution[m.content_type] || 0) + 1;
    });

    const filterReasonCounts: Record<string, number> = {};
    qualityMetrics.forEach(m => {
      m.filter_reasons.forEach(reason => {
        filterReasonCounts[reason] = (filterReasonCounts[reason] || 0) + 1;
      });
    });

    const commonFilterReasons = Object.entries(filterReasonCounts)
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalChunks,
      passedChunks,
      failedChunks: totalChunks - passedChunks,
      averageQualityScore,
      contentTypeDistribution,
      commonFilterReasons
    };
  }
}