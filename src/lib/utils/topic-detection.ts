import type { SubjectAnalysis, SubjectSpecificity, TopicInfo, CuratedContent } from '@/types/topic-refinement'

// General subjects that typically require refinement
const GENERAL_SUBJECTS = [
  'chemistry', 'physics', 'biology', 'mathematics', 'computer science',
  'history', 'literature', 'psychology', 'economics', 'engineering',
  'medicine', 'law', 'statistics', 'philosophy', 'art', 'music',
  'geography', 'political science', 'sociology', 'linguistics'
]

// Semi-specific subjects that might benefit from refinement
const SEMI_SPECIFIC_KEYWORDS = [
  'fundamentals', 'basics', 'introduction', 'principles', 'concepts',
  'overview', 'survey', 'general', 'core', 'foundation'
]

// Specific indicators that suggest no refinement needed
const SPECIFIC_INDICATORS = [
  'advanced', 'specialized', 'specific', 'detailed', 'focused',
  'chapter', 'section', 'unit', 'lesson', 'application', 'case study'
]

/**
 * Analyzes subject specificity to determine if topic refinement is recommended
 */
export function analyzeSubjectSpecificity(
  subject: string,
  availableTopics: TopicInfo[] = []
): SubjectSpecificity {
  const normalizedSubject = subject.toLowerCase().trim()
  
  // Check if it's a known general subject
  const isGeneralSubject = GENERAL_SUBJECTS.some(general => 
    normalizedSubject.includes(general) || general.includes(normalizedSubject)
  )
  
  // Check for semi-specific keywords
  const hasSemiSpecificKeywords = SEMI_SPECIFIC_KEYWORDS.some(keyword =>
    normalizedSubject.includes(keyword)
  )
  
  // Check for specific indicators
  const hasSpecificIndicators = SPECIFIC_INDICATORS.some(indicator =>
    normalizedSubject.includes(indicator)
  )
  
  // Length-based heuristic (longer subjects tend to be more specific)
  const wordCount = normalizedSubject.split(/\s+/).filter(word => word.length > 0).length
  const hasSpecificLength = wordCount >= 4
  
  // Topic availability check (if many topics available, likely general)
  const hasManyCuratedTopics = availableTopics.length > 5
  
  // Empty or very short subjects are specific (edge case)
  if (normalizedSubject.length === 0 || normalizedSubject.length === 1) {
    return 'SPECIFIC'
  }
  
  // Single word general subjects should still be detected as general
  if (wordCount === 1 && !isGeneralSubject) {
    return 'SPECIFIC'
  }
  
  if (hasSpecificIndicators || hasSpecificLength) {
    return 'SPECIFIC'
  }
  
  if (isGeneralSubject || (hasSemiSpecificKeywords && hasManyCuratedTopics)) {
    return 'GENERAL'
  }
  
  if (hasSemiSpecificKeywords || hasManyCuratedTopics) {
    return 'SEMI_SPECIFIC'
  }
  
  return 'SPECIFIC'
}

/**
 * Calculates a numeric specificity score from 0 (most general) to 1 (most specific)
 */
export function calculateSpecificityScore(
  subject: string,
  availableTopics: TopicInfo[] = []
): number {
  const normalizedSubject = subject.toLowerCase().trim()
  let score = 0.5 // Start with neutral score
  
  // Penalize for general subjects
  const generalMatches = GENERAL_SUBJECTS.filter(general => 
    normalizedSubject.includes(general) || general.includes(normalizedSubject)
  ).length
  score -= generalMatches * 0.3
  
  // Penalize for semi-specific keywords
  const semiSpecificMatches = SEMI_SPECIFIC_KEYWORDS.filter(keyword =>
    normalizedSubject.includes(keyword)
  ).length
  score -= semiSpecificMatches * 0.2
  
  // Reward for specific indicators
  const specificMatches = SPECIFIC_INDICATORS.filter(indicator =>
    normalizedSubject.includes(indicator)
  ).length
  score += specificMatches * 0.3
  
  // Reward for longer, more descriptive subjects
  const wordCount = normalizedSubject.split(/\s+/).length
  if (wordCount >= 4) score += 0.2
  else if (wordCount >= 3) score += 0.1
  else if (wordCount === 1) score -= 0.2
  
  // Consider topic availability
  if (availableTopics.length > 10) score -= 0.2
  else if (availableTopics.length > 5) score -= 0.1
  else if (availableTopics.length <= 2) score += 0.2
  
  // Ensure score stays within bounds
  return Math.max(0, Math.min(1, score))
}

/**
 * Determines if topic refinement should be recommended based on analysis
 */
export function shouldRecommendRefinement(
  specificity: SubjectSpecificity,
  specificityScore: number,
  availableTopicsCount: number
): boolean {
  if (specificity === 'GENERAL') return true
  
  if (specificity === 'SEMI_SPECIFIC') {
    return specificityScore < 0.6 && availableTopicsCount > 3
  }
  
  return false // SPECIFIC subjects don't need refinement
}

/**
 * Creates a complete subject analysis for topic refinement decision
 */
export function createSubjectAnalysis(
  subject: string,
  availableTopics: TopicInfo[] = []
): SubjectAnalysis {
  const specificity = analyzeSubjectSpecificity(subject, availableTopics)
  const specificityScore = calculateSpecificityScore(subject, availableTopics)
  const recommendedRefinement = shouldRecommendRefinement(
    specificity,
    specificityScore,
    availableTopics.length
  )
  
  return {
    subject,
    specificity,
    specificityScore,
    availableTopics,
    recommendedRefinement
  }
}

/**
 * Utility function to extract topic information from curated content data
 */
export function extractTopicInfo(
  subject: string,
  curatedContent: CuratedContent[]
): TopicInfo[] {
  const topicMap = new Map<string, {
    contentCount: number
    difficultyDistribution: Record<string, number>
    titles: Set<string>
  }>()
  
  // Group content by topic
  curatedContent
    .filter(content => content.subject === subject)
    .forEach(content => {
      const topicKey = content.topic
      const existing = topicMap.get(topicKey)
      
      if (existing) {
        existing.contentCount++
        existing.difficultyDistribution[content.difficulty_level] = 
          (existing.difficultyDistribution[content.difficulty_level] || 0) + 1
        existing.titles.add(content.title)
      } else {
        topicMap.set(topicKey, {
          contentCount: 1,
          difficultyDistribution: { [content.difficulty_level]: 1 },
          titles: new Set([content.title])
        })
      }
    })
  
  // Convert to TopicInfo array
  return Array.from(topicMap.entries()).map(([topicName, data]) => ({
    id: topicName.toLowerCase().replace(/\s+/g, '-'),
    name: topicName,
    subject,
    contentCount: data.contentCount,
    difficultyDistribution: data.difficultyDistribution as Record<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED', number>
  }))
}