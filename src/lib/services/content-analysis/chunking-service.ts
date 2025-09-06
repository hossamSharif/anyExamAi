import { 
  ContentChunkExtended, 
  ChunkingStrategy, 
  ChunkingResult, 
  SemanticBoundary,
  ChunkMetadata
} from '@/types/content-analysis';
import { logger } from '@/lib/monitoring/logger';

export class ContentChunkingService {
  private static readonly DEFAULT_STRATEGIES: Record<string, ChunkingStrategy> = {
    PDF: {
      maxChunkSize: 1000,
      minChunkSize: 200,
      overlapPercentage: 10,
      respectSentenceBoundaries: true,
      respectParagraphBoundaries: true,
      respectSectionBoundaries: true,
      documentType: 'PDF'
    },
    TXT: {
      maxChunkSize: 800,
      minChunkSize: 150,
      overlapPercentage: 15,
      respectSentenceBoundaries: true,
      respectParagraphBoundaries: true,
      respectSectionBoundaries: false,
      documentType: 'TXT'
    },
    DOCX: {
      maxChunkSize: 1200,
      minChunkSize: 250,
      overlapPercentage: 12,
      respectSentenceBoundaries: true,
      respectParagraphBoundaries: true,
      respectSectionBoundaries: true,
      documentType: 'DOCX'
    },
    HTML: {
      maxChunkSize: 900,
      minChunkSize: 180,
      overlapPercentage: 8,
      respectSentenceBoundaries: true,
      respectParagraphBoundaries: true,
      respectSectionBoundaries: true,
      documentType: 'HTML'
    },
    MARKDOWN: {
      maxChunkSize: 1100,
      minChunkSize: 220,
      overlapPercentage: 10,
      respectSentenceBoundaries: true,
      respectParagraphBoundaries: true,
      respectSectionBoundaries: true,
      documentType: 'MARKDOWN'
    }
  };

  /**
   * Performs semantic-aware text segmentation preserving document structure
   */
  async chunkContent(
    content: string,
    documentId: string,
    documentType: 'PDF' | 'TXT' | 'DOCX' | 'HTML' | 'MARKDOWN',
    customStrategy?: Partial<ChunkingStrategy>
  ): Promise<ChunkingResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting content chunking', {
        documentId,
        documentType,
        contentLength: content.length
      });

      // Get chunking strategy
      const strategy = {
        ...ContentChunkingService.DEFAULT_STRATEGIES[documentType],
        ...customStrategy
      };

      // Detect semantic boundaries
      const boundaries = this.detectSemanticBoundaries(content, documentType);
      
      // Create chunks with boundary awareness
      const chunks = await this.createSemanticChunks(
        content,
        boundaries,
        strategy,
        documentId
      );

      // Extract metadata for each chunk
      const chunksWithMetadata = await Promise.all(
        chunks.map((chunk, index) => this.extractChunkMetadata(chunk, content, index))
      );

      const processingTimeMs = Date.now() - startTime;
      const avgChunkSize = chunksWithMetadata.reduce((acc, chunk) => 
        acc + chunk.content_text.length, 0) / chunksWithMetadata.length;

      const result: ChunkingResult = {
        chunks: chunksWithMetadata,
        totalChunks: chunksWithMetadata.length,
        avgChunkSize,
        processingTimeMs,
        qualityScore: this.calculateChunkingQuality(chunksWithMetadata, boundaries),
        boundariesPreserved: this.countPreservedBoundaries(chunksWithMetadata, boundaries)
      };

      logger.info('Content chunking completed', {
        documentId,
        totalChunks: result.totalChunks,
        avgChunkSize: result.avgChunkSize,
        qualityScore: result.qualityScore,
        processingTimeMs
      });

      return result;
    } catch (error) {
      const processingTimeMs = Date.now() - startTime;
      logger.error('Content chunking failed', {
        documentId,
        documentType,
        processingTimeMs,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Content chunking failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Detects semantic boundaries in the text based on document type
   */
  private detectSemanticBoundaries(content: string, documentType: string): SemanticBoundary[] {
    const boundaries: SemanticBoundary[] = [];
    
    // Sentence boundaries
    const sentenceRegex = /[.!?]+\s+/g;
    let match;
    while ((match = sentenceRegex.exec(content)) !== null) {
      boundaries.push({
        position: match.index + match[0].length,
        type: 'SENTENCE',
        confidence: 0.9,
        contextBefore: content.substring(Math.max(0, match.index - 20), match.index),
        contextAfter: content.substring(match.index + match[0].length, match.index + match[0].length + 20)
      });
    }

    // Paragraph boundaries
    const paragraphRegex = /\n\s*\n/g;
    while ((match = paragraphRegex.exec(content)) !== null) {
      boundaries.push({
        position: match.index + match[0].length,
        type: 'PARAGRAPH',
        confidence: 0.95,
        contextBefore: content.substring(Math.max(0, match.index - 30), match.index),
        contextAfter: content.substring(match.index + match[0].length, match.index + match[0].length + 30)
      });
    }

    // Document-type specific boundaries
    if (documentType === 'MARKDOWN') {
      this.addMarkdownBoundaries(content, boundaries);
    } else if (documentType === 'HTML') {
      this.addHTMLBoundaries(content, boundaries);
    }

    // Sort by position
    return boundaries.sort((a, b) => a.position - b.position);
  }

  /**
   * Adds Markdown-specific semantic boundaries
   */
  private addMarkdownBoundaries(content: string, boundaries: SemanticBoundary[]): void {
    // Headers
    const headerRegex = /^#{1,6}\s+(.+)$/gm;
    let match;
    while ((match = headerRegex.exec(content)) !== null) {
      const headerLevel = match[0].match(/^#+/)?.[0].length || 1;
      boundaries.push({
        position: match.index,
        type: headerLevel <= 2 ? 'CHAPTER' : 'SECTION',
        confidence: 0.98,
        contextBefore: content.substring(Math.max(0, match.index - 40), match.index),
        contextAfter: content.substring(match.index, match.index + match[0].length + 40)
      });
    }
  }

  /**
   * Adds HTML-specific semantic boundaries
   */
  private addHTMLBoundaries(content: string, boundaries: SemanticBoundary[]): void {
    // HTML headers
    const headerRegex = /<h[1-6][^>]*>.*?<\/h[1-6]>/gi;
    let match;
    while ((match = headerRegex.exec(content)) !== null) {
      const headerLevel = parseInt(match[0].match(/<h([1-6])/i)?.[1] || '3');
      boundaries.push({
        position: match.index,
        type: headerLevel <= 2 ? 'CHAPTER' : 'SECTION',
        confidence: 0.97,
        contextBefore: content.substring(Math.max(0, match.index - 40), match.index),
        contextAfter: content.substring(match.index, match.index + match[0].length + 40)
      });
    }

    // HTML paragraphs
    const pRegex = /<p[^>]*>.*?<\/p>/gi;
    while ((match = pRegex.exec(content)) !== null) {
      boundaries.push({
        position: match.index + match[0].length,
        type: 'PARAGRAPH',
        confidence: 0.85,
        contextBefore: content.substring(Math.max(0, match.index - 30), match.index),
        contextAfter: content.substring(match.index + match[0].length, match.index + match[0].length + 30)
      });
    }
  }

  /**
   * Creates semantic chunks with boundary awareness and overlap
   */
  private async createSemanticChunks(
    content: string,
    boundaries: SemanticBoundary[],
    strategy: ChunkingStrategy,
    documentId: string
  ): Promise<ContentChunkExtended[]> {
    const chunks: ContentChunkExtended[] = [];
    const overlapSize = Math.floor((strategy.maxChunkSize * strategy.overlapPercentage) / 100);
    
    let currentPosition = 0;
    let chunkOrder = 0;

    while (currentPosition < content.length) {
      const chunkStart = currentPosition;
      let chunkEnd = Math.min(currentPosition + strategy.maxChunkSize, content.length);

      // Adjust chunk end based on boundaries
      if (strategy.respectSentenceBoundaries || strategy.respectParagraphBoundaries || strategy.respectSectionBoundaries) {
        chunkEnd = this.adjustChunkEndForBoundaries(
          chunkStart,
          chunkEnd,
          boundaries,
          strategy,
          content.length
        );
      }

      // Ensure minimum chunk size
      if (chunkEnd - chunkStart < strategy.minChunkSize && chunkEnd < content.length) {
        chunkEnd = Math.min(chunkStart + strategy.minChunkSize, content.length);
      }

      const chunkText = content.substring(chunkStart, chunkEnd).trim();
      
      if (chunkText.length > 0) {
        chunks.push({
          id: '', // Will be set by database
          source_type: 'document',
          document_id: documentId,
          content_text: chunkText,
          chunk_order: chunkOrder++,
          token_count: this.estimateTokenCount(chunkText),
          created_at: new Date(),
          chunk_metadata: {} as ChunkMetadata, // Will be filled by extractChunkMetadata
          processing_time_ms: 0
        });
      }

      // Move to next chunk with overlap
      const nextStart = Math.max(chunkEnd - overlapSize, chunkStart + 1);
      currentPosition = nextStart;

      // Break if we're not making progress
      if (nextStart <= chunkStart) {
        currentPosition = chunkEnd;
      }
    }

    return chunks;
  }

  /**
   * Adjusts chunk end position to respect semantic boundaries
   */
  private adjustChunkEndForBoundaries(
    chunkStart: number,
    chunkEnd: number,
    boundaries: SemanticBoundary[],
    strategy: ChunkingStrategy,
    contentLength: number
  ): number {
    // Find boundaries within the chunk range
    const relevantBoundaries = boundaries.filter(b => 
      b.position >= chunkStart && b.position <= chunkEnd
    );

    if (relevantBoundaries.length === 0) {
      return chunkEnd;
    }

    // Prioritize boundary types based on strategy
    const priorityOrder = ['SENTENCE', 'PARAGRAPH', 'SECTION', 'CHAPTER'];
    const allowedTypes = [];
    
    if (strategy.respectSentenceBoundaries) allowedTypes.push('SENTENCE');
    if (strategy.respectParagraphBoundaries) allowedTypes.push('PARAGRAPH');
    if (strategy.respectSectionBoundaries) allowedTypes.push('SECTION', 'CHAPTER');

    // Find the best boundary to break at
    let bestBoundary: SemanticBoundary | null = null;
    
    for (const type of priorityOrder.reverse()) {
      if (!allowedTypes.includes(type)) continue;
      
      const boundariesOfType = relevantBoundaries
        .filter(b => b.type === type)
        .sort((a, b) => b.position - a.position); // Start from the end
      
      for (const boundary of boundariesOfType) {
        const potentialEnd = boundary.position;
        if (potentialEnd - chunkStart >= strategy.minChunkSize) {
          bestBoundary = boundary;
          break;
        }
      }
      
      if (bestBoundary) break;
    }

    return bestBoundary ? bestBoundary.position : chunkEnd;
  }

  /**
   * Extracts metadata for a chunk
   */
  private async extractChunkMetadata(
    chunk: ContentChunkExtended,
    fullContent: string,
    chunkIndex: number
  ): Promise<ContentChunkExtended> {
    const chunkText = chunk.content_text;
    
    // Extract headers (lines that look like titles)
    const headers = this.extractHeaders(chunkText);
    
    // Analyze formatting
    const formatting = this.analyzeFormatting(chunkText);
    
    // Determine content type
    const contentType = this.determineContentType(chunkText, headers);
    
    // Calculate position info
    const position = {
      paragraph: chunkIndex + 1,
      section: this.findSectionName(chunk, fullContent)
    };

    // Determine semantic boundaries
    const semanticBoundaries = {
      startsSection: this.startsNewSection(chunkText),
      endsSection: this.endsSection(chunkText)
    };

    chunk.chunk_metadata = {
      headers,
      formatting,
      position,
      contentType,
      semanticBoundaries
    };

    return chunk;
  }

  /**
   * Extracts header text from chunk
   */
  private extractHeaders(text: string): string[] {
    const headers: string[] = [];
    
    // Markdown headers
    const markdownHeaders = text.match(/^#{1,6}\s+(.+)$/gm);
    if (markdownHeaders) {
      headers.push(...markdownHeaders.map(h => h.replace(/^#+\s+/, '')));
    }

    // HTML headers
    const htmlHeaders = text.match(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi);
    if (htmlHeaders) {
      headers.push(...htmlHeaders.map(h => h.replace(/<\/?h[1-6][^>]*>/gi, '')));
    }

    // Title-case lines (potential headers)
    const lines = text.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.length > 0 && trimmed.length < 100 && 
          trimmed === trimmed.toUpperCase() && trimmed.match(/[A-Z]/)) {
        headers.push(trimmed);
      }
    }

    return [...new Set(headers)]; // Remove duplicates
  }

  /**
   * Analyzes text formatting
   */
  private analyzeFormatting(text: string) {
    return {
      isBold: /\*\*.*\*\*|<b>.*<\/b>|<strong>.*<\/strong>/i.test(text),
      isItalic: /\*.*\*|<i>.*<\/i>|<em>.*<\/em>/i.test(text),
      isTitle: this.looksLikeTitle(text),
      fontSize: this.extractFontSize(text)
    };
  }

  /**
   * Determines if text looks like a title
   */
  private looksLikeTitle(text: string): boolean {
    const firstLine = text.split('\n')[0].trim();
    return firstLine.length > 0 && firstLine.length < 200 && 
           !firstLine.endsWith('.') && firstLine.match(/^[A-Z]/) !== null;
  }

  /**
   * Extracts font size information from HTML/CSS
   */
  private extractFontSize(text: string): string | undefined {
    const fontSizeMatch = text.match(/font-size:\s*([^;]+)/i);
    return fontSizeMatch ? fontSizeMatch[1].trim() : undefined;
  }

  /**
   * Determines content type of chunk
   */
  private determineContentType(
    text: string, 
    headers: string[]
  ): 'HEADER' | 'BODY' | 'METADATA' | 'NOISE' {
    // Check if it's primarily headers
    if (headers.length > 0 && text.trim().length < 200) {
      return 'HEADER';
    }

    // Check for metadata patterns
    if (this.looksLikeMetadata(text)) {
      return 'METADATA';
    }

    // Check for noise (navigation, ads, etc.)
    if (this.looksLikeNoise(text)) {
      return 'NOISE';
    }

    return 'BODY';
  }

  /**
   * Checks if text looks like metadata
   */
  private looksLikeMetadata(text: string): boolean {
    const metadataPatterns = [
      /copyright|©|\(c\)/i,
      /page\s+\d+/i,
      /chapter\s+\d+/i,
      /table\s+of\s+contents/i,
      /bibliography|references/i,
      /author:|date:|title:/i
    ];

    return metadataPatterns.some(pattern => pattern.test(text));
  }

  /**
   * Checks if text looks like noise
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
    if (wordCount < 5) return true; // Too short to be meaningful

    return noisePatterns.some(pattern => pattern.test(text));
  }

  /**
   * Finds section name for chunk position
   */
  private findSectionName(chunk: ContentChunkExtended, fullContent: string): string | undefined {
    // This is a simplified implementation - in practice, you'd want more sophisticated section detection
    const chunkStart = fullContent.indexOf(chunk.content_text);
    if (chunkStart === -1) return undefined;

    // Look backwards for the nearest header
    const contentBefore = fullContent.substring(0, chunkStart);
    const headerMatch = contentBefore.match(/(?:^#{1,6}\s+(.+)$|<h[1-6][^>]*>(.*?)<\/h[1-6]>)/gm);
    
    if (headerMatch && headerMatch.length > 0) {
      const lastHeader = headerMatch[headerMatch.length - 1];
      return lastHeader.replace(/^#+\s+|<\/?h[1-6][^>]*>/gi, '');
    }

    return undefined;
  }

  /**
   * Checks if chunk starts a new section
   */
  private startsNewSection(text: string): boolean {
    return /^#{1,6}\s+|^<h[1-6]|^[A-Z][^.]{10,100}$/.test(text.trim());
  }

  /**
   * Checks if chunk ends a section
   */
  private endsSection(text: string): boolean {
    return text.trim().endsWith('\n\n') || /conclusion|summary|end/i.test(text.slice(-50));
  }

  /**
   * Estimates token count for text
   */
  private estimateTokenCount(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  /**
   * Calculates overall chunking quality score
   */
  private calculateChunkingQuality(
    chunks: ContentChunkExtended[], 
    boundaries: SemanticBoundary[]
  ): number {
    let score = 0;
    let factors = 0;

    // Size consistency (30%)
    const sizes = chunks.map(c => c.content_text.length);
    const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
    const variance = sizes.reduce((acc, size) => acc + Math.pow(size - avgSize, 2), 0) / sizes.length;
    const sizeScore = Math.max(0, 100 - (Math.sqrt(variance) / avgSize) * 100);
    score += sizeScore * 0.3;
    factors += 0.3;

    // Boundary preservation (40%)
    const boundaryScore = this.calculateBoundaryPreservationScore(chunks, boundaries);
    score += boundaryScore * 0.4;
    factors += 0.4;

    // Content type distribution (30%)
    const contentTypes = chunks.map(c => c.chunk_metadata.contentType);
    const bodyChunks = contentTypes.filter(t => t === 'BODY').length;
    const contentDistributionScore = (bodyChunks / chunks.length) * 100;
    score += contentDistributionScore * 0.3;
    factors += 0.3;

    return Math.round(score / factors);
  }

  /**
   * Calculates boundary preservation score
   */
  private calculateBoundaryPreservationScore(
    chunks: ContentChunkExtended[], 
    boundaries: SemanticBoundary[]
  ): number {
    if (boundaries.length === 0) return 100;

    let preservedBoundaries = 0;
    
    for (const boundary of boundaries) {
      const boundaryPreserved = chunks.some(chunk => {
        const chunkStart = chunk.content_text.indexOf(chunk.content_text);
        const chunkEnd = chunkStart + chunk.content_text.length;
        // Check if boundary falls at chunk start or end
        return Math.abs(boundary.position - chunkStart) < 10 || 
               Math.abs(boundary.position - chunkEnd) < 10;
      });
      
      if (boundaryPreserved) {
        preservedBoundaries++;
      }
    }

    return (preservedBoundaries / boundaries.length) * 100;
  }

  /**
   * Counts preserved boundaries
   */
  private countPreservedBoundaries(
    chunks: ContentChunkExtended[], 
    boundaries: SemanticBoundary[]
  ): number {
    return Math.round((this.calculateBoundaryPreservationScore(chunks, boundaries) / 100) * boundaries.length);
  }
}