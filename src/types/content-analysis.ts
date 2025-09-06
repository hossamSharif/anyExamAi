export interface ContentChunkExtended {
  // Existing fields from schema
  id: string;
  source_type: string;
  document_id?: string;
  curated_content_id?: string;
  content_text: string;
  embedding?: number[];
  chunk_order: number;
  token_count: number;
  created_at: Date;

  // New fields for Story 3.4
  quality_score?: number;
  chunk_metadata: ChunkMetadata;
  deduplication_hash?: string;
  processing_time_ms?: number;
  batch_id?: string;
}

export interface ChunkMetadata {
  headers: string[];
  formatting: {
    isBold: boolean;
    isItalic: boolean;
    isTitle: boolean;
    fontSize?: string;
  };
  position: {
    page?: number;
    section?: string;
    paragraph: number;
  };
  contentType: 'HEADER' | 'BODY' | 'METADATA' | 'NOISE';
  semanticBoundaries: {
    startsSection: boolean;
    endsSection: boolean;
  };
}

export interface ContentQualityMetrics {
  chunk_id: string;
  text_length: number;
  information_density: number;
  content_type: 'HEADER' | 'BODY' | 'METADATA' | 'NOISE';
  quality_score: number;
  filter_reasons: string[];
  coherence_score?: number;
  educational_value?: number;
}

export interface ChunkingStrategy {
  maxChunkSize: number;
  minChunkSize: number;
  overlapPercentage: number;
  respectSentenceBoundaries: boolean;
  respectParagraphBoundaries: boolean;
  respectSectionBoundaries: boolean;
  documentType: 'PDF' | 'TXT' | 'DOCX' | 'HTML' | 'MARKDOWN';
}

export interface SemanticBoundary {
  position: number;
  type: 'SENTENCE' | 'PARAGRAPH' | 'SECTION' | 'CHAPTER';
  confidence: number;
  contextBefore: string;
  contextAfter: string;
}

export interface ChunkingResult {
  chunks: ContentChunkExtended[];
  totalChunks: number;
  avgChunkSize: number;
  processingTimeMs: number;
  qualityScore: number;
  boundariesPreserved: number;
}