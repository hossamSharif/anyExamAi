// Content metadata and classification system
export interface ContentMetadata {
  // Core classification
  subject: string
  topic: string
  difficultyLevel: DifficultyLevel
  sourceAttribution: string
  
  // Educational taxonomy
  bloomsLevel: BloomsLevel
  learningObjectives: string[]
  prerequisites: string[]
  keyTerms: string[]
  concepts: string[]
  
  // Content characteristics
  contentType: ContentType
  estimatedReadingTimeMinutes: number
  complexity: ComplexityMetrics
  qualityScore: number // 0-1
  
  // Academic integrity
  sourceDetails: SourceDetails
  citations: Citation[]
  verificationStatus: VerificationStatus
  
  // Usage metadata
  recommendedUse: RecommendedUse[]
  ageGroup: AgeGroup
  lastUpdated: Date
  version: string
}

export enum DifficultyLevel {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced'
}

export enum BloomsLevel {
  REMEMBER = 'remember',        // Knowledge recall
  UNDERSTAND = 'understand',    // Comprehension
  APPLY = 'apply',             // Application
  ANALYZE = 'analyze',         // Analysis  
  EVALUATE = 'evaluate',       // Evaluation
  CREATE = 'create'            // Synthesis/Creation
}

export enum ContentType {
  CONCEPT_EXPLANATION = 'concept_explanation',
  EXAMPLE = 'example',
  PROBLEM_SOLUTION = 'problem_solution',
  DEFINITION = 'definition',
  THEOREM_PROOF = 'theorem_proof',
  CASE_STUDY = 'case_study',
  PROCEDURE = 'procedure',
  OVERVIEW = 'overview'
}

export enum VerificationStatus {
  VERIFIED = 'verified',
  PENDING = 'pending',
  NEEDS_REVIEW = 'needs_review',
  DRAFT = 'draft'
}

export enum AgeGroup {
  HIGH_SCHOOL = 'high_school',      // 14-18
  UNDERGRADUATE = 'undergraduate',  // 18-22
  GRADUATE = 'graduate',           // 22+
  CONTINUING_ED = 'continuing_ed'   // Adult learners
}

export interface ComplexityMetrics {
  readabilityScore: number      // 0-100 (higher = easier to read)
  conceptDensity: number        // 0-1 (concepts per 100 words)
  technicalTermCount: number    // Count of technical terms
  mathematicalComplexity: number // 0-10 for STEM content
  prerequisiteComplexity: number // 0-10 based on prerequisites
}

export interface SourceDetails {
  originalSource: string
  author?: string
  institution?: string
  publicationDate?: Date
  isbn?: string
  doi?: string
  url?: string
  license: string
}

export interface Citation {
  text: string
  source: string
  type: 'direct_quote' | 'paraphrase' | 'concept_reference'
  startIndex: number
  endIndex: number
}

export interface RecommendedUse {
  context: 'study_guide' | 'exam_prep' | 'concept_intro' | 'practice' | 'reference'
  weight: number // 0-1, how suitable for this use
}

export class ContentMetadataProcessor {
  // Subject and topic mappings
  private static readonly SUBJECT_TAXONOMY = {
    'Calculus I': {
      topics: ['Limits', 'Derivatives', 'Integrals', 'Applications'],
      prerequisites: ['Algebra', 'Trigonometry', 'Pre-calculus'],
      ageGroup: AgeGroup.UNDERGRADUATE
    },
    'Organic Chemistry': {
      topics: ['Functional Groups', 'Stereochemistry', 'Reactions', 'Mechanisms'],
      prerequisites: ['General Chemistry', 'Chemical Bonding'],
      ageGroup: AgeGroup.UNDERGRADUATE
    },
    'Physics I': {
      topics: ['Kinematics', 'Forces and Newton\'s Laws', 'Energy', 'Momentum'],
      prerequisites: ['Algebra', 'Basic Trigonometry'],
      ageGroup: AgeGroup.HIGH_SCHOOL
    },
    'Computer Science Fundamentals': {
      topics: ['Data Structures', 'Algorithms', 'Programming', 'Complexity'],
      prerequisites: ['Basic Mathematics', 'Logic'],
      ageGroup: AgeGroup.UNDERGRADUATE
    }
  } as const

  // Difficulty level keywords for automated classification
  private static readonly DIFFICULTY_KEYWORDS = {
    [DifficultyLevel.BEGINNER]: [
      'introduction', 'basic', 'fundamental', 'simple', 'overview', 
      'getting started', 'first', 'elementary', 'beginner', 'start'
    ],
    [DifficultyLevel.INTERMEDIATE]: [
      'application', 'example', 'practice', 'moderate', 'intermediate',
      'develop', 'expand', 'build upon', 'extend'
    ],
    [DifficultyLevel.ADVANCED]: [
      'advanced', 'complex', 'sophisticated', 'intricate', 'research',
      'optimization', 'theorem', 'proof', 'analysis', 'specialized'
    ]
  }

  // Bloom's taxonomy keywords
  private static readonly BLOOMS_KEYWORDS = {
    [BloomsLevel.REMEMBER]: ['define', 'list', 'recall', 'identify', 'name', 'state'],
    [BloomsLevel.UNDERSTAND]: ['explain', 'describe', 'summarize', 'interpret', 'discuss'],
    [BloomsLevel.APPLY]: ['apply', 'solve', 'demonstrate', 'calculate', 'implement'],
    [BloomsLevel.ANALYZE]: ['analyze', 'compare', 'contrast', 'examine', 'investigate'],
    [BloomsLevel.EVALUATE]: ['evaluate', 'assess', 'critique', 'judge', 'justify'],
    [BloomsLevel.CREATE]: ['create', 'design', 'develop', 'formulate', 'construct']
  }

  /**
   * Implement subject and topic categorization
   */
  static categorizeContent(content: string, providedSubject?: string): {
    subject: string
    topic: string
    confidence: number
  } {
    const lowerContent = content.toLowerCase()
    let bestMatch = { subject: 'General', topic: 'General Knowledge', confidence: 0 }

    // If subject is provided, find best topic within that subject
    if (providedSubject && providedSubject in this.SUBJECT_TAXONOMY) {
      const subjectData = this.SUBJECT_TAXONOMY[providedSubject as keyof typeof this.SUBJECT_TAXONOMY]
      
      for (const topic of subjectData.topics) {
        const topicWords = topic.toLowerCase().split(/\s+/)
        let matches = 0
        
        for (const word of topicWords) {
          if (lowerContent.includes(word)) matches++
        }
        
        const confidence = matches / topicWords.length
        if (confidence > bestMatch.confidence) {
          bestMatch = { subject: providedSubject, topic, confidence }
        }
      }
    } else {
      // Find best subject match
      for (const [subject, data] of Object.entries(this.SUBJECT_TAXONOMY)) {
        const subjectWords = subject.toLowerCase().split(/\s+/)
        let subjectMatches = 0
        
        for (const word of subjectWords) {
          if (lowerContent.includes(word)) subjectMatches++
        }
        
        // Also check topic keywords
        for (const topic of data.topics) {
          const topicWords = topic.toLowerCase().split(/\s+/)
          for (const word of topicWords) {
            if (lowerContent.includes(word)) subjectMatches++
          }
        }
        
        const confidence = subjectMatches / (subjectWords.length + data.topics.length * 2)
        
        if (confidence > bestMatch.confidence) {
          // Find best topic within this subject
          let bestTopic = data.topics[0]
          let bestTopicConfidence = 0
          
          for (const topic of data.topics) {
            const topicWords = topic.toLowerCase().split(/\s+/)
            let topicMatches = 0
            
            for (const word of topicWords) {
              if (lowerContent.includes(word)) topicMatches++
            }
            
            const topicConfidence = topicMatches / topicWords.length
            if (topicConfidence > bestTopicConfidence) {
              bestTopic = topic
              bestTopicConfidence = topicConfidence
            }
          }
          
          bestMatch = { subject, topic: bestTopic, confidence }
        }
      }
    }

    return bestMatch
  }

  /**
   * Add difficulty level classification system
   */
  static classifyDifficulty(content: string, subject?: string): {
    level: DifficultyLevel
    confidence: number
    reasoning: string[]
  } {
    const lowerContent = content.toLowerCase()
    const scores: Record<DifficultyLevel, number> = {
      [DifficultyLevel.BEGINNER]: 0,
      [DifficultyLevel.INTERMEDIATE]: 0,
      [DifficultyLevel.ADVANCED]: 0
    }
    const reasoning: string[] = []

    // Keyword-based scoring
    for (const [level, keywords] of Object.entries(this.DIFFICULTY_KEYWORDS)) {
      for (const keyword of keywords) {
        const regex = new RegExp(`\\b${keyword}\\b`, 'g')
        const matches = lowerContent.match(regex)
        if (matches) {
          scores[level as DifficultyLevel] += matches.length
          reasoning.push(`Found "${keyword}" (${level})`)
        }
      }
    }

    // Content complexity heuristics
    const sentenceCount = content.split(/[.!?]+/).length
    const avgSentenceLength = content.length / sentenceCount
    const complexWords = content.match(/\b\w{8,}\b/g)?.length || 0
    
    if (avgSentenceLength > 25) {
      scores[DifficultyLevel.ADVANCED] += 2
      reasoning.push('Long average sentence length (advanced)')
    } else if (avgSentenceLength < 15) {
      scores[DifficultyLevel.BEGINNER] += 1
      reasoning.push('Short average sentence length (beginner)')
    }

    if (complexWords > content.split(/\s+/).length * 0.3) {
      scores[DifficultyLevel.ADVANCED] += 2
      reasoning.push('High proportion of complex words (advanced)')
    }

    // STEM-specific complexity
    if (subject) {
      const mathSymbols = content.match(/[∫∑∏∂∆∇]/g)?.length || 0
      const equations = content.match(/\$.*?\$/g)?.length || 0
      
      if (mathSymbols > 0 || equations > 0) {
        scores[DifficultyLevel.ADVANCED] += mathSymbols + equations
        reasoning.push('Contains mathematical notation (advanced)')
      }
    }

    // Determine best match
    const maxScore = Math.max(...Object.values(scores))
    const bestLevel = Object.entries(scores).find(([_, score]) => score === maxScore)?.[0] as DifficultyLevel || DifficultyLevel.INTERMEDIATE
    
    const totalScore = Object.values(scores).reduce((sum, score) => sum + score, 0)
    const confidence = totalScore > 0 ? maxScore / totalScore : 0.5

    return {
      level: bestLevel,
      confidence,
      reasoning
    }
  }

  /**
   * Classify content according to Bloom's taxonomy
   */
  static classifyBloomsLevel(content: string): {
    level: BloomsLevel
    confidence: number
    indicators: string[]
  } {
    const lowerContent = content.toLowerCase()
    const scores: Record<BloomsLevel, number> = {
      [BloomsLevel.REMEMBER]: 0,
      [BloomsLevel.UNDERSTAND]: 0,
      [BloomsLevel.APPLY]: 0,
      [BloomsLevel.ANALYZE]: 0,
      [BloomsLevel.EVALUATE]: 0,
      [BloomsLevel.CREATE]: 0
    }
    const indicators: string[] = []

    // Keyword-based classification
    for (const [level, keywords] of Object.entries(this.BLOOMS_KEYWORDS)) {
      for (const keyword of keywords) {
        const regex = new RegExp(`\\b${keyword}\\b`, 'g')
        const matches = lowerContent.match(regex)
        if (matches) {
          scores[level as BloomsLevel] += matches.length * 2
          indicators.push(`${keyword} (${level})`)
        }
      }
    }

    // Content pattern analysis
    if (lowerContent.includes('definition') || lowerContent.includes('what is')) {
      scores[BloomsLevel.REMEMBER] += 2
      indicators.push('Definitional content (remember)')
    }

    if (lowerContent.includes('example') || lowerContent.includes('for instance')) {
      scores[BloomsLevel.UNDERSTAND] += 2
      indicators.push('Examples provided (understand)')
    }

    if (lowerContent.includes('solve') || lowerContent.includes('calculate')) {
      scores[BloomsLevel.APPLY] += 2
      indicators.push('Problem-solving content (apply)')
    }

    if (lowerContent.includes('compare') || lowerContent.includes('difference')) {
      scores[BloomsLevel.ANALYZE] += 2
      indicators.push('Comparative analysis (analyze)')
    }

    // Find highest scoring level
    const maxScore = Math.max(...Object.values(scores))
    const bestLevel = Object.entries(scores).find(([_, score]) => score === maxScore)?.[0] as BloomsLevel || BloomsLevel.UNDERSTAND
    
    const totalScore = Object.values(scores).reduce((sum, score) => sum + score, 0)
    const confidence = totalScore > 0 ? maxScore / totalScore : 0.5

    return {
      level: bestLevel,
      confidence,
      indicators
    }
  }

  /**
   * Extract key terms and concepts
   */
  static extractKeyTermsAndConcepts(content: string, subject?: string): {
    keyTerms: string[]
    concepts: string[]
    technicalTerms: string[]
  } {
    // Extract potential terms (capitalized words, technical terminology)
    const words = content.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || []
    const technicalPattern = /\b[a-z]+(?:-[a-z]+)*(?:\([^)]+\))?\b/g
    const technicalTerms = content.match(technicalPattern) || []

    // Subject-specific term patterns
    const subjectTerms: Record<string, RegExp[]> = {
      'Calculus': [/\b(?:limit|derivative|integral|function|theorem)\b/gi],
      'Chemistry': [/\b(?:molecule|atom|bond|reaction|catalyst)\b/gi],
      'Physics': [/\b(?:force|energy|momentum|velocity|acceleration)\b/gi],
      'Computer Science': [/\b(?:algorithm|data structure|complexity|recursion)\b/gi]
    }

    let keyTerms: string[] = []
    
    if (subject) {
      for (const [subj, patterns] of Object.entries(subjectTerms)) {
        if (subject.includes(subj)) {
          for (const pattern of patterns) {
            const matches = content.match(pattern) || []
            keyTerms.push(...matches.map(m => m.toLowerCase()))
          }
        }
      }
    }

    // Remove duplicates and sort by frequency
    const termFrequency: Record<string, number> = {}
    const allTerms = [...words, ...keyTerms]
    
    allTerms.forEach(term => {
      const normalized = term.toLowerCase()
      termFrequency[normalized] = (termFrequency[normalized] || 0) + 1
    })

    const sortedTerms = Object.entries(termFrequency)
      .filter(([term, count]) => count > 1 && term.length > 3)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 15)
      .map(([term]) => term)

    // Distinguish between key terms and broader concepts
    const concepts = sortedTerms.filter(term => 
      term.length > 6 || termFrequency[term] > 2
    ).slice(0, 8)

    const finalKeyTerms = sortedTerms.filter(term => 
      !concepts.includes(term)
    ).slice(0, 10)

    return {
      keyTerms: finalKeyTerms,
      concepts,
      technicalTerms: [...new Set(technicalTerms.map(t => t.toLowerCase()))].slice(0, 10)
    }
  }

  /**
   * Calculate complexity metrics
   */
  static calculateComplexity(content: string): ComplexityMetrics {
    const words = content.split(/\s+/)
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0)
    
    // Readability score (simplified Flesch-Kincaid)
    const avgWordsPerSentence = words.length / sentences.length
    const avgSyllablesPerWord = this.estimateSyllables(content) / words.length
    const readabilityScore = Math.max(0, Math.min(100, 
      206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord)
    ))

    // Concept density (academic/technical terms per 100 words)
    const technicalTerms = content.match(/\b[A-Za-z]{8,}\b/g) || []
    const conceptDensity = Math.min(1, technicalTerms.length / (words.length / 100))

    // Technical term count
    const technicalTermCount = technicalTerms.length

    // Mathematical complexity (for STEM content)
    const mathSymbols = (content.match(/[∫∑∏∂∆∇±×÷≤≥≠]/g) || []).length
    const equations = (content.match(/\$.*?\$/g) || []).length
    const mathematicalComplexity = Math.min(10, (mathSymbols + equations * 2))

    // Prerequisite complexity (heuristic based on advanced concepts)
    const advancedConcepts = [
      'theorem', 'proof', 'algorithm', 'optimization', 'analysis',
      'synthesis', 'methodology', 'framework', 'paradigm'
    ]
    let prerequisiteComplexity = 0
    advancedConcepts.forEach(concept => {
      if (content.toLowerCase().includes(concept)) prerequisiteComplexity += 1
    })
    prerequisiteComplexity = Math.min(10, prerequisiteComplexity)

    return {
      readabilityScore: Math.round(readabilityScore),
      conceptDensity: Math.round(conceptDensity * 100) / 100,
      technicalTermCount,
      mathematicalComplexity,
      prerequisiteComplexity
    }
  }

  /**
   * Include proper source attribution for academic integrity
   */
  static createSourceAttribution(
    originalSource: string,
    additionalInfo: Partial<SourceDetails> = {}
  ): SourceDetails {
    return {
      originalSource,
      license: 'Educational Use',
      ...additionalInfo
    }
  }

  /**
   * Generate comprehensive metadata for content
   */
  static generateContentMetadata(
    content: string,
    providedSubject?: string,
    sourceInfo: Partial<SourceDetails> = {}
  ): ContentMetadata {
    const { subject, topic } = this.categorizeContent(content, providedSubject)
    const { level: difficultyLevel } = this.classifyDifficulty(content, subject)
    const { level: bloomsLevel } = this.classifyBloomsLevel(content)
    const { keyTerms, concepts } = this.extractKeyTermsAndConcepts(content, subject)
    const complexity = this.calculateComplexity(content)
    const sourceDetails = this.createSourceAttribution(
      sourceInfo.originalSource || 'Generated Educational Content',
      sourceInfo
    )

    // Estimate reading time (average 200 words per minute)
    const wordCount = content.split(/\s+/).length
    const estimatedReadingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200))

    // Determine content type
    const contentType = this.determineContentType(content)

    // Calculate quality score
    const qualityScore = this.calculateQualityScore(content, complexity)

    // Get prerequisites for subject
    const subjectData = this.SUBJECT_TAXONOMY[subject as keyof typeof this.SUBJECT_TAXONOMY]
    const prerequisites = subjectData?.prerequisites || []

    return {
      subject,
      topic,
      difficultyLevel,
      sourceAttribution: sourceDetails.originalSource,
      bloomsLevel,
      learningObjectives: this.generateLearningObjectives(content, bloomsLevel),
      prerequisites,
      keyTerms,
      concepts,
      contentType,
      estimatedReadingTimeMinutes,
      complexity,
      qualityScore,
      sourceDetails,
      citations: [], // Would be populated if parsing citations
      verificationStatus: VerificationStatus.DRAFT,
      recommendedUse: this.determineRecommendedUse(contentType, difficultyLevel),
      ageGroup: subjectData?.ageGroup || AgeGroup.UNDERGRADUATE,
      lastUpdated: new Date(),
      version: '1.0'
    }
  }

  // Helper methods

  private static estimateSyllables(text: string): number {
    return text.toLowerCase()
      .replace(/[^a-z]/g, '')
      .replace(/[aeiou]{2,}/g, 'a')
      .replace(/[^aeiou]/g, '')
      .length || 1
  }

  private static determineContentType(content: string): ContentType {
    const lowerContent = content.toLowerCase()
    
    if (lowerContent.includes('definition') || lowerContent.includes('define')) {
      return ContentType.DEFINITION
    }
    if (lowerContent.includes('example') || lowerContent.includes('for instance')) {
      return ContentType.EXAMPLE
    }
    if (lowerContent.includes('solve') || lowerContent.includes('solution')) {
      return ContentType.PROBLEM_SOLUTION
    }
    if (lowerContent.includes('theorem') || lowerContent.includes('proof')) {
      return ContentType.THEOREM_PROOF
    }
    if (lowerContent.includes('procedure') || lowerContent.includes('steps')) {
      return ContentType.PROCEDURE
    }
    if (lowerContent.includes('overview') || lowerContent.includes('introduction')) {
      return ContentType.OVERVIEW
    }
    
    return ContentType.CONCEPT_EXPLANATION
  }

  private static calculateQualityScore(content: string, complexity: ComplexityMetrics): number {
    let score = 0.5 // Base score
    
    // Content length (neither too short nor too long)
    const wordCount = content.split(/\s+/).length
    if (wordCount >= 100 && wordCount <= 2000) {
      score += 0.2
    }
    
    // Readability
    if (complexity.readabilityScore >= 30 && complexity.readabilityScore <= 70) {
      score += 0.1
    }
    
    // Structure (paragraphs, proper sentences)
    const paragraphs = content.split(/\n\s*\n/).length
    if (paragraphs > 1) {
      score += 0.1
    }
    
    // Educational markers
    const educationalTerms = ['example', 'definition', 'concept', 'principle', 'theory']
    const hasEducationalMarkers = educationalTerms.some(term => 
      content.toLowerCase().includes(term)
    )
    if (hasEducationalMarkers) {
      score += 0.1
    }
    
    return Math.min(1.0, score)
  }

  private static generateLearningObjectives(content: string, bloomsLevel: BloomsLevel): string[] {
    const action = {
      [BloomsLevel.REMEMBER]: 'recall',
      [BloomsLevel.UNDERSTAND]: 'explain',
      [BloomsLevel.APPLY]: 'apply',
      [BloomsLevel.ANALYZE]: 'analyze',
      [BloomsLevel.EVALUATE]: 'evaluate',
      [BloomsLevel.CREATE]: 'create'
    }[bloomsLevel]

    // Extract key concepts for objectives
    const sentences = content.split(/[.!?]+/).slice(0, 3)
    const objectives = sentences.map(sentence => {
      const words = sentence.trim().split(/\s+/)
      if (words.length > 5) {
        const concept = words.slice(0, 8).join(' ').toLowerCase()
        return `Students will be able to ${action} ${concept}`
      }
      return null
    }).filter(Boolean) as string[]

    return objectives.length > 0 ? objectives.slice(0, 2) : [`Students will be able to ${action} the key concepts presented`]
  }

  private static determineRecommendedUse(contentType: ContentType, difficulty: DifficultyLevel): RecommendedUse[] {
    const uses: RecommendedUse[] = []
    
    switch (contentType) {
      case ContentType.DEFINITION:
        uses.push({ context: 'reference', weight: 0.9 })
        uses.push({ context: 'study_guide', weight: 0.7 })
        break
      case ContentType.EXAMPLE:
        uses.push({ context: 'practice', weight: 0.8 })
        uses.push({ context: 'concept_intro', weight: 0.6 })
        break
      case ContentType.PROBLEM_SOLUTION:
        uses.push({ context: 'practice', weight: 0.9 })
        uses.push({ context: 'exam_prep', weight: 0.8 })
        break
      default:
        uses.push({ context: 'study_guide', weight: 0.7 })
    }

    if (difficulty === DifficultyLevel.BEGINNER) {
      uses.push({ context: 'concept_intro', weight: 0.8 })
    }

    return uses
  }
}

export default ContentMetadataProcessor