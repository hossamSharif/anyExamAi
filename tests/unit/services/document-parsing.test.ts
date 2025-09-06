import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DocumentParsingService } from '../../../src/lib/services/document-parsing';
import { ParsingConfig } from '../../../src/types/document-parsing';
import * as pdfjsLib from 'pdfjs-dist';
import * as mammoth from 'mammoth';

// Mock PDF.js before importing the service
vi.mock('pdfjs-dist', () => {
  const mockPage = {
    getTextContent: vi.fn().mockResolvedValue({
      items: [
        {
          str: 'Chapter 1: Introduction',
          transform: [1, 0, 0, 1, 50, 700],
          height: 18,
          fontName: 'Times-Bold'
        },
        {
          str: 'This is the first paragraph of the document.',
          transform: [1, 0, 0, 1, 50, 680],
          height: 12,
          fontName: 'Times-Roman'
        },
        {
          str: 'This is the second paragraph with more content.',
          transform: [1, 0, 0, 1, 50, 660],
          height: 12,
          fontName: 'Times-Roman'
        }
      ]
    })
  };

  const mockPDFDocument = {
    numPages: 2,
    getMetadata: vi.fn().mockResolvedValue({
      info: {
        Title: 'Test Document',
        Author: 'Test Author',
        Subject: 'Test Subject',
        Creator: 'Test Creator',
        Producer: 'Test Producer',
        CreationDate: new Date('2023-01-01'),
        ModDate: new Date('2023-01-02')
      }
    }),
    getPage: vi.fn().mockResolvedValue(mockPage)
  };

  const mockLoadingTask = {
    promise: Promise.resolve(mockPDFDocument)
  };

  return {
    getDocument: vi.fn().mockReturnValue(mockLoadingTask),
    GlobalWorkerOptions: {
      workerSrc: ''
    },
    version: '3.0.279'
  };
});

// Mock Mammoth.js
vi.mock('mammoth', () => ({
  convertToHtml: vi.fn().mockResolvedValue({
    value: '<h1>Chapter 1: Introduction</h1><p>This is the first paragraph of the document.</p><p>This is a <strong>bold</strong> and <em>italic</em> text example.</p><table><tr><td>Cell 1</td><td>Cell 2</td></tr></table>',
    messages: []
  }),
  extractRawText: vi.fn().mockResolvedValue({
    value: 'Chapter 1: Introduction\nThis is the first paragraph of the document.\nThis is a bold and italic text example.\nCell 1 Cell 2'
  }),
  images: {
    imgElement: vi.fn().mockImplementation((handler) => handler)
  }
}));

describe('DocumentParsingService', () => {
  let service: DocumentParsingService;
  let mockArrayBuffer: ArrayBuffer;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new DocumentParsingService();
    mockArrayBuffer = new ArrayBuffer(8);
  });

  describe('constructor', () => {
    it('should initialize with default config', () => {
      const defaultService = new DocumentParsingService();
      expect(defaultService).toBeInstanceOf(DocumentParsingService);
    });

    it('should initialize with custom config', () => {
      const config: Partial<ParsingConfig> = {
        preserveStructure: false,
        extractMetadata: false,
        ocrQuality: 'fast',
        validationThreshold: 0.5
      };
      
      const customService = new DocumentParsingService(config);
      expect(customService).toBeInstanceOf(DocumentParsingService);
    });
  });

  describe('parsePDF', () => {
    it('should successfully parse a PDF document', async () => {
      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.extractedText).toContain('Chapter 1: Introduction');
      expect(result.extractedText).toContain('This is the first paragraph');
      expect(result.metadata).toBeDefined();
      expect(result.metadata?.parsing_method).toBe('PDF_JS');
      expect(result.confidenceScore).toBeGreaterThan(0);
    });

    it('should extract PDF metadata correctly', async () => {
      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.metadata?.pdf_metadata).toEqual({
        title: 'Test Document',
        author: 'Test Author',
        subject: 'Test Subject',
        creator: 'Test Creator',
        producer: 'Test Producer',
        creationDate: new Date('2023-01-01'),
        modificationDate: new Date('2023-01-02'),
        pages: 2
      });
    });

    it('should preserve document structure', async () => {
      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.structureElements).toBeDefined();
      expect(result.structureElements?.length).toBeGreaterThan(0);
      
      const headingElement = result.structureElements?.find(el => el.type === 'heading');
      expect(headingElement).toBeDefined();
      expect(headingElement?.content).toContain('Chapter 1: Introduction');
      expect(headingElement?.level).toBe(2);
    });

    it('should handle PDF parsing errors gracefully', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.reject(new Error('PDF parsing failed'))
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'corrupt.pdf');

      expect(result.success).toBe(false);
      expect(result.error).toBe('PDF parsing failed');
      expect(result.metadata?.error_details).toBe('PDF parsing failed');
    });

    it('should calculate confidence score correctly', async () => {
      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.confidenceScore).toBeGreaterThan(0.5);
      expect(result.confidenceScore).toBeLessThanOrEqual(1.0);
    });

    it('should handle empty PDF pages', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockEmptyPage = {
        getTextContent: vi.fn().mockResolvedValue({ items: [] })
      };
      const mockEmptyPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockResolvedValue(mockEmptyPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockEmptyPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'empty.pdf');

      expect(result.success).toBe(true);
      expect(result.extractedText).toBe('');
      expect(result.confidenceScore).toBeLessThanOrEqual(0.5);
    });
  });

  describe('createContentChunks', () => {
    it('should create content chunks from text', () => {
      const text = 'This is the first sentence. This is the second sentence. This is the third sentence.';
      const structureElements = [
        {
          type: 'paragraph' as const,
          content: 'This is the first sentence',
          order: 0
        }
      ];

      const chunks = service.createContentChunks(text, structureElements, 50);

      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toHaveProperty('content');
      expect(chunks[0]).toHaveProperty('order');
      expect(chunks[0]).toHaveProperty('tokenCount');
      expect(chunks[0]).toHaveProperty('structureType');
    });

    it('should respect maximum token limits', () => {
      const longText = 'This is a very long sentence that should be split into multiple chunks because it exceeds the token limit. '.repeat(20);
      const structureElements: never[] = [];

      const chunks = service.createContentChunks(longText, structureElements, 100);

      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach(chunk => {
        expect(chunk.tokenCount).toBeLessThanOrEqual(100);
      });
    });

    it('should maintain proper chunk order', () => {
      const text = 'First sentence. Second sentence. Third sentence. Fourth sentence.';
      const structureElements: never[] = [];

      const chunks = service.createContentChunks(text, structureElements, 30);

      for (let i = 1; i < chunks.length; i++) {
        expect(chunks[i].order).toBeGreaterThan(chunks[i - 1].order);
      }
    });
  });

  describe('structure detection', () => {
    it('should detect headings based on font size', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPage = {
        getTextContent: vi.fn().mockResolvedValue({
          items: [
            {
              str: 'Large Heading',
              transform: [1, 0, 0, 1, 50, 700],
              height: 24,
              fontName: 'Times-Bold'
            },
            {
              str: 'Normal paragraph text',
              transform: [1, 0, 0, 1, 50, 680],
              height: 12,
              fontName: 'Times-Roman'
            }
          ]
        })
      };
      const mockPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockResolvedValue(mockPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      const headings = result.structureElements?.filter(el => el.type === 'heading');
      expect(headings).toBeDefined();
      expect(headings?.length).toBeGreaterThan(0);
      expect(headings?.[0].level).toBe(1); // Large font should be level 1
    });

    it('should detect lists', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPage = {
        getTextContent: vi.fn().mockResolvedValue({
          items: [
            {
              str: '• First item',
              transform: [1, 0, 0, 1, 50, 700],
              height: 12,
              fontName: 'Times-Roman'
            },
            {
              str: '• Second item',
              transform: [1, 0, 0, 1, 50, 680],
              height: 12,
              fontName: 'Times-Roman'
            }
          ]
        })
      };
      const mockPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockResolvedValue(mockPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      const listItems = result.structureElements?.filter(el => el.type === 'list');
      expect(listItems).toBeDefined();
      expect(listItems?.length).toBe(2);
    });

    it('should extract formatting information', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPage = {
        getTextContent: vi.fn().mockResolvedValue({
          items: [
            {
              str: 'Bold text',
              transform: [1, 0, 0, 1, 50, 700],
              height: 12,
              fontName: 'Times-Bold'
            },
            {
              str: 'Italic text',
              transform: [1, 0, 0, 1, 50, 680],
              height: 12,
              fontName: 'Times-Italic'
            }
          ]
        })
      };
      const mockPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockResolvedValue(mockPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      const boldElement = result.structureElements?.find(el => 
        el.content.includes('Bold text')
      );
      expect(boldElement?.formatting?.bold).toBe(true);

      const italicElement = result.structureElements?.find(el => 
        el.content.includes('Italic text')
      );
      expect(italicElement?.formatting?.italic).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle metadata extraction errors gracefully', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPage = {
        getTextContent: vi.fn().mockResolvedValue({
          items: [
            {
              str: 'Test content',
              transform: [1, 0, 0, 1, 50, 700],
              height: 12,
              fontName: 'Times-Roman'
            }
          ]
        })
      };
      const mockPDFDocument = {
        numPages: 2,
        getMetadata: vi.fn().mockRejectedValue(new Error('Metadata error')),
        getPage: vi.fn().mockResolvedValue(mockPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.metadata?.pdf_metadata?.pages).toBe(2);
      expect(result.metadata?.pdf_metadata?.title).toBeUndefined();
    });

    it('should handle page content extraction errors', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockRejectedValue(new Error('Page error'))
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Page error');
    });

    it('should handle invalid text content', async () => {
      const mockedGetDocument = vi.mocked(pdfjsLib.getDocument);
      const mockPage = {
        getTextContent: vi.fn().mockResolvedValue({ items: null })
      };
      const mockPDFDocument = {
        numPages: 1,
        getMetadata: vi.fn().mockResolvedValue({ info: {} }),
        getPage: vi.fn().mockResolvedValue(mockPage)
      };
      
      mockedGetDocument.mockReturnValueOnce({
        promise: Promise.resolve(mockPDFDocument)
      } as unknown);

      const result = await service.parsePDF(mockArrayBuffer, 'test.pdf');

      expect(result.success).toBe(true);
      expect(result.extractedText).toBe('');
    });
  });

  describe('parseDOCX', () => {
    it('should successfully parse a DOCX document', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      expect(result.extractedText).toContain('Chapter 1: Introduction');
      expect(result.extractedText).toContain('This is the first paragraph');
      expect(result.metadata).toBeDefined();
      expect(result.metadata?.parsing_method).toBe('MAMMOTH_JS');
      expect(result.confidenceScore).toBeGreaterThan(0.5);
    });

    it('should extract DOCX metadata correctly', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      expect(result.metadata?.docx_metadata).toBeDefined();
      expect(result.metadata?.docx_metadata?.wordCount).toBeGreaterThan(0);
      expect(result.metadata?.docx_metadata?.paragraphCount).toBeGreaterThan(0);
      expect(result.metadata?.docx_metadata?.characterCount).toBeGreaterThan(0);
    });

    it('should preserve document structure from HTML', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      expect(result.structureElements).toBeDefined();
      expect(result.structureElements?.length).toBeGreaterThan(0);
      
      const headingElement = result.structureElements?.find(el => el.type === 'heading');
      expect(headingElement).toBeDefined();
      expect(headingElement?.content).toContain('Chapter 1: Introduction');
      expect(headingElement?.level).toBe(1);
    });

    it('should detect and preserve formatting', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      const paragraphElement = result.structureElements?.find(el => 
        el.content.includes('bold and italic')
      );
      expect(paragraphElement).toBeDefined();
    });

    it('should handle tables in DOCX documents', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      const tableElements = result.structureElements?.filter(el => el.type === 'table');
      expect(tableElements).toBeDefined();
      expect(tableElements?.length).toBeGreaterThan(0);
    });

    it('should handle embedded images', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: '<h1>Document with Image</h1><p>Text before image</p><img src="data:image/png;base64,iVBORw0KGgo..." alt="test image"><p>Text after image</p>',
        messages: []
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'test-with-image.docx');

      expect(result.success).toBe(true);
      expect(result.extractedText).toContain('Document with Image');
      expect(result.extractedText).toContain('Text before image');
      expect(result.extractedText).toContain('Text after image');
    });

    it('should handle DOCX parsing errors gracefully', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockRejectedValueOnce(new Error('DOCX parsing failed'));

      const result = await service.parseDOCX(mockArrayBuffer, 'corrupt.docx');

      expect(result.success).toBe(false);
      expect(result.error).toBe('DOCX parsing failed');
      expect(result.metadata?.error_details).toBe('DOCX parsing failed');
    });

    it('should calculate DOCX confidence score correctly', async () => {
      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      expect(result.confidenceScore).toBeGreaterThan(0.6); // Higher base score for DOCX
      expect(result.confidenceScore).toBeLessThanOrEqual(1.0);
    });

    it('should handle conversion warnings', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: '<p>Simple document</p>',
        messages: [
          { type: 'warning', message: 'Unrecognized style' },
          { type: 'info', message: 'Image converted' }
        ]
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true);
      expect(result.metadata?.error_details).toContain('Unrecognized style');
      expect(result.confidenceScore).toBeLessThan(0.8); // Penalty for warnings
    });

    it('should handle complex formatting styles', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: '<h1 style="color: blue; font-family: Arial; font-size: 20px; text-align: center;">Styled Heading</h1><p style="font-size: 12px;"><strong><em><u>Complex formatted text</u></em></strong></p>',
        messages: []
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'styled.docx');

      expect(result.success).toBe(true);
      const headingElement = result.structureElements?.find(el => 
        el.content.includes('Styled Heading')
      );
      expect(headingElement?.formatting?.color).toBe('blue');
      expect(headingElement?.formatting?.fontFamily).toBe('Arial');
      expect(headingElement?.formatting?.fontSize).toBe(20);
      expect(headingElement?.formatting?.alignment).toBe('center');
    });

    it('should handle empty DOCX documents', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      const mockExtractRawText = vi.mocked(mammoth.extractRawText);
      
      mockConvertToHtml.mockResolvedValueOnce({
        value: '',
        messages: []
      });
      mockExtractRawText.mockResolvedValueOnce({
        value: ''
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'empty.docx');

      expect(result.success).toBe(true);
      expect(result.extractedText).toBe('');
      expect(result.metadata?.docx_metadata?.wordCount).toBe(0);
      expect(result.confidenceScore).toBeLessThan(0.8);
    });

    it('should handle lists in DOCX documents', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: '<h1>Shopping List</h1><ul><li>Item 1</li><li>Item 2</li><li>Item 3</li></ul><ol><li>Step 1</li><li>Step 2</li></ol>',
        messages: []
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'lists.docx');

      expect(result.success).toBe(true);
      const listElements = result.structureElements?.filter(el => el.type === 'list');
      expect(listElements).toBeDefined();
      expect(listElements?.length).toBeGreaterThan(0);
      expect(result.extractedText).toContain('• Item 1');
      expect(result.extractedText).toContain('• Step 1');
    });

    it('should handle metadata extraction errors gracefully', async () => {
      const mockExtractRawText = vi.mocked(mammoth.extractRawText);
      mockExtractRawText.mockRejectedValueOnce(new Error('Metadata extraction failed'));

      const result = await service.parseDOCX(mockArrayBuffer, 'test.docx');

      expect(result.success).toBe(true); // Main parsing should still work
      expect(result.metadata?.docx_metadata?.wordCount).toBe(0);
      expect(result.metadata?.docx_metadata?.characterCount).toBe(0);
    });

    it('should preserve paragraph structure', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: '<p>First paragraph with some content.</p><p>Second paragraph with different content.</p><p>Third paragraph for testing.</p>',
        messages: []
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'paragraphs.docx');

      expect(result.success).toBe(true);
      const paragraphElements = result.structureElements?.filter(el => el.type === 'paragraph');
      expect(paragraphElements).toBeDefined();
      expect(paragraphElements?.length).toBe(3);
      expect(paragraphElements?.[0].content).toContain('First paragraph');
      expect(paragraphElements?.[1].content).toContain('Second paragraph');
      expect(paragraphElements?.[2].content).toContain('Third paragraph');
    });

    it('should handle complex document structure', async () => {
      const mockConvertToHtml = vi.mocked(mammoth.convertToHtml);
      mockConvertToHtml.mockResolvedValueOnce({
        value: `
          <h1>Main Title</h1>
          <h2>Section 1</h2>
          <p>Introduction paragraph.</p>
          <h3>Subsection 1.1</h3>
          <p>Detailed content here.</p>
          <table><tr><td>Data 1</td><td>Data 2</td></tr></table>
          <h2>Section 2</h2>
          <ul><li>Point 1</li><li>Point 2</li></ul>
          <p>Conclusion paragraph.</p>
        `,
        messages: []
      });

      const result = await service.parseDOCX(mockArrayBuffer, 'complex.docx');

      expect(result.success).toBe(true);
      expect(result.structureElements?.length).toBeGreaterThan(7);
      
      const headings = result.structureElements?.filter(el => el.type === 'heading');
      expect(headings?.length).toBe(4); // h1, h2, h3, h2
      expect(headings?.[0].level).toBe(1);
      expect(headings?.[1].level).toBe(2);
      expect(headings?.[2].level).toBe(3);

      const tables = result.structureElements?.filter(el => el.type === 'table');
      expect(tables?.length).toBe(1);

      const lists = result.structureElements?.filter(el => el.type === 'list');
      expect(lists?.length).toBeGreaterThan(0);
    });
  });
});