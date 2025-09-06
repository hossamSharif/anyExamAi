import {
  ContentValidationResult,
  ValidationIssue,
  ContentMetrics,
  ParsingResult,
  DocumentChunk
} from '../../types/document-parsing';

export class ContentExtractionService {
  
  validateExtractedContent(
    parsingResult: ParsingResult,
    minContentLength: number = 100,
    minConfidenceScore: number = 0.7
  ): ContentValidationResult {
    const issues: ValidationIssue[] = [];
    let score = 1.0;

    if (!parsingResult.success) {
      issues.push({
        type: 'MISSING_CONTENT',
        message: 'Parsing failed completely',
        severity: 'error'
      });
      score = 0;
    } else {
      // Check content length
      if (!parsingResult.extractedText || parsingResult.extractedText.length < minContentLength) {
        issues.push({
          type: 'MISSING_CONTENT',
          message: `Extracted content too short (${parsingResult.extractedText?.length || 0} chars, minimum ${minContentLength})`,
          severity: 'error'
        });
        score -= 0.3;
      }

      // Check confidence score
      if (parsingResult.confidenceScore && parsingResult.confidenceScore < minConfidenceScore) {
        issues.push({
          type: 'LOW_CONFIDENCE',
          message: `Extraction confidence below threshold (${parsingResult.confidenceScore.toFixed(2)}, minimum ${minConfidenceScore})`,
          severity: 'warning'
        });
        score -= 0.2;
      }

      // Check structure preservation
      if (!parsingResult.structureElements || parsingResult.structureElements.length === 0) {
        issues.push({
          type: 'STRUCTURE_LOSS',
          message: 'No document structure elements detected',
          severity: 'warning'
        });
        score -= 0.1;
      }

      // Check for encoding issues
      if (parsingResult.extractedText && this.hasEncodingIssues(parsingResult.extractedText)) {
        issues.push({
          type: 'ENCODING_ERROR',
          message: 'Potential text encoding issues detected',
          severity: 'warning'
        });
        score -= 0.1;
      }
    }

    // Calculate content metrics
    const metrics = this.calculateContentMetrics(parsingResult.extractedText || '');

    return {
      isValid: score > 0.5 && issues.filter(i => i.severity === 'error').length === 0,
      score: Math.max(0, score),
      issues,
      metrics
    };
  }

  calculateContentMetrics(text: string): ContentMetrics {
    const words = text.trim().split(/\s+/).filter(word => word.length > 0);
    const sentences = text.split(/[.!?]+/).filter(sentence => sentence.trim().length > 0);
    
    return {
      wordCount: words.length,
      sentenceCount: sentences.length,
      readabilityScore: this.calculateReadabilityScore(text, words, sentences),
      languageDetected: this.detectLanguage(text),
      structureComplexity: this.calculateStructureComplexity(text)
    };
  }

  private calculateReadabilityScore(text: string, words: string[], sentences: string[]): number {
    if (sentences.length === 0 || words.length === 0) return 0;
    
    // Simple Flesch Reading Ease approximation
    const avgWordsPerSentence = words.length / sentences.length;
    const avgSyllablesPerWord = this.estimateSyllables(words);
    
    const fleschScore = 206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord);
    
    // Normalize to 0-1 scale
    return Math.max(0, Math.min(1, fleschScore / 100));
  }

  private estimateSyllables(words: string[]): number {
    const totalSyllables = words.reduce((sum, word) => {
      return sum + this.countSyllables(word.toLowerCase());
    }, 0);
    
    return totalSyllables / words.length;
  }

  private countSyllables(word: string): number {
    if (word.length <= 3) return 1;
    
    // Remove ending 'e' if present
    word = word.replace(/e$/, '');
    
    // Count vowel groups
    const vowels = word.match(/[aeiouy]+/g);
    return vowels ? vowels.length : 1;
  }

  private detectLanguage(text: string): string {
    // Simple language detection based on common words
    const englishWords = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by'];
    const words = text.toLowerCase().split(/\s+/);
    const englishCount = words.filter(word => englishWords.includes(word)).length;
    
    if (englishCount > words.length * 0.05) {
      return 'en';
    }
    
    return 'unknown';
  }

  private calculateStructureComplexity(text: string): number {
    let complexity = 0;
    
    // Check for headings (lines that are shorter and potentially titles)
    const lines = text.split('\n').filter(line => line.trim().length > 0);
    const headingLines = lines.filter(line => 
      line.length < 60 && 
      !line.endsWith('.') && 
      line.split(' ').length < 10
    );
    
    complexity += Math.min(0.3, headingLines.length / lines.length);
    
    // Check for lists
    const listItems = lines.filter(line => 
      /^\s*[-*•]\s/.test(line) || /^\s*\d+\.\s/.test(line)
    );
    
    complexity += Math.min(0.2, listItems.length / lines.length);
    
    // Check for tables (lines with multiple tabs or spaces)
    const tableLines = lines.filter(line => 
      (line.match(/\t/g) || []).length > 2 || 
      (line.match(/\s{4,}/g) || []).length > 1
    );
    
    complexity += Math.min(0.2, tableLines.length / lines.length);
    
    // Check for formatting indicators
    const formattedText = text.match(/\*\*.*?\*\*|__.*?__|_.*?_|\*.*?\*/g) || [];
    complexity += Math.min(0.3, formattedText.length / (text.length / 100));
    
    return Math.min(1.0, complexity);
  }

  private hasEncodingIssues(text: string): boolean {
    // Check for common encoding issue indicators
    const encodingIssuePatterns = [
      /[^\x00-\x7F\u00A0-\u024F\u1E00-\u1EFF]/g, // Non-standard characters
      /\uFFFD/g, // Replacement character
      /â€™|â€œ|â€\?/g, // Common UTF-8 to Latin-1 conversion issues
    ];
    
    return encodingIssuePatterns.some(pattern => pattern.test(text));
  }

  optimizeContentChunks(chunks: DocumentChunk[], targetTokenSize: number = 800): DocumentChunk[] {
    const optimizedChunks: DocumentChunk[] = [];
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      
      if (chunk.tokenCount <= targetTokenSize) {
        optimizedChunks.push(chunk);
        continue;
      }
      
      // Split large chunks
      const sentences = chunk.content.split(/[.!?]+/).filter(s => s.trim().length > 0);
      let currentContent = '';
      let currentTokens = 0;
      let subChunkOrder = 0;
      
      for (const sentence of sentences) {
        const sentenceTokens = Math.ceil(sentence.length / 4); // Rough token estimation
        
        if (currentTokens + sentenceTokens > targetTokenSize && currentContent.length > 0) {
          optimizedChunks.push({
            content: currentContent.trim(),
            order: chunk.order + (subChunkOrder / 100), // Maintain order with decimals
            tokenCount: currentTokens,
            structureType: chunk.structureType
          });
          
          currentContent = sentence.trim();
          currentTokens = sentenceTokens;
          subChunkOrder++;
        } else {
          currentContent += (currentContent.length > 0 ? '. ' : '') + sentence.trim();
          currentTokens += sentenceTokens;
        }
      }
      
      // Add remaining content
      if (currentContent.length > 0) {
        optimizedChunks.push({
          content: currentContent.trim(),
          order: chunk.order + (subChunkOrder / 100),
          tokenCount: currentTokens,
          structureType: chunk.structureType
        });
      }
    }
    
    return optimizedChunks.sort((a, b) => a.order - b.order);
  }

  generateContentPreview(text: string, maxLength: number = 200): string {
    if (text.length <= maxLength) {
      return text;
    }
    
    // Find the last complete sentence within the limit
    const truncated = text.substring(0, maxLength);
    const lastSentenceEnd = Math.max(
      truncated.lastIndexOf('.'),
      truncated.lastIndexOf('!'),
      truncated.lastIndexOf('?')
    );
    
    if (lastSentenceEnd > maxLength * 0.7) {
      return truncated.substring(0, lastSentenceEnd + 1);
    }
    
    // If no good sentence break, truncate at word boundary
    const lastSpace = truncated.lastIndexOf(' ');
    return truncated.substring(0, lastSpace) + '...';
  }

  validateSourceDocumentTraceability(
    chunks: DocumentChunk[],
    originalText: string,
    documentId: string
  ): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check that all chunks have content from the original document
    for (const chunk of chunks) {
      const chunkWords = chunk.content.toLowerCase().split(/\s+/).slice(0, 10).join(' ');
      
      if (!originalText.toLowerCase().includes(chunkWords)) {
        issues.push({
          type: 'MISSING_CONTENT',
          message: `Chunk ${chunk.order} content not found in source document`,
          severity: 'error',
          location: `Document: ${documentId}, Chunk: ${chunk.order}`
        });
      }
    }
    
    // Check for content loss
    const totalChunkLength = chunks.reduce((sum, chunk) => sum + chunk.content.length, 0);
    const contentPreservationRatio = totalChunkLength / originalText.length;
    
    if (contentPreservationRatio < 0.8) {
      issues.push({
        type: 'MISSING_CONTENT',
        message: `Significant content loss detected (${Math.round((1 - contentPreservationRatio) * 100)}% of content lost)`,
        severity: 'warning',
        location: `Document: ${documentId}`
      });
    }
    
    return issues;
  }
}