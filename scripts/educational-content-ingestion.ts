#!/usr/bin/env tsx
import { PrismaClient } from '@prisma/client'
import { config } from '../src/lib/config.js'

// Educational content structure for different subjects
export interface EducationalContent {
  subject: string
  topic: string
  title: string
  content: string
  sourceAttribution: string
  difficultyLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'
}

// Content validation interface
export interface ValidationResult {
  isValid: boolean
  errors: string[]
  metadata: {
    wordCount: number
    estimatedTokens: number
    hasProperStructure: boolean
  }
}

export class EducationalContentIngestion {
  private prisma: PrismaClient

  constructor() {
    this.prisma = new PrismaClient({
      datasources: {
        db: {
          url: config.database.url
        }
      }
    })
  }

  /**
   * Parse and structure content from major subjects
   */
  async parseContent(rawContent: string, subject: string, topic: string): Promise<EducationalContent[]> {
    const contents: EducationalContent[] = []
    
    // Split content by logical sections (looking for headers, bullet points, etc.)
    const sections = this.segmentContent(rawContent)
    
    for (const [index, section] of sections.entries()) {
      if (section.trim().length < 50) continue // Skip very short sections
      
      const content: EducationalContent = {
        subject: subject,
        topic: topic,
        title: this.extractTitle(section, `${subject} - ${topic} Part ${index + 1}`),
        content: section.trim(),
        sourceAttribution: `Generated educational content for ${subject}`,
        difficultyLevel: this.inferDifficultyLevel(section)
      }
      
      contents.push(content)
    }
    
    return contents
  }

  /**
   * Implement content validation and metadata extraction
   */
  async validateContent(content: EducationalContent): Promise<ValidationResult> {
    const errors: string[] = []
    
    // Basic validation rules
    if (content.content.length < 50) {
      errors.push('Content too short (minimum 50 characters)')
    }
    
    if (content.content.length > 8000) {
      errors.push('Content too long (maximum 8000 characters for optimal embedding)')
    }
    
    if (!content.subject.trim()) {
      errors.push('Subject is required')
    }
    
    if (!content.topic.trim()) {
      errors.push('Topic is required')
    }
    
    if (!content.title.trim()) {
      errors.push('Title is required')
    }
    
    // Check for proper structure (paragraphs, sentences, etc.)
    const hasProperStructure = this.checkContentStructure(content.content)
    
    const wordCount = content.content.split(/\s+/).length
    const estimatedTokens = Math.ceil(wordCount * 1.3) // Rough token estimation
    
    return {
      isValid: errors.length === 0,
      errors,
      metadata: {
        wordCount,
        estimatedTokens,
        hasProperStructure
      }
    }
  }

  /**
   * Add support for different content formats (text, structured problems)
   */
  async processStructuredProblems(problemData: any): Promise<EducationalContent> {
    // Handle structured problems like math equations, code examples, etc.
    const formattedContent = this.formatStructuredContent(problemData)
    
    return {
      subject: problemData.subject || 'General',
      topic: problemData.topic || 'Problem Solving',
      title: problemData.title || `Problem: ${problemData.problemType}`,
      content: formattedContent,
      sourceAttribution: problemData.source || 'Educational Problem Set',
      difficultyLevel: problemData.difficulty || 'INTERMEDIATE'
    }
  }

  /**
   * Segment content into logical chunks while preserving context
   */
  private segmentContent(content: string): string[] {
    const sections: string[] = []
    
    // Split by double newlines first (paragraph breaks)
    const paragraphs = content.split(/\n\s*\n/)
    
    let currentSection = ''
    
    for (const paragraph of paragraphs) {
      // If adding this paragraph would make section too long, start new section
      if (currentSection.length + paragraph.length > 3000 && currentSection.length > 0) {
        sections.push(currentSection.trim())
        currentSection = paragraph
      } else {
        currentSection += (currentSection ? '\n\n' : '') + paragraph
      }
    }
    
    // Add the last section
    if (currentSection.trim()) {
      sections.push(currentSection.trim())
    }
    
    return sections
  }

  /**
   * Extract or generate appropriate title from content
   */
  private extractTitle(content: string, fallback: string): string {
    // Look for header patterns (# Title, ## Title, **Title**, etc.)
    const headerPatterns = [
      /^#\s+(.+)$/m,
      /^##\s+(.+)$/m,
      /^\*\*(.+)\*\*$/m,
      /^(.+):\s*$/m
    ]
    
    for (const pattern of headerPatterns) {
      const match = content.match(pattern)
      if (match && match[1]) {
        return match[1].trim()
      }
    }
    
    // Extract first sentence as title if no header found
    const firstSentence = content.split(/[.!?]/)[0]
    if (firstSentence && firstSentence.length > 10 && firstSentence.length < 100) {
      return firstSentence.trim()
    }
    
    return fallback
  }

  /**
   * Infer difficulty level based on content characteristics
   */
  private inferDifficultyLevel(content: string): 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' {
    const beginnerKeywords = [
      'introduction', 'basic', 'simple', 'fundamental', 'overview', 'getting started',
      'what is', 'definition', 'beginner', 'first', 'start'
    ]
    
    const advancedKeywords = [
      'advanced', 'complex', 'optimization', 'algorithm', 'theorem', 'proof',
      'sophisticated', 'intricate', 'specialized', 'research', 'analysis'
    ]
    
    const lowerContent = content.toLowerCase()
    
    const beginnerScore = beginnerKeywords.reduce((score, keyword) => {
      return score + (lowerContent.includes(keyword) ? 1 : 0)
    }, 0)
    
    const advancedScore = advancedKeywords.reduce((score, keyword) => {
      return score + (lowerContent.includes(keyword) ? 1 : 0)
    }, 0)
    
    // Simple heuristic based on keyword frequency and content complexity
    if (beginnerScore > advancedScore && beginnerScore > 0) {
      return 'BEGINNER'
    } else if (advancedScore > 2) {
      return 'ADVANCED'
    } else {
      return 'INTERMEDIATE'
    }
  }

  /**
   * Check if content has proper educational structure
   */
  private checkContentStructure(content: string): boolean {
    // Check for multiple sentences
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0)
    if (sentences.length < 2) return false
    
    // Check for reasonable paragraph structure
    const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim().length > 0)
    if (paragraphs.length < 1) return false
    
    // Avoid content that's just lists without explanation
    const lineCount = content.split('\n').length
    const bulletPoints = (content.match(/^\s*[-*•]/gm) || []).length
    if (bulletPoints > lineCount * 0.8) return false
    
    return true
  }

  /**
   * Format structured content like problems, equations, code
   */
  private formatStructuredContent(problemData: any): string {
    if (problemData.type === 'math_problem') {
      return `Problem: ${problemData.statement}\n\nSolution Approach:\n${problemData.approach}\n\nAnswer: ${problemData.answer || 'See solution steps'}`
    }
    
    if (problemData.type === 'code_example') {
      return `${problemData.description}\n\nCode Example:\n\`\`\`${problemData.language}\n${problemData.code}\n\`\`\`\n\nExplanation:\n${problemData.explanation}`
    }
    
    // Default formatting for other structured content
    return JSON.stringify(problemData, null, 2)
  }

  /**
   * Close database connection
   */
  async cleanup(): Promise<void> {
    await this.prisma.$disconnect()
  }
}

// Export for use in other scripts
export default EducationalContentIngestion