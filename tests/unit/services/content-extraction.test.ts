import { describe, it, expect, beforeEach } from 'vitest';
import { ContentExtractionService } from '../../../src/lib/services/content-extraction';
import { ParsingResult, DocumentChunk } from '../../../src/types/document-parsing';

describe('ContentExtractionService', () => {
  let service: ContentExtractionService;

  beforeEach(() => {
    service = new ContentExtractionService();
  });

  describe('validateExtractedContent', () => {
    it('should validate successful parsing result', () => {
      const parsingResult: ParsingResult = {
        success: true,
        extractedText: 'This is a comprehensive document with sufficient content for validation. It contains multiple sentences and meaningful information.',
        confidenceScore: 0.85,
        structureElements: [
          {
            type: 'heading',
            level: 1,
            content: 'Main Heading',
            order: 0
          },
          {
            type: 'paragraph',
            content: 'This is a paragraph',
            order: 1
          }
        ]
      };

      const result = service.validateExtractedContent(parsingResult);

      expect(result.isValid).toBe(true);
      expect(result.score).toBeGreaterThan(0.5);
      expect(result.issues.filter(i => i.severity === 'error')).toHaveLength(0);
    });

    it('should detect content too short', () => {
      const parsingResult: ParsingResult = {
        success: true,
        extractedText: 'Short',
        confidenceScore: 0.9,
        structureElements: []
      };

      const result = service.validateExtractedContent(parsingResult, 100);

      expect(result.isValid).toBe(false);
      expect(result.issues.some(i => i.type === 'MISSING_CONTENT')).toBe(true);
      expect(result.score).toBeLessThan(0.8);
    });

    it('should detect low confidence score', () => {
      const parsingResult: ParsingResult = {
        success: true,
        extractedText: 'This is a document with sufficient length to pass the minimum content requirement but has low confidence score.',
        confidenceScore: 0.5,
        structureElements: []
      };

      const result = service.validateExtractedContent(parsingResult, 50, 0.8);

      expect(result.issues.some(i => i.type === 'LOW_CONFIDENCE')).toBe(true);
    });

    it('should detect structure loss', () => {
      const parsingResult: ParsingResult = {
        success: true,
        extractedText: 'This document has content but lost all structure during parsing process.',
        confidenceScore: 0.9,
        structureElements: []
      };

      const result = service.validateExtractedContent(parsingResult);

      expect(result.issues.some(i => i.type === 'STRUCTURE_LOSS')).toBe(true);
    });

    it('should detect encoding issues', () => {
      const parsingResult: ParsingResult = {
        success: true,
        extractedText: 'This text has encoding issues with characters like â€™ and â€œ',
        confidenceScore: 0.9,
        structureElements: [
          {
            type: 'paragraph',
            content: 'Test',
            order: 0
          }
        ]
      };

      const result = service.validateExtractedContent(parsingResult);

      expect(result.issues.some(i => i.type === 'ENCODING_ERROR')).toBe(true);
    });

    it('should handle failed parsing', () => {
      const parsingResult: ParsingResult = {
        success: false,
        error: 'Parsing completely failed'
      };

      const result = service.validateExtractedContent(parsingResult);

      expect(result.isValid).toBe(false);
      expect(result.score).toBe(0);
      expect(result.issues.some(i => i.type === 'MISSING_CONTENT')).toBe(true);
    });
  });

  describe('calculateContentMetrics', () => {
    it('should calculate basic metrics correctly', () => {
      const text = 'This is a test document. It has multiple sentences. Each sentence contributes to the word count.';

      const metrics = service.calculateContentMetrics(text);

      expect(metrics.wordCount).toBe(16);
      expect(metrics.sentenceCount).toBe(3);
      expect(metrics.languageDetected).toBe('en');
      expect(metrics.readabilityScore).toBeGreaterThan(0);
      expect(metrics.structureComplexity).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty text', () => {
      const metrics = service.calculateContentMetrics('');

      expect(metrics.wordCount).toBe(0);
      expect(metrics.sentenceCount).toBe(0);
      expect(metrics.readabilityScore).toBe(0);
    });

    it('should detect structure complexity', () => {
      const complexText = `
# Main Heading

This is a paragraph with some content.

## Sub Heading

- First bullet point
- Second bullet point
- Third bullet point

1. Numbered list item
2. Another numbered item

| Column 1 | Column 2 |
|----------|----------|
| Data 1   | Data 2   |

**Bold text** and *italic text* formatting.
      `;

      const metrics = service.calculateContentMetrics(complexText);

      expect(metrics.structureComplexity).toBeGreaterThan(0.3);
    });

    it('should estimate readability score', () => {
      const simpleText = 'This is simple. It has short words. Easy to read.';
      const complexText = 'This is an extraordinarily complex sentence with multisyllabic words that significantly increases the complexity of the readability assessment.';

      const simpleMetrics = service.calculateContentMetrics(simpleText);
      const complexMetrics = service.calculateContentMetrics(complexText);

      expect(simpleMetrics.readabilityScore).toBeGreaterThan(complexMetrics.readabilityScore);
    });
  });

  describe('optimizeContentChunks', () => {
    it('should optimize chunks within target size', () => {
      const chunks: DocumentChunk[] = [
        {
          content: 'Short chunk',
          order: 0,
          tokenCount: 50,
          structureType: 'paragraph'
        },
        {
          content: 'Another short chunk',
          order: 1,
          tokenCount: 60,
          structureType: 'paragraph'
        }
      ];

      const optimized = service.optimizeContentChunks(chunks, 100);

      expect(optimized.length).toBe(2);
      expect(optimized[0].tokenCount).toBeLessThanOrEqual(100);
      expect(optimized[1].tokenCount).toBeLessThanOrEqual(100);
    });

    it('should split large chunks', () => {
      const largeChunk: DocumentChunk = {
        content: 'This is a very large chunk of text that exceeds the target token size. It contains multiple sentences. Each sentence should be preserved. The chunk should be split appropriately. This ensures optimal processing.',
        order: 0,
        tokenCount: 200,
        structureType: 'paragraph'
      };

      const optimized = service.optimizeContentChunks([largeChunk], 50);

      expect(optimized.length).toBeGreaterThan(1);
      optimized.forEach(chunk => {
        expect(chunk.tokenCount).toBeLessThanOrEqual(50);
      });
    });

    it('should maintain order in optimized chunks', () => {
      const chunks: DocumentChunk[] = [
        {
          content: 'First chunk content',
          order: 0,
          tokenCount: 30,
          structureType: 'paragraph'
        },
        {
          content: 'Second chunk with more content that will be split into multiple parts for optimization',
          order: 1,
          tokenCount: 150,
          structureType: 'paragraph'
        },
        {
          content: 'Third chunk content',
          order: 2,
          tokenCount: 40,
          structureType: 'paragraph'
        }
      ];

      const optimized = service.optimizeContentChunks(chunks, 60);

      // Check that order is maintained
      for (let i = 1; i < optimized.length; i++) {
        expect(optimized[i].order).toBeGreaterThanOrEqual(optimized[i - 1].order);
      }
    });
  });

  describe('generateContentPreview', () => {
    it('should return full text if within limit', () => {
      const shortText = 'This is a short text.';

      const preview = service.generateContentPreview(shortText, 100);

      expect(preview).toBe(shortText);
    });

    it('should truncate at sentence boundary', () => {
      const longText = 'This is the first sentence. This is the second sentence. This is the third sentence that should be truncated.';

      const preview = service.generateContentPreview(longText, 60);

      expect(preview).toBe('This is the first sentence. This is the second sentence.');
      expect(preview.length).toBeLessThanOrEqual(60);
    });

    it('should truncate at word boundary if no sentence break', () => {
      const longText = 'This is a very long sentence without any punctuation marks to break it up naturally';

      const preview = service.generateContentPreview(longText, 50);

      expect(preview.endsWith('...')).toBe(true);
      expect(preview.length).toBeLessThanOrEqual(53); // 50 + '...'
    });
  });

  describe('validateSourceDocumentTraceability', () => {
    const documentId = 'test-doc-123';
    const originalText = 'This is the original document content. It contains multiple sentences for testing traceability validation.';

    it('should validate chunks match source content', () => {
      const validChunks: DocumentChunk[] = [
        {
          content: 'This is the original document content.',
          order: 0,
          tokenCount: 20,
          structureType: 'paragraph'
        },
        {
          content: 'It contains multiple sentences for testing traceability validation.',
          order: 1,
          tokenCount: 18,
          structureType: 'paragraph'
        }
      ];

      const issues = service.validateSourceDocumentTraceability(validChunks, originalText, documentId);

      expect(issues).toHaveLength(0);
    });

    it('should detect chunks not found in source', () => {
      const invalidChunks: DocumentChunk[] = [
        {
          content: 'This content does not exist in the original document.',
          order: 0,
          tokenCount: 25,
          structureType: 'paragraph'
        }
      ];

      const issues = service.validateSourceDocumentTraceability(invalidChunks, originalText, documentId);

      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0].type).toBe('MISSING_CONTENT');
      expect(issues[0].severity).toBe('error');
    });

    it('should detect significant content loss', () => {
      const shortChunks: DocumentChunk[] = [
        {
          content: 'This is',
          order: 0,
          tokenCount: 5,
          structureType: 'paragraph'
        }
      ];

      const issues = service.validateSourceDocumentTraceability(shortChunks, originalText, documentId);

      expect(issues.some(i => i.type === 'MISSING_CONTENT' && i.message.includes('content loss'))).toBe(true);
    });

    it('should include location information in issues', () => {
      const invalidChunks: DocumentChunk[] = [
        {
          content: 'Non-existent content',
          order: 5,
          tokenCount: 10,
          structureType: 'paragraph'
        }
      ];

      const issues = service.validateSourceDocumentTraceability(invalidChunks, originalText, documentId);

      expect(issues[0].location).toContain(documentId);
      expect(issues[0].location).toContain('Chunk: 5');
    });
  });
});