import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

export interface SourceAttributionData {
  id: string
  content_id: string
  original_source: string
  source_type: 'ACADEMIC_PAPER' | 'TEXTBOOK' | 'JOURNAL_ARTICLE' | 'WEB_RESOURCE' | 'OTHER'
  authors: string[]
  publication_date?: Date
  doi?: string
  isbn?: string
  url?: string
  license_type: 'COPYRIGHT' | 'PUBLIC_DOMAIN' | 'CREATIVE_COMMONS' | 'FAIR_USE' | 'UNKNOWN'
  license_details?: string
  copyright_holder?: string
  usage_permissions: string[]
  verification_status: 'VERIFIED' | 'PENDING' | 'FAILED'
  verification_date?: Date
  citation_format: string
  created_at: Date
  updated_at: Date
}

export interface AttributionValidationResult {
  is_compliant: boolean
  compliance_score: number
  issues: {
    severity: 'ERROR' | 'WARNING' | 'INFO'
    message: string
    suggestion?: string
  }[]
  required_actions: string[]
  citation_quality: number
}

export class SourceAttributionService {
  
  async validateSourceAttribution(content_id: string): Promise<AttributionValidationResult> {
    const content = await prisma.curated_content.findUnique({
      where: { id: content_id }
    })

    if (!content) {
      throw new Error(`Content with id ${content_id} not found`)
    }

    const result: AttributionValidationResult = {
      is_compliant: true,
      compliance_score: 1.0,
      issues: [],
      required_actions: [],
      citation_quality: 1.0
    }

    // Check basic attribution requirements
    if (!content.source_attribution || content.source_attribution.trim().length < 10) {
      result.issues.push({
        severity: 'ERROR',
        message: 'Missing or insufficient source attribution',
        suggestion: 'Add complete source attribution with author, title, and publication details'
      })
      result.compliance_score *= 0.3
      result.is_compliant = false
      result.required_actions.push('Add source attribution')
    }

    // Check for academic source indicators
    const attribution = content.source_attribution || ''
    const hasAuthor = /author|by\s+[A-Z]/i.test(attribution)
    const hasDate = /\b(19|20)\d{2}\b/.test(attribution)
    const hasTitle = /["'].*["']|title/i.test(attribution)
    
    if (!hasAuthor) {
      result.issues.push({
        severity: 'WARNING',
        message: 'Author information not clearly identified',
        suggestion: 'Include author name(s) in citation'
      })
      result.compliance_score *= 0.9
      result.citation_quality *= 0.8
    }

    if (!hasDate) {
      result.issues.push({
        severity: 'WARNING',
        message: 'Publication date not found',
        suggestion: 'Include publication date in citation'
      })
      result.compliance_score *= 0.95
      result.citation_quality *= 0.9
    }

    if (!hasTitle) {
      result.issues.push({
        severity: 'WARNING',
        message: 'Source title not clearly identified',
        suggestion: 'Include title of source material'
      })
      result.compliance_score *= 0.9
      result.citation_quality *= 0.85
    }

    // Check for copyright compliance indicators
    const hasCopyrightSymbol = /©|\(c\)|copyright/i.test(attribution)
    const hasFairUseIndicator = /fair use|educational|excerpt/i.test(attribution)
    const hasPublicDomainIndicator = /public domain|creative commons|cc0/i.test(attribution)

    if (hasCopyrightSymbol && !hasFairUseIndicator && !hasPublicDomainIndicator) {
      result.issues.push({
        severity: 'ERROR',
        message: 'Potential copyright violation detected',
        suggestion: 'Verify fair use compliance or obtain proper permissions'
      })
      result.compliance_score *= 0.5
      result.is_compliant = false
      result.required_actions.push('Verify copyright compliance')
    }

    // Check citation format quality
    const citationScore = this.assessCitationQuality(attribution)
    result.citation_quality = citationScore

    if (citationScore < 0.6) {
      result.issues.push({
        severity: 'WARNING',
        message: 'Citation format could be improved',
        suggestion: 'Follow standard academic citation format (APA, MLA, etc.)'
      })
    }

    return result
  }

  private assessCitationQuality(citation: string): number {
    let score = 0.5 // Base score

    // Check for standard citation elements
    const elements = {
      author: /\b[A-Z][a-z]+,\s*[A-Z]\.?/,
      year: /\((19|20)\d{2}\)/,
      title: /["'].*["']/,
      publication: /\bin\s+/i,
      pages: /pp?\.\s*\d+/,
      doi: /doi:|10\.\d+/,
      url: /https?:\/\//
    }

    let elementsFound = 0
    for (const [element, pattern] of Object.entries(elements)) {
      if (pattern.test(citation)) {
        elementsFound++
        score += 0.1
      }
    }

    // Bonus for well-structured citation
    if (elementsFound >= 4) {
      score += 0.1
    }

    return Math.min(score, 1.0)
  }

  async updateSourceVerificationStatus(
    content_id: string, 
    status: 'VERIFIED' | 'PENDING' | 'FAILED',
    details?: string
  ): Promise<void> {
    await prisma.curated_content.update({
      where: { id: content_id },
      data: {
        source_verification_status: status,
        validation_details: details,
        last_validated: new Date()
      }
    })
  }

  async generateCitationSuggestions(content_id: string): Promise<{
    current_citation: string
    suggested_formats: {
      format: string
      citation: string
      description: string
    }[]
  }> {
    const content = await prisma.curated_content.findUnique({
      where: { id: content_id }
    })

    if (!content) {
      throw new Error(`Content with id ${content_id} not found`)
    }

    const current = content.source_attribution || ''
    
    // Extract basic information
    const author = this.extractAuthor(current)
    const year = this.extractYear(current)
    const title = this.extractTitle(current)

    const suggestions = []

    if (author && year && title) {
      suggestions.push({
        format: 'APA',
        citation: `${author} (${year}). ${title}.`,
        description: 'American Psychological Association format'
      })

      suggestions.push({
        format: 'MLA',
        citation: `${author}. "${title}." ${year}.`,
        description: 'Modern Language Association format'
      })

      suggestions.push({
        format: 'Chicago',
        citation: `${author}. "${title}." Accessed ${new Date().toLocaleDateString()}.`,
        description: 'Chicago Manual of Style format'
      })
    } else {
      suggestions.push({
        format: 'Basic',
        citation: `[Author Name]. ([Publication Year]). [Title of Work]. [Source/Publisher].`,
        description: 'Basic citation template - fill in the bracketed information'
      })
    }

    return {
      current_citation: current,
      suggested_formats: suggestions
    }
  }

  private extractAuthor(citation: string): string | null {
    const patterns = [
      /by\s+([A-Z][a-zA-Z\s,]+?)(?:\.|,|\()/,
      /([A-Z][a-z]+,\s*[A-Z]\.?[A-Z]?\.?)/,
      /^([A-Z][a-zA-Z\s]+?)(?:\.|,)/
    ]

    for (const pattern of patterns) {
      const match = citation.match(pattern)
      if (match) return match[1].trim()
    }

    return null
  }

  private extractYear(citation: string): string | null {
    const match = citation.match(/\b(19|20)\d{2}\b/)
    return match ? match[0] : null
  }

  private extractTitle(citation: string): string | null {
    const patterns = [
      /["']([^"']+)["']/,
      /title:\s*([^,\.]+)/i,
      /\b([A-Z][^,\.]+(?:and|or|the|of|in|on|at|to|for|with|by)\s+[A-Z][^,\.]+)\b/
    ]

    for (const pattern of patterns) {
      const match = citation.match(pattern)
      if (match) return match[1].trim()
    }

    return null
  }

  async getAttributionComplianceReport(): Promise<{
    total_content: number
    compliant_content: number
    pending_verification: number
    failed_verification: number
    compliance_percentage: number
    common_issues: {
      issue: string
      count: number
      severity: string
    }[]
  }> {
    const allContent = await prisma.curated_content.findMany({
      select: {
        id: true,
        source_attribution: true,
        source_verification_status: true
      }
    })

    const report = {
      total_content: allContent.length,
      compliant_content: 0,
      pending_verification: 0,
      failed_verification: 0,
      compliance_percentage: 0,
      common_issues: [] as any[]
    }

    const issueTracker: { [key: string]: { count: number; severity: string } } = {}

    for (const content of allContent) {
      switch (content.source_verification_status) {
        case 'VERIFIED':
          report.compliant_content++
          break
        case 'PENDING':
          report.pending_verification++
          break
        case 'FAILED':
          report.failed_verification++
          break
      }

      // Analyze common issues
      if (!content.source_attribution || content.source_attribution.length < 10) {
        const issue = 'Missing or insufficient attribution'
        issueTracker[issue] = issueTracker[issue] || { count: 0, severity: 'ERROR' }
        issueTracker[issue].count++
      }
    }

    report.compliance_percentage = (report.compliant_content / Math.max(allContent.length, 1)) * 100
    
    report.common_issues = Object.entries(issueTracker).map(([issue, data]) => ({
      issue,
      count: data.count,
      severity: data.severity
    })).sort((a, b) => b.count - a.count)

    return report
  }

  async bulkValidateAttribution(limit: number = 100): Promise<{
    processed: number
    compliant: number
    non_compliant: number
    errors: string[]
  }> {
    const result = {
      processed: 0,
      compliant: 0,
      non_compliant: 0,
      errors: [] as string[]
    }

    try {
      const content = await prisma.curated_content.findMany({
        where: {
          source_verification_status: 'PENDING'
        },
        take: limit
      })

      for (const item of content) {
        try {
          const validation = await this.validateSourceAttribution(item.id)
          result.processed++

          if (validation.is_compliant) {
            result.compliant++
            await this.updateSourceVerificationStatus(item.id, 'VERIFIED')
          } else {
            result.non_compliant++
            await this.updateSourceVerificationStatus(
              item.id, 
              'FAILED', 
              JSON.stringify(validation.issues)
            )
          }
        } catch (error) {
          result.errors.push(`Failed to validate ${item.id}: ${error}`)
        }
      }

    } catch (error) {
      result.errors.push(`Bulk validation failed: ${error}`)
    }

    return result
  }
}