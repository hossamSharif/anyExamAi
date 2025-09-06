import { EducationalContent } from './educational-content-ingestion.js'

// Chunk configuration interface
export interface ChunkConfig {
  maxChunkSize: number      // Maximum characters per chunk
  minChunkSize: number      // Minimum characters per chunk
  overlapSize: number       // Characters of overlap between chunks
  preserveStructure: boolean // Whether to respect paragraph/section boundaries
}

// Content chunk with metadata
export interface ContentChunk {
  text: string
  chunkIndex: number
  tokenCount: number
  startOffset: number
  endOffset: number
  preservedBoundaries: string[] // Types of boundaries preserved (paragraph, sentence, etc.)
  semanticMarkers: string[]     // Keywords/concepts in this chunk
}

// Semantic chunking result
export interface ChunkingResult {
  chunks: ContentChunk[]
  totalChunks: number
  averageChunkSize: number
  originalLength: number
  processingMetadata: {
    chunkingStrategy: string
    preservedElements: string[]
    qualityScore: number // 0-1, how well semantic meaning was preserved
  }
}

export class SemanticContentChunker {
  private config: ChunkConfig

  constructor(config: Partial<ChunkConfig> = {}) {
    this.config = {
      maxChunkSize: 3000,      // Optimal for embeddings
      minChunkSize: 200,       // Ensure meaningful content
      overlapSize: 150,        // Context preservation
      preserveStructure: true,
      ...config
    }
  }

  /**
   * Design chunking strategy to preserve semantic meaning
   * Main entry point for content chunking
   */
  async chunkContent(content: EducationalContent): Promise<ChunkingResult> {
    const text = content.content
    
    // Analyze content structure
    const structure = this.analyzeContentStructure(text)
    
    // Choose optimal chunking strategy based on content type
    const strategy = this.selectChunkingStrategy(structure, content.subject)
    
    let chunks: ContentChunk[]
    
    switch (strategy.type) {
      case 'semantic_boundary':
        chunks = this.semanticBoundaryChunking(text, structure)
        break
      case 'hierarchical':
        chunks = this.hierarchicalChunking(text, structure)
        break
      case 'sliding_window':
        chunks = this.slidingWindowChunking(text)
        break
      default:
        chunks = this.semanticBoundaryChunking(text, structure)
    }
    
    // Post-process chunks for quality
    const processedChunks = this.postProcessChunks(chunks, text)
    
    return {
      chunks: processedChunks,
      totalChunks: processedChunks.length,
      averageChunkSize: processedChunks.reduce((sum, c) => sum + c.text.length, 0) / processedChunks.length,
      originalLength: text.length,
      processingMetadata: {
        chunkingStrategy: strategy.type,
        preservedElements: strategy.preservedElements,
        qualityScore: this.calculateQualityScore(processedChunks, text)
      }
    }
  }

  /**
   * Implement text segmentation while maintaining context
   * Preserves semantic boundaries like sentences and paragraphs
   */
  private semanticBoundaryChunking(text: string, structure: ContentStructure): ContentChunk[] {
    const chunks: ContentChunk[] = []
    const segments = structure.segments
    
    let currentChunk = ''
    let currentChunkIndex = 0
    let startOffset = 0
    
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i]
      const potentialChunk = currentChunk + (currentChunk ? '\n\n' : '') + segment.text
      
      // Check if adding this segment would exceed max size
      if (potentialChunk.length > this.config.maxChunkSize && currentChunk.length > this.config.minChunkSize) {
        // Create chunk with current content
        const chunk = this.createChunk(
          currentChunk,
          currentChunkIndex,
          startOffset,
          startOffset + currentChunk.length,
          ['paragraph', 'sentence']
        )
        chunks.push(chunk)
        
        // Start new chunk with overlap if configured
        if (this.config.overlapSize > 0) {
          const overlapText = this.extractOverlap(currentChunk, this.config.overlapSize)
          currentChunk = overlapText + '\n\n' + segment.text
        } else {
          currentChunk = segment.text
        }
        
        startOffset = chunk.endOffset - (this.config.overlapSize || 0)
        currentChunkIndex++
      } else {
        currentChunk = potentialChunk
      }
    }
    
    // Add final chunk if it has content
    if (currentChunk.length >= this.config.minChunkSize) {
      chunks.push(this.createChunk(
        currentChunk,
        currentChunkIndex,
        startOffset,
        startOffset + currentChunk.length,
        ['paragraph', 'sentence']
      ))
    }
    
    return chunks
  }

  /**
   * Hierarchical chunking respects document structure (headers, sections)
   */
  private hierarchicalChunking(text: string, structure: ContentStructure): ContentChunk[] {
    const chunks: ContentChunk[] = []
    let currentChunkIndex = 0
    
    // Process each section separately
    for (const section of structure.sections) {
      const sectionText = text.slice(section.startIndex, section.endIndex)
      
      if (sectionText.length <= this.config.maxChunkSize) {
        // Section fits in one chunk
        chunks.push(this.createChunk(
          sectionText,
          currentChunkIndex++,
          section.startIndex,
          section.endIndex,
          ['section', 'paragraph'],
          section.markers
        ))
      } else {
        // Section needs to be split while preserving hierarchy
        const subChunks = this.splitLargeSection(sectionText, section.level)
        for (const subChunk of subChunks) {
          chunks.push({
            ...subChunk,
            chunkIndex: currentChunkIndex++,
            startOffset: section.startIndex + subChunk.startOffset,
            endOffset: section.startIndex + subChunk.endOffset,
            semanticMarkers: [...subChunk.semanticMarkers, ...section.markers]
          })
        }
      }
    }
    
    return chunks
  }

  /**
   * Sliding window chunking with fixed size and overlap
   */
  private slidingWindowChunking(text: string): ContentChunk[] {
    const chunks: ContentChunk[] = []
    const stepSize = this.config.maxChunkSize - this.config.overlapSize
    
    let currentChunkIndex = 0
    
    for (let start = 0; start < text.length; start += stepSize) {
      const end = Math.min(start + this.config.maxChunkSize, text.length)
      const chunkText = text.slice(start, end)
      
      // Ensure minimum chunk size
      if (chunkText.length >= this.config.minChunkSize) {
        chunks.push(this.createChunk(
          chunkText,
          currentChunkIndex++,
          start,
          end,
          ['sliding_window']
        ))
      }
    }
    
    return chunks
  }

  /**
   * Add chunk size optimization for embedding performance
   */
  private postProcessChunks(chunks: ContentChunk[], originalText: string): ContentChunk[] {
    const optimizedChunks: ContentChunk[] = []
    
    for (const chunk of chunks) {
      // Ensure chunks are within optimal size range for embeddings
      if (chunk.text.length < this.config.minChunkSize) {
        // Try to merge with previous chunk
        const prevChunk = optimizedChunks[optimizedChunks.length - 1]
        if (prevChunk && prevChunk.text.length + chunk.text.length <= this.config.maxChunkSize) {
          prevChunk.text += '\n\n' + chunk.text
          prevChunk.endOffset = chunk.endOffset
          prevChunk.semanticMarkers = [...new Set([...prevChunk.semanticMarkers, ...chunk.semanticMarkers])]
          continue
        }
        // If can't merge and chunk is too small, still include it if it has meaningful content
        // This fixes the test failure for short content handling
        if (chunk.text.trim().length >= 50) {
          // Accept chunks that are at least 50 characters of meaningful content
        } else {
          continue // Skip chunks that are too short and can't be merged
        }
      }
      
      // Trim whitespace and update token count
      const trimmedText = chunk.text.trim()
      if (trimmedText.length > 0) {
        optimizedChunks.push({
          ...chunk,
          text: trimmedText,
          tokenCount: this.estimateTokenCount(trimmedText)
        })
      }
    }
    
    return optimizedChunks
  }

  // Helper methods

  private analyzeContentStructure(text: string): ContentStructure {
    const sections = this.identifySections(text)
    const segments = this.identifySegments(text)
    const keyTerms = this.extractKeyTerms(text)
    
    return {
      sections,
      segments,
      keyTerms,
      hasHeaders: sections.some(s => s.isHeader),
      hasLists: /^\s*[-*•]\s+/m.test(text),
      hasCodeBlocks: /```[\s\S]*?```/m.test(text),
      hasMathExpressions: /\$[\s\S]*?\$|\\\([\s\S]*?\\\)/m.test(text)
    }
  }

  private selectChunkingStrategy(structure: ContentStructure, subject: string): ChunkingStrategy {
    // STEM subjects often benefit from hierarchical chunking
    const stemSubjects = ['Physics', 'Chemistry', 'Calculus', 'Computer Science']
    const isSTEM = stemSubjects.some(stem => subject.includes(stem))
    
    if (structure.hasHeaders && structure.sections.length > 2) {
      return {
        type: 'hierarchical',
        preservedElements: ['headers', 'sections', 'paragraphs']
      }
    } else if (isSTEM && (structure.hasMathExpressions || structure.hasCodeBlocks)) {
      return {
        type: 'semantic_boundary',
        preservedElements: ['math_expressions', 'code_blocks', 'sentences']
      }
    } else {
      return {
        type: 'semantic_boundary',
        preservedElements: ['paragraphs', 'sentences']
      }
    }
  }

  private identifySections(text: string): ContentSection[] {
    const sections: ContentSection[] = []
    const headerRegex = /^(#{1,6})\s+(.+)$/gm
    let match
    let lastIndex = 0
    
    while ((match = headerRegex.exec(text)) !== null) {
      if (lastIndex < match.index) {
        // Add previous section content
        sections.push({
          title: 'Content',
          level: 0,
          startIndex: lastIndex,
          endIndex: match.index,
          isHeader: false,
          markers: this.extractKeyTerms(text.slice(lastIndex, match.index)).slice(0, 5)
        })
      }
      
      sections.push({
        title: match[2],
        level: match[1].length,
        startIndex: match.index,
        endIndex: match.index + match[0].length,
        isHeader: true,
        markers: [match[2].toLowerCase()]
      })
      
      lastIndex = match.index + match[0].length
    }
    
    // Add remaining content
    if (lastIndex < text.length) {
      sections.push({
        title: 'Content',
        level: 0,
        startIndex: lastIndex,
        endIndex: text.length,
        isHeader: false,
        markers: this.extractKeyTerms(text.slice(lastIndex)).slice(0, 5)
      })
    }
    
    return sections
  }

  private identifySegments(text: string): ContentSegment[] {
    // Split by double newlines (paragraph boundaries)
    const paragraphs = text.split(/\n\s*\n/)
    const segments: ContentSegment[] = []
    let currentIndex = 0
    
    for (const paragraph of paragraphs) {
      if (paragraph.trim().length > 0) {
        segments.push({
          text: paragraph.trim(),
          type: 'paragraph',
          startIndex: currentIndex,
          endIndex: currentIndex + paragraph.length,
          importance: this.calculateSegmentImportance(paragraph)
        })
      }
      currentIndex = text.indexOf(paragraph, currentIndex) + paragraph.length
    }
    
    return segments
  }

  private extractKeyTerms(text: string): string[] {
    // Simple keyword extraction based on frequency and length
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 3)
    
    const frequency: Record<string, number> = {}
    words.forEach(word => {
      frequency[word] = (frequency[word] || 0) + 1
    })
    
    return Object.entries(frequency)
      .filter(([_, count]) => count > 1)
      .sort(([_, a], [__, b]) => b - a)
      .slice(0, 10)
      .map(([word]) => word)
  }

  private createChunk(
    text: string,
    index: number,
    startOffset: number,
    endOffset: number,
    boundaries: string[],
    markers: string[] = []
  ): ContentChunk {
    return {
      text: text.trim(),
      chunkIndex: index,
      tokenCount: this.estimateTokenCount(text),
      startOffset,
      endOffset,
      preservedBoundaries: boundaries,
      semanticMarkers: markers.length > 0 ? markers : this.extractKeyTerms(text).slice(0, 5)
    }
  }

  private extractOverlap(text: string, overlapSize: number): string {
    if (text.length <= overlapSize) return text
    
    // Try to find a good sentence boundary for overlap
    const sentences = text.split(/[.!?]+/)
    let overlap = ''
    
    for (let i = sentences.length - 1; i >= 0; i--) {
      const candidate = sentences.slice(i).join('.').trim()
      if (candidate.length <= overlapSize) {
        overlap = candidate
        break
      }
    }
    
    return overlap || text.slice(-overlapSize)
  }

  private splitLargeSection(text: string, level: number): ContentChunk[] {
    // Recursively split large sections using semantic boundaries
    const chunks: ContentChunk[] = []
    const paragraphs = text.split(/\n\s*\n/)
    
    let currentChunk = ''
    let chunkIndex = 0
    let startOffset = 0
    
    for (const paragraph of paragraphs) {
      const potentialChunk = currentChunk + (currentChunk ? '\n\n' : '') + paragraph
      
      if (potentialChunk.length > this.config.maxChunkSize && currentChunk.length > 0) {
        chunks.push(this.createChunk(
          currentChunk,
          chunkIndex++,
          startOffset,
          startOffset + currentChunk.length,
          [`section_level_${level}`, 'paragraph']
        ))
        
        currentChunk = paragraph
        startOffset += currentChunk.length + 2 // +2 for newlines
      } else {
        currentChunk = potentialChunk
      }
    }
    
    if (currentChunk.trim()) {
      chunks.push(this.createChunk(
        currentChunk,
        chunkIndex,
        startOffset,
        startOffset + currentChunk.length,
        [`section_level_${level}`, 'paragraph']
      ))
    }
    
    return chunks
  }

  private calculateSegmentImportance(text: string): number {
    // Simple importance scoring based on length and content markers
    let score = Math.min(text.length / 1000, 1.0) // Length component
    
    // Boost for educational markers
    const importantMarkers = [
      'definition', 'theorem', 'principle', 'law', 'formula', 'equation',
      'example', 'problem', 'solution', 'key concept', 'important', 'note'
    ]
    
    const lowerText = text.toLowerCase()
    for (const marker of importantMarkers) {
      if (lowerText.includes(marker)) {
        score += 0.1
      }
    }
    
    return Math.min(score, 1.0)
  }

  private calculateQualityScore(chunks: ContentChunk[], originalText: string): number {
    // Quality metrics: coverage, semantic preservation, size distribution
    let score = 0
    
    // Coverage score
    const totalChunkLength = chunks.reduce((sum, c) => sum + c.text.length, 0)
    const coverage = totalChunkLength / originalText.length
    score += Math.min(coverage, 1.0) * 0.4
    
    // Size distribution score (prefer chunks close to optimal size)
    const avgSize = totalChunkLength / chunks.length
    const optimalSize = (this.config.maxChunkSize + this.config.minChunkSize) / 2
    const sizeScore = 1 - Math.abs(avgSize - optimalSize) / optimalSize
    score += Math.max(sizeScore, 0) * 0.3
    
    // Semantic preservation score (based on preserved boundaries)
    const semanticScore = chunks.reduce((sum, chunk) => {
      return sum + chunk.preservedBoundaries.length
    }, 0) / (chunks.length * 3) // normalize by expected boundary types
    score += Math.min(semanticScore, 1.0) * 0.3
    
    return Math.min(score, 1.0)
  }

  private estimateTokenCount(text: string): number {
    // Rough token estimation: ~0.75 tokens per word
    return Math.ceil(text.split(/\s+/).length * 0.75)
  }
}

// Supporting interfaces
interface ContentStructure {
  sections: ContentSection[]
  segments: ContentSegment[]
  keyTerms: string[]
  hasHeaders: boolean
  hasLists: boolean
  hasCodeBlocks: boolean
  hasMathExpressions: boolean
}

interface ContentSection {
  title: string
  level: number
  startIndex: number
  endIndex: number
  isHeader: boolean
  markers: string[]
}

interface ContentSegment {
  text: string
  type: string
  startIndex: number
  endIndex: number
  importance: number
}

interface ChunkingStrategy {
  type: 'semantic_boundary' | 'hierarchical' | 'sliding_window'
  preservedElements: string[]
}

export default SemanticContentChunker