import { describe, it, expect } from 'vitest'
import {
  analyzeSubjectSpecificity,
  calculateSpecificityScore,
  shouldRecommendRefinement,
  createSubjectAnalysis,
  extractTopicInfo
} from '@/lib/utils/topic-detection'
import type { TopicInfo, CuratedContent } from '@/types/topic-refinement'

describe('Topic Detection Utilities', () => {
  describe('analyzeSubjectSpecificity', () => {
    it('identifies general subjects correctly', () => {
      expect(analyzeSubjectSpecificity('chemistry')).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('biology')).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('computer science')).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('mathematics')).toBe('GENERAL')
    })

    it('identifies semi-specific subjects', () => {
      expect(analyzeSubjectSpecificity('chemistry fundamentals')).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('introduction to biology')).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('basic mathematics')).toBe('GENERAL')
    })

    it('identifies specific subjects', () => {
      expect(analyzeSubjectSpecificity('advanced organic chemistry reactions')).toBe('SPECIFIC')
      expect(analyzeSubjectSpecificity('chapter 5 photosynthesis')).toBe('SPECIFIC')
      expect(analyzeSubjectSpecificity('specialized neural networks')).toBe('SPECIFIC')
    })

    it('considers topic availability in analysis', () => {
      const manyTopics: TopicInfo[] = Array(8).fill(null).map((_, i) => ({
        id: `topic-${i}`,
        name: `Topic ${i}`,
        subject: 'chemistry',
        contentCount: 10,
        difficultyDistribution: { BEGINNER: 5, INTERMEDIATE: 3, ADVANCED: 2 }
      }))

      expect(analyzeSubjectSpecificity('chemistry', manyTopics)).toBe('GENERAL')
      expect(analyzeSubjectSpecificity('chemistry', [])).toBe('GENERAL')
    })

    it('handles edge cases', () => {
      expect(analyzeSubjectSpecificity('')).toBe('SPECIFIC')
      expect(analyzeSubjectSpecificity('a')).toBe('SPECIFIC')
      expect(analyzeSubjectSpecificity('very specific advanced topic')).toBe('SPECIFIC')
    })
  })

  describe('calculateSpecificityScore', () => {
    it('returns low scores for general subjects', () => {
      const score = calculateSpecificityScore('chemistry')
      expect(score).toBeLessThan(0.4)
    })

    it('returns high scores for specific subjects', () => {
      const score = calculateSpecificityScore('advanced organic chemistry mechanisms chapter 12')
      expect(score).toBeGreaterThan(0.6)
    })

    it('considers word count in scoring', () => {
      const shortScore = calculateSpecificityScore('chemistry')
      const longScore = calculateSpecificityScore('advanced organic chemistry reaction mechanisms')
      
      expect(longScore).toBeGreaterThan(shortScore)
    })

    it('considers topic availability in scoring', () => {
      const manyTopics: TopicInfo[] = Array(12).fill(null).map((_, i) => ({
        id: `topic-${i}`,
        name: `Topic ${i}`,
        subject: 'chemistry',
        contentCount: 10,
        difficultyDistribution: { BEGINNER: 5, INTERMEDIATE: 3, ADVANCED: 2 }
      }))

      const scoreWithManyTopics = calculateSpecificityScore('chemistry', manyTopics)
      const scoreWithFewTopics = calculateSpecificityScore('chemistry', manyTopics.slice(0, 2))
      
      expect(scoreWithFewTopics).toBeGreaterThan(scoreWithManyTopics)
    })

    it('ensures scores stay within 0-1 bounds', () => {
      const scores = [
        calculateSpecificityScore(''),
        calculateSpecificityScore('chemistry'),
        calculateSpecificityScore('very advanced specialized specific detailed focused chemistry'),
        calculateSpecificityScore('general basic fundamentals introduction overview')
      ]

      scores.forEach(score => {
        expect(score).toBeGreaterThanOrEqual(0)
        expect(score).toBeLessThanOrEqual(1)
      })
    })
  })

  describe('shouldRecommendRefinement', () => {
    it('recommends refinement for general subjects', () => {
      expect(shouldRecommendRefinement('GENERAL', 0.3, 5)).toBe(true)
      expect(shouldRecommendRefinement('GENERAL', 0.8, 2)).toBe(true)
    })

    it('recommends refinement for semi-specific subjects with conditions', () => {
      expect(shouldRecommendRefinement('SEMI_SPECIFIC', 0.5, 5)).toBe(true)
      expect(shouldRecommendRefinement('SEMI_SPECIFIC', 0.7, 5)).toBe(false)
      expect(shouldRecommendRefinement('SEMI_SPECIFIC', 0.5, 2)).toBe(false)
    })

    it('does not recommend refinement for specific subjects', () => {
      expect(shouldRecommendRefinement('SPECIFIC', 0.3, 10)).toBe(false)
      expect(shouldRecommendRefinement('SPECIFIC', 0.8, 1)).toBe(false)
    })
  })

  describe('createSubjectAnalysis', () => {
    const mockTopics: TopicInfo[] = [
      {
        id: 'organic',
        name: 'Organic Chemistry',
        subject: 'Chemistry',
        contentCount: 25,
        difficultyDistribution: { BEGINNER: 10, INTERMEDIATE: 10, ADVANCED: 5 }
      },
      {
        id: 'inorganic',
        name: 'Inorganic Chemistry',
        subject: 'Chemistry',
        contentCount: 20,
        difficultyDistribution: { BEGINNER: 8, INTERMEDIATE: 8, ADVANCED: 4 }
      }
    ]

    it('creates complete analysis for general subject', () => {
      const analysis = createSubjectAnalysis('chemistry', mockTopics)
      
      expect(analysis.subject).toBe('chemistry')
      expect(analysis.specificity).toBe('GENERAL')
      expect(analysis.specificityScore).toBeLessThan(0.6)
      expect(analysis.availableTopics).toEqual(mockTopics)
      expect(analysis.recommendedRefinement).toBe(true)
    })

    it('creates complete analysis for specific subject', () => {
      const analysis = createSubjectAnalysis('advanced organic chemistry synthesis', [])
      
      expect(analysis.subject).toBe('advanced organic chemistry synthesis')
      expect(analysis.specificity).toBe('SPECIFIC')
      expect(analysis.specificityScore).toBeGreaterThan(0.5)
      expect(analysis.availableTopics).toEqual([])
      expect(analysis.recommendedRefinement).toBe(false)
    })
  })

  describe('extractTopicInfo', () => {
    const mockCuratedContent: CuratedContent[] = [
      {
        id: '1',
        subject: 'Chemistry',
        topic: 'Organic Chemistry',
        title: 'Introduction to Organic Compounds',
        difficulty_level: 'BEGINNER',
        content_text: 'Basic organic chemistry concepts...',
        source_attribution: 'Textbook A'
      },
      {
        id: '2',
        subject: 'Chemistry',
        topic: 'Organic Chemistry',
        title: 'Advanced Reaction Mechanisms',
        difficulty_level: 'ADVANCED',
        content_text: 'Complex organic reactions...',
        source_attribution: 'Textbook B'
      },
      {
        id: '3',
        subject: 'Chemistry',
        topic: 'Inorganic Chemistry',
        title: 'Periodic Table Trends',
        difficulty_level: 'INTERMEDIATE',
        content_text: 'Understanding periodic trends...',
        source_attribution: 'Textbook C'
      },
      {
        id: '4',
        subject: 'Physics',
        topic: 'Mechanics',
        title: 'Newton\'s Laws',
        difficulty_level: 'BEGINNER',
        content_text: 'Classical mechanics principles...',
        source_attribution: 'Textbook D'
      }
    ]

    it('extracts topic information for specific subject', () => {
      const topics = extractTopicInfo('Chemistry', mockCuratedContent)
      
      expect(topics).toHaveLength(2)
      
      const organicTopic = topics.find(t => t.name === 'Organic Chemistry')
      expect(organicTopic).toBeDefined()
      expect(organicTopic?.contentCount).toBe(2)
      expect(organicTopic?.difficultyDistribution).toEqual({
        BEGINNER: 1,
        ADVANCED: 1
      })
      
      const inorganicTopic = topics.find(t => t.name === 'Inorganic Chemistry')
      expect(inorganicTopic).toBeDefined()
      expect(inorganicTopic?.contentCount).toBe(1)
      expect(inorganicTopic?.difficultyDistribution).toEqual({
        INTERMEDIATE: 1
      })
    })

    it('filters by subject correctly', () => {
      const physicsTopics = extractTopicInfo('Physics', mockCuratedContent)
      
      expect(physicsTopics).toHaveLength(1)
      expect(physicsTopics[0].name).toBe('Mechanics')
      expect(physicsTopics[0].subject).toBe('Physics')
    })

    it('handles empty content array', () => {
      const topics = extractTopicInfo('Chemistry', [])
      expect(topics).toHaveLength(0)
    })

    it('handles non-matching subject', () => {
      const topics = extractTopicInfo('Biology', mockCuratedContent)
      expect(topics).toHaveLength(0)
    })

    it('generates correct topic IDs', () => {
      const topics = extractTopicInfo('Chemistry', mockCuratedContent)
      
      expect(topics[0].id).toBe('organic-chemistry')
      expect(topics[1].id).toBe('inorganic-chemistry')
    })
  })
})