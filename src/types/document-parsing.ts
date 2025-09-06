export interface DocumentParsingMetadata {
  parsing_method: 'PDF_JS' | 'MAMMOTH_JS' | 'OCR';
  extraction_time_ms: number;
  content_length: number;
  validation_score: number;
  error_details?: string;
  ocr_confidence?: number;
  pdf_metadata?: PDFMetadata;
  docx_metadata?: DOCXMetadata;
  structure_elements?: StructureElement[];
}

export interface PDFMetadata {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
  pages: number;
}

export interface DOCXMetadata {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  keywords?: string;
  description?: string;
  lastModifiedBy?: string;
  creationDate?: Date;
  modificationDate?: Date;
  revision?: string;
  wordCount?: number;
  pageCount?: number;
  paragraphCount?: number;
  characterCount?: number;
}

export interface StructureElement {
  type: 'heading' | 'paragraph' | 'table' | 'list' | 'formatted_text';
  level?: number;
  content: string;
  order: number;
  formatting?: TextFormatting;
}

export interface TextFormatting {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  backgroundColor?: string;
  alignment?: 'left' | 'center' | 'right' | 'justify';
  style?: string; // For DOCX style names like "Heading 1", "Normal", etc.
}

export interface ParsingConfig {
  preserveStructure: boolean;
  extractMetadata: boolean;
  ocrQuality: 'fast' | 'balanced' | 'accurate';
  validationThreshold: number;
}

export interface ParsedDocument {
  documentId: string;
  extractedText: string;
  metadata: DocumentParsingMetadata;
  structureElements: StructureElement[];
  contentChunks: DocumentChunk[];
}

export interface DocumentChunk {
  content: string;
  order: number;
  tokenCount: number;
  structureType?: string;
}

export interface ParsingResult {
  success: boolean;
  extractedText?: string;
  metadata?: DocumentParsingMetadata;
  structureElements?: StructureElement[];
  error?: string;
  confidenceScore?: number;
}

export interface ContentValidationResult {
  isValid: boolean;
  score: number;
  issues: ValidationIssue[];
  metrics: ContentMetrics;
}

export interface ValidationIssue {
  type: 'LOW_CONFIDENCE' | 'MISSING_CONTENT' | 'STRUCTURE_LOSS' | 'ENCODING_ERROR';
  message: string;
  severity: 'warning' | 'error';
  location?: string;
}

export interface ContentMetrics {
  wordCount: number;
  sentenceCount: number;
  readabilityScore?: number;
  languageDetected?: string;
  structureComplexity: number;
}

export interface DOCXElement {
  type: 'paragraph' | 'table' | 'image' | 'header' | 'footer' | 'footnote' | 'endnote';
  content: string;
  formatting?: TextFormatting;
  properties?: Record<string, unknown>;
  children?: DOCXElement[];
}

export interface DOCXConversionOptions {
  convertImage?: (element: DOCXImageElement) => Promise<string>;
  styleMap?: string[];
  includeDefaultStyleMap?: boolean;
  transformDocument?: (document: DOCXElement) => DOCXElement;
}

export interface DOCXImageElement {
  altText?: string;
  contentType?: string;
  buffer?: ArrayBuffer;
}