import { describe, it, expect, beforeEach } from 'vitest';
import { ContentChunkingService } from '@/lib/services/content-analysis/chunking-service';

describe('ContentChunkingService', () => {
  let chunkingService: ContentChunkingService;

  beforeEach(() => {
    chunkingService = new ContentChunkingService();
  });

  describe('chunkContent', () => {
    it('should chunk basic text content with default strategy', async () => {
      const content = `
        Introduction

        This is the first paragraph with some meaningful content that should be chunked properly.
        It contains multiple sentences to test boundary detection.

        Section 1

        This is another paragraph in a different section. 
        It has different content and should be handled as a separate semantic unit.

        Conclusion

        This is the final section with concluding remarks.
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-1',
        'TXT'
      );

      expect(result.chunks.length).toBeGreaterThan(0);
      expect(result.totalChunks).toBe(result.chunks.length);
      expect(result.avgChunkSize).toBeGreaterThan(0);
      expect(result.processingTimeMs).toBeGreaterThan(0);
      expect(result.qualityScore).toBeGreaterThanOrEqual(0);
      expect(result.qualityScore).toBeLessThanOrEqual(100);

      // Verify chunk properties
      result.chunks.forEach((chunk, index) => {
        expect(chunk.document_id).toBe('test-doc-1');
        expect(chunk.source_type).toBe('document');
        expect(chunk.chunk_order).toBe(index);
        expect(chunk.content_text.length).toBeGreaterThan(0);
        expect(chunk.token_count).toBeGreaterThan(0);
        expect(chunk.chunk_metadata).toBeDefined();
        expect(chunk.created_at).toBeInstanceOf(Date);
      });
    });

    it('should respect markdown section boundaries', async () => {
      const content = `
# Main Title

This is the introduction paragraph under the main title.

## Section 1

This is content under section 1 with multiple sentences.
It should be chunked while respecting the section boundary.

## Section 2

This is content under section 2.
It has different content and structure.

### Subsection 2.1

This is a subsection with more detailed content.
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-markdown',
        'MARKDOWN'
      );

      expect(result.chunks.length).toBeGreaterThan(1);
      
      // Check that headers are properly identified
      const hasHeaderMetadata = result.chunks.some(chunk => 
        chunk.chunk_metadata.headers.length > 0
      );
      expect(hasHeaderMetadata).toBe(true);

      // Check content types
      const contentTypes = result.chunks.map(c => c.chunk_metadata.contentType);
      expect(contentTypes.includes('HEADER') || contentTypes.includes('BODY')).toBe(true);
    });

    it('should handle HTML content with proper boundary detection', async () => {
      const content = `
        <h1>Main Title</h1>
        <p>This is the introduction paragraph.</p>
        
        <h2>Section 1</h2>
        <p>This is content under section 1.</p>
        <p>Multiple paragraphs in this section.</p>
        
        <h3>Subsection</h3>
        <p>Subsection content with <strong>bold text</strong> and <em>italic text</em>.</p>
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-html',
        'HTML'
      );

      expect(result.chunks.length).toBeGreaterThan(0);

      // Check formatting detection
      const hasBoldFormatting = result.chunks.some(chunk => 
        chunk.chunk_metadata.formatting.isBold
      );
      const hasItalicFormatting = result.chunks.some(chunk => 
        chunk.chunk_metadata.formatting.isItalic
      );

      expect(hasBoldFormatting || hasItalicFormatting).toBe(true);
    });

    it('should apply custom chunking strategy', async () => {
      const content = 'A'.repeat(2000); // 2000 character string

      const customStrategy = {
        maxChunkSize: 500,
        minChunkSize: 100,
        overlapPercentage: 20
      };

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-custom',
        'TXT',
        customStrategy
      );

      // With 2000 chars and 500 max chunk size with 20% overlap, 
      // we should get multiple chunks
      expect(result.chunks.length).toBeGreaterThan(1);

      // Check that most chunks respect the max size (allowing some flexibility for boundaries)
      const oversizedChunks = result.chunks.filter(c => c.content_text.length > 600);
      expect(oversizedChunks.length).toBe(0);
    });

    it('should detect and preserve semantic boundaries', async () => {
      const content = `
        First paragraph with complete sentences. This has proper punctuation.
        
        Second paragraph starts here. It also has multiple sentences for boundary testing.
        
        Third paragraph concludes the content. Final sentence ends here.
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-boundaries',
        'TXT'
      );

      expect(result.boundariesPreserved).toBeGreaterThan(0);
      expect(result.qualityScore).toBeGreaterThan(50); // Should have decent quality
    });

    it('should identify different content types', async () => {
      const content = `
        COPYRIGHT NOTICE
        
        This is body content with meaningful information about the topic.
        It contains educational content that should be valuable for learning.
        
        Click here to subscribe to our newsletter!
        Advertisement content that should be filtered out.
        
        REFERENCES AND BIBLIOGRAPHY
        Author: John Doe
        Date: 2024
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-content-types',
        'TXT'
      );

      const contentTypes = result.chunks.map(c => c.chunk_metadata.contentType);
      
      // Should identify different content types
      const hasBody = contentTypes.includes('BODY');
      const hasMetadataOrNoise = contentTypes.includes('METADATA') || contentTypes.includes('NOISE');
      
      expect(hasBody).toBe(true);
      expect(contentTypes.length).toBeGreaterThan(1);
    });

    it('should handle edge cases gracefully', async () => {
      // Empty content
      const emptyResult = await chunkingService.chunkContent('', 'test-doc-empty', 'TXT');
      expect(emptyResult.chunks.length).toBe(0);

      // Very short content
      const shortResult = await chunkingService.chunkContent('Hi', 'test-doc-short', 'TXT');
      expect(shortResult.chunks.length).toBeGreaterThanOrEqual(0);

      // Single word repeated
      const repeatResult = await chunkingService.chunkContent('word '.repeat(100), 'test-doc-repeat', 'TXT');
      expect(repeatResult.chunks.length).toBeGreaterThan(0);
    });

    it('should calculate token counts accurately', async () => {
      const content = 'This is a test sentence with exactly ten words here.';
      
      const result = await chunkingService.chunkContent(
        content,
        'test-doc-tokens',
        'TXT'
      );

      expect(result.chunks[0].token_count).toBeGreaterThan(0);
      // Rough estimation should be reasonable (content length / 4)
      expect(result.chunks[0].token_count).toBeCloseTo(content.length / 4, -1);
    });

    it('should maintain chunk order correctly', async () => {
      const content = `
        First chunk content here.
        
        Second chunk content here.
        
        Third chunk content here.
      `.trim();

      const result = await chunkingService.chunkContent(
        content,
        'test-doc-order',
        'TXT'
      );

      // Verify chunks are in correct order
      for (let i = 0; i < result.chunks.length; i++) {
        expect(result.chunks[i].chunk_order).toBe(i);
      }
    });
  });
});