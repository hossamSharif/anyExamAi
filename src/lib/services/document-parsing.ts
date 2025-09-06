import * as pdfjsLib from 'pdfjs-dist';
import * as mammoth from 'mammoth';
import { 
  DocumentParsingMetadata, 
  PDFMetadata, 
  DOCXMetadata,
  StructureElement, 
  ParsingConfig, 
  ParsingResult,
  DocumentChunk,
  TextFormatting
} from '../../types/document-parsing';

// PDF.js type definitions
interface PDFTextItem {
  str: string;
  transform: number[];
  height: number;
  fontName: string;
}

interface PDFTextContent {
  items: PDFTextItem[];
}

interface PDFPageProxy {
  getTextContent(): Promise<PDFTextContent>;
}

interface PDFDocumentProxy {
  numPages: number;
  getMetadata(): Promise<{ info: Record<string, unknown> }>;
  getPage(pageNum: number): Promise<PDFPageProxy>;
}

// Configure PDF.js worker
if (typeof window === 'undefined') {
  // Server-side configuration
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
} else {
  // Client-side configuration
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.js';
}

export class DocumentParsingService {
  private config: ParsingConfig;

  constructor(config: Partial<ParsingConfig> = {}) {
    this.config = {
      preserveStructure: true,
      extractMetadata: true,
      ocrQuality: 'balanced',
      validationThreshold: 0.8,
      ...config
    };
  }

  async parsePDF(fileBuffer: ArrayBuffer, filename?: string): Promise<ParsingResult> {
    const startTime = Date.now();
    
    try {
      // Validate file buffer
      if (!fileBuffer || fileBuffer.byteLength === 0) {
        throw new Error('Empty or invalid file buffer provided');
      }

      // Validate file size (10MB limit as per technical constraints)
      if (fileBuffer.byteLength > 10 * 1024 * 1024) {
        throw new Error('File size exceeds 10MB limit');
      }

      const loadingTask = pdfjsLib.getDocument({ data: fileBuffer });
      const pdf = await loadingTask.promise;
      
      // Extract PDF metadata
      const metadata = await this.extractPDFMetadata(pdf);
      
      // Extract text content with structure
      const { extractedText, structureElements } = await this.extractPDFContent(pdf);
      
      const processingTime = Date.now() - startTime;
      
      // Calculate confidence score based on extracted content
      const confidenceScore = this.calculatePDFConfidenceScore(extractedText, structureElements);
      
      const parsingMetadata: DocumentParsingMetadata = {
        parsing_method: 'PDF_JS',
        extraction_time_ms: processingTime,
        content_length: extractedText.length,
        validation_score: confidenceScore,
        pdf_metadata: metadata,
        structure_elements: structureElements
      };

      return {
        success: true,
        extractedText,
        metadata: parsingMetadata,
        structureElements,
        confidenceScore
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      let errorMessage = 'Unknown PDF parsing error';
      
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // Detect password protection
        if (error.message.includes('password') || 
            error.message.includes('encrypted') ||
            error.message.includes('PasswordException')) {
          errorMessage = 'PDF is password protected. Please provide an unprotected version.';
        }
        
        // Detect corruption
        if (error.message.includes('Invalid PDF') ||
            error.message.includes('corrupted') ||
            error.message.includes('format error')) {
          errorMessage = 'PDF file appears to be corrupted or in an unsupported format.';
        }
      }
      
      return {
        success: false,
        error: errorMessage,
        metadata: {
          parsing_method: 'PDF_JS',
          extraction_time_ms: processingTime,
          content_length: 0,
          validation_score: 0,
          error_details: errorMessage
        }
      };
    }
  }

  async parseDOCX(fileBuffer: ArrayBuffer, filename?: string): Promise<ParsingResult> {
    const startTime = Date.now();
    
    try {
      // Validate file buffer
      if (!fileBuffer || fileBuffer.byteLength === 0) {
        throw new Error('Empty or invalid file buffer provided');
      }

      // Validate file size (10MB limit as per technical constraints)
      if (fileBuffer.byteLength > 10 * 1024 * 1024) {
        throw new Error('File size exceeds 10MB limit');
      }
      // Configure mammoth with style preservation options
      const conversionOptions: mammoth.Options = {
        convertImage: mammoth.images.imgElement(async (image) => {
          // Handle embedded images - convert to base64 data URL for now
          // In production, this could upload to storage and return a URL
          const buffer = await image.read();
          const base64 = Buffer.from(buffer).toString('base64');
          const mimeType = image.contentType || 'image/png';
          return { src: `data:${mimeType};base64,${base64}` };
        }),
        styleMap: [
          "p[style-name='Heading 1'] => h1:fresh",
          "p[style-name='Heading 2'] => h2:fresh", 
          "p[style-name='Heading 3'] => h3:fresh",
          "p[style-name='Heading 4'] => h4:fresh",
          "p[style-name='Heading 5'] => h5:fresh",
          "p[style-name='Heading 6'] => h6:fresh",
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Subtitle'] => h2:fresh",
          "p[style-name='List Paragraph'] => p:fresh",
        ],
        includeDefaultStyleMap: true,
        transformDocument: this.transformDOCXDocument.bind(this)
      };

      // Convert DOCX to HTML with metadata
      const result = await mammoth.convertToHtml({arrayBuffer: fileBuffer}, conversionOptions);
      const htmlContent = result.value;
      const messages = result.messages;
      
      // Extract plain text from HTML for text-based operations
      const extractedText = this.htmlToPlainText(htmlContent);
      
      // Extract metadata from the DOCX document
      const docxMetadata = await this.extractDOCXMetadata(fileBuffer);
      
      // Parse structure from HTML content
      const structureElements = this.parseHTMLStructure(htmlContent);
      
      const processingTime = Date.now() - startTime;
      
      // Calculate confidence score
      const confidenceScore = this.calculateDOCXConfidenceScore(
        extractedText, 
        structureElements, 
        messages
      );
      
      const parsingMetadata: DocumentParsingMetadata = {
        parsing_method: 'MAMMOTH_JS',
        extraction_time_ms: processingTime,
        content_length: extractedText.length,
        validation_score: confidenceScore,
        docx_metadata: docxMetadata,
        structure_elements: structureElements,
        error_details: messages.length > 0 ? messages.map(m => m.message).join('; ') : undefined
      };

      return {
        success: true,
        extractedText,
        metadata: parsingMetadata,
        structureElements,
        confidenceScore
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      let errorMessage = 'Unknown DOCX parsing error';
      
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // Detect password protection
        if (error.message.includes('password') || 
            error.message.includes('encrypted') ||
            error.message.includes('protected')) {
          errorMessage = 'DOCX file is password protected. Please provide an unprotected version.';
        }
        
        // Detect corruption or unsupported format
        if (error.message.includes('not a valid') ||
            error.message.includes('corrupted') ||
            error.message.includes('zip') ||
            error.message.includes('format')) {
          errorMessage = 'DOCX file appears to be corrupted or in an unsupported format.';
        }
      }
      
      return {
        success: false,
        error: errorMessage,
        metadata: {
          parsing_method: 'MAMMOTH_JS',
          extraction_time_ms: processingTime,
          content_length: 0,
          validation_score: 0,
          error_details: errorMessage
        }
      };
    }
  }

  private async extractPDFMetadata(pdf: PDFDocumentProxy): Promise<PDFMetadata> {
    try {
      const metadata = await pdf.getMetadata();
      const info = metadata.info;
      
      return {
        title: info.Title || undefined,
        author: info.Author || undefined,
        subject: info.Subject || undefined,
        creator: info.Creator || undefined,
        producer: info.Producer || undefined,
        creationDate: info.CreationDate ? new Date(info.CreationDate) : undefined,
        modificationDate: info.ModDate ? new Date(info.ModDate) : undefined,
        pages: pdf.numPages
      };
    } catch (error) {
      console.warn('Failed to extract PDF metadata:', error);
      return {
        pages: pdf.numPages
      };
    }
  }

  private async extractPDFContent(pdf: PDFDocumentProxy): Promise<{ extractedText: string; structureElements: StructureElement[] }> {
    const structureElements: StructureElement[] = [];
    let extractedText = '';
    let elementOrder = 0;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      // Extract text items with positioning and styling information
      const pageText = await this.processPageText(textContent, elementOrder, structureElements);
      extractedText += pageText + '\n\n';
      elementOrder += structureElements.length;
    }

    return { extractedText: extractedText.trim(), structureElements };
  }

  private async processPageText(
    textContent: PDFTextContent, 
    startingOrder: number, 
    structureElements: StructureElement[]
  ): Promise<string> {
    const items = textContent.items;
    let pageText = '';
    let currentOrder = startingOrder;
    
    // Handle null or undefined items
    if (!items || !Array.isArray(items)) {
      return pageText;
    }
    
    // Performance optimization: process items in chunks to avoid blocking
    const CHUNK_SIZE = 100;
    const itemChunks = [];
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      itemChunks.push(items.slice(i, i + CHUNK_SIZE));
    }
    
    // Group text items by lines and detect structure
    const lines = this.groupTextItemsByLines(items);
    
    for (const line of lines) {
      const lineText = line.map(item => item.str).join(' ').trim();
      if (!lineText) continue;

      // Detect if this is a heading based on font size and formatting
      const isHeading = this.detectHeading(line);
      const formatting = this.extractFormatting(line);
      
      if (isHeading) {
        structureElements.push({
          type: 'heading',
          level: this.determineHeadingLevel(line),
          content: lineText,
          order: currentOrder++,
          formatting
        });
      } else {
        // Check if it's a table or list item
        const structureType = this.detectStructureType(lineText);
        
        structureElements.push({
          type: structureType,
          content: lineText,
          order: currentOrder++,
          formatting
        });
      }
      
      pageText += lineText + '\n';
    }
    
    return pageText;
  }

  private groupTextItemsByLines(items: PDFTextItem[]): PDFTextItem[][] {
    const lines: PDFTextItem[][] = [];
    let currentLine: PDFTextItem[] = [];
    let lastY: number | null = null;
    
    if (!items || !Array.isArray(items)) {
      return lines;
    }
    
    for (const item of items) {
      const y = item.transform[5];
      
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        // New line detected
        if (currentLine.length > 0) {
          lines.push([...currentLine]);
          currentLine = [];
        }
      }
      
      currentLine.push(item);
      lastY = y;
    }
    
    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
    
    return lines;
  }

  private detectHeading(line: PDFTextItem[]): boolean {
    if (line.length === 0) return false;
    
    // Check font size - headings typically have larger font size
    const avgFontSize = line.reduce((sum, item) => sum + (item.height || 12), 0) / line.length;
    return avgFontSize > 14;
  }

  private determineHeadingLevel(line: PDFTextItem[]): number {
    const avgFontSize = line.reduce((sum, item) => sum + (item.height || 12), 0) / line.length;
    
    if (avgFontSize > 20) return 1;
    if (avgFontSize > 16) return 2;
    if (avgFontSize > 14) return 3;
    return 4;
  }

  private extractFormatting(line: PDFTextItem[]): TextFormatting {
    if (line.length === 0) return {};
    
    const firstItem = line[0];
    return {
      fontSize: firstItem.height || undefined,
      fontFamily: firstItem.fontName || undefined,
      bold: firstItem.fontName?.includes('Bold') || false,
      italic: firstItem.fontName?.includes('Italic') || false
    };
  }

  private detectStructureType(text: string): 'heading' | 'paragraph' | 'table' | 'list' | 'formatted_text' {
    // Simple heuristics for structure detection
    if (text.match(/^\s*[-*•]\s+/)) return 'list';
    if (text.match(/\t|\s{4,}/)) return 'table'; // Simple tab/space detection for tables
    return 'paragraph';
  }

  private calculatePDFConfidenceScore(text: string, structures: StructureElement[]): number {
    let score = 0.5; // Base score
    
    // Text length factor
    if (text.length > 100) score += 0.2;
    if (text.length > 1000) score += 0.1;
    
    // Structure preservation factor
    if (structures.length > 0) score += 0.1;
    if (structures.some(s => s.type === 'heading')) score += 0.1;
    
    // Text quality factor - check for meaningful content
    const wordCount = text.split(/\s+/).length;
    const avgWordLength = text.replace(/\s+/g, '').length / wordCount;
    
    if (avgWordLength > 3 && avgWordLength < 10) score += 0.1;
    
    return Math.min(1.0, score);
  }

  createContentChunks(
    text: string, 
    structureElements: StructureElement[], 
    maxTokens: number = 1000
  ): DocumentChunk[] {
    const chunks: DocumentChunk[] = [];
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    
    let currentChunk = '';
    let chunkOrder = 0;
    let currentTokens = 0;
    
    for (const sentence of sentences) {
      const sentenceTokens = this.estimateTokenCount(sentence);
      
      if (currentTokens + sentenceTokens > maxTokens && currentChunk.length > 0) {
        // Create chunk
        chunks.push({
          content: currentChunk.trim(),
          order: chunkOrder++,
          tokenCount: currentTokens,
          structureType: this.getChunkStructureType(currentChunk, structureElements)
        });
        
        currentChunk = sentence.trim();
        currentTokens = sentenceTokens;
      } else {
        currentChunk += (currentChunk.length > 0 ? ' ' : '') + sentence.trim();
        currentTokens += sentenceTokens;
      }
    }
    
    // Add final chunk
    if (currentChunk.length > 0) {
      chunks.push({
        content: currentChunk.trim(),
        order: chunkOrder,
        tokenCount: currentTokens,
        structureType: this.getChunkStructureType(currentChunk, structureElements)
      });
    }
    
    return chunks;
  }

  private estimateTokenCount(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  private getChunkStructureType(chunk: string, structures: StructureElement[]): string {
    // Find matching structure element for this chunk
    for (const structure of structures) {
      if (chunk.includes(structure.content.substring(0, 50))) {
        return structure.type;
      }
    }
    return 'paragraph';
  }

  private transformDOCXDocument(element: Record<string, unknown>): Record<string, unknown> {
    // Custom transformation for DOCX elements to preserve more structure
    if (element.children && Array.isArray(element.children)) {
      return {
        ...element,
        children: element.children.map((child: Record<string, unknown>) => this.transformDOCXDocument(child))
      };
    }
    return element;
  }

  private htmlToPlainText(html: string): string {
    // Simple HTML to text conversion preserving structure
    return html
      .replace(/<h[1-6][^>]*>/gi, '\n\n')
      .replace(/<\/h[1-6]>/gi, '\n')
      .replace(/<p[^>]*>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<br[^>]*>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/li>/gi, '')
      .replace(/<table[^>]*>/gi, '\n\nTable:\n')
      .replace(/<\/table>/gi, '\n')
      .replace(/<tr[^>]*>/gi, '\n')
      .replace(/<\/tr>/gi, '')
      .replace(/<td[^>]*>/gi, ' | ')
      .replace(/<\/td>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n\s*\n/g, '\n\n')
      .trim();
  }

  private async extractDOCXMetadata(fileBuffer: ArrayBuffer): Promise<DOCXMetadata> {
    try {
      // Extract basic metadata using mammoth
      const result = await mammoth.extractRawText({arrayBuffer: fileBuffer});
      const text = result.value;
      
      // For now, calculate basic metrics from the extracted text
      const words = text.split(/\s+/).filter(w => w.length > 0);
      const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
      
      return {
        wordCount: words.length,
        paragraphCount: paragraphs.length,
        characterCount: text.length,
        // Note: Advanced metadata extraction would require direct DOCX parsing
        // For now, we provide computed metrics
        creationDate: undefined,
        modificationDate: undefined,
        title: undefined,
        author: undefined,
        subject: undefined,
        creator: undefined,
        keywords: undefined,
        description: undefined,
        lastModifiedBy: undefined,
        revision: undefined,
        pageCount: Math.ceil(words.length / 250) // Rough estimation
      };
    } catch (error) {
      console.warn('Failed to extract DOCX metadata:', error);
      return {
        wordCount: 0,
        paragraphCount: 0,
        characterCount: 0
      };
    }
  }

  private parseHTMLStructure(html: string): StructureElement[] {
    const structureElements: StructureElement[] = [];
    
    // Create an array to store all elements with their positions
    const elementsWithPositions: Array<{
      element: StructureElement;
      position: number;
    }> = [];

    // Find all structural elements with their positions in the HTML
    const elementRegex = /<(h[1-6]|p|table|li)([^>]*)>(.*?)<\/\1>/gsi;
    let match;

    while ((match = elementRegex.exec(html)) !== null) {
      const tagName = match[1].toLowerCase();
      const content = this.stripHTMLTags(match[3]);
      const position = match.index;

      if (content.length === 0 && tagName !== 'table') continue;

      let element: StructureElement;

      if (tagName.startsWith('h')) {
        const level = parseInt(tagName[1]);
        element = {
          type: 'heading',
          level,
          content,
          order: 0, // Will be set later based on position
          formatting: this.extractHTMLFormatting(match[0])
        };
      } else if (tagName === 'p') {
        element = {
          type: 'paragraph',
          content,
          order: 0, // Will be set later based on position
          formatting: this.extractHTMLFormatting(match[0])
        };
      } else if (tagName === 'table') {
        element = {
          type: 'table',
          content: 'Table content',
          order: 0, // Will be set later based on position
          formatting: this.extractHTMLFormatting(match[0])
        };
      } else if (tagName === 'li') {
        element = {
          type: 'list',
          content,
          order: 0, // Will be set later based on position
          formatting: this.extractHTMLFormatting(match[0])
        };
      } else {
        continue;
      }

      elementsWithPositions.push({
        element,
        position
      });
    }

    // Sort by position and assign order
    elementsWithPositions.sort((a, b) => a.position - b.position);
    elementsWithPositions.forEach((item, index) => {
      item.element.order = index;
      structureElements.push(item.element);
    });

    return structureElements;
  }

  private stripHTMLTags(html: string): string {
    return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
  }

  private extractHTMLFormatting(html: string): TextFormatting {
    const formatting: TextFormatting = {};

    if (html.includes('<strong>') || html.includes('<b>')) {
      formatting.bold = true;
    }
    if (html.includes('<em>') || html.includes('<i>')) {
      formatting.italic = true;
    }
    if (html.includes('<u>')) {
      formatting.underline = true;
    }

    // Extract style attributes
    const styleMatch = html.match(/style="([^"]*)"/);
    if (styleMatch) {
      const styles = styleMatch[1];
      
      // Font size
      const fontSizeMatch = styles.match(/font-size:\s*(\d+)px/);
      if (fontSizeMatch) {
        formatting.fontSize = parseInt(fontSizeMatch[1]);
      }
      
      // Font family
      const fontFamilyMatch = styles.match(/font-family:\s*([^;]+)/);
      if (fontFamilyMatch) {
        formatting.fontFamily = fontFamilyMatch[1].replace(/['"]/g, '').trim();
      }
      
      // Text alignment
      const alignmentMatch = styles.match(/text-align:\s*(left|center|right|justify)/);
      if (alignmentMatch) {
        formatting.alignment = alignmentMatch[1] as 'left' | 'center' | 'right' | 'justify';
      }
      
      // Color
      const colorMatch = styles.match(/color:\s*([^;]+)/);
      if (colorMatch) {
        formatting.color = colorMatch[1].trim();
      }
    }

    return formatting;
  }

  private calculateDOCXConfidenceScore(
    text: string, 
    structures: StructureElement[], 
    messages: Array<{ message: string }>
  ): number {
    let score = 0.7; // Higher base score for DOCX due to better structure preservation

    // Text length factor
    if (text.length > 100) score += 0.1;
    if (text.length > 1000) score += 0.05;

    // Structure preservation factor
    if (structures.length > 0) score += 0.1;
    if (structures.some(s => s.type === 'heading')) score += 0.05;
    if (structures.some(s => s.type === 'table')) score += 0.05;

    // Penalty for conversion warnings/errors
    if (messages.length > 0) {
      score -= Math.min(0.2, messages.length * 0.05);
    }

    // Text quality factor
    const wordCount = text.split(/\s+/).length;
    const avgWordLength = text.replace(/\s+/g, '').length / wordCount;

    if (avgWordLength > 3 && avgWordLength < 10) score += 0.05;

    return Math.max(0.1, Math.min(1.0, score));
  }
}