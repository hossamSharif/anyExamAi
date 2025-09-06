import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useTopicSelectionStore } from '@/stores/topic-selection-store'
import type { SubjectAnalysis, TopicSelection } from '@/types/topic-refinement'

// Mock sessionStorage for testing
const mockSessionStorage = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn()
}

Object.defineProperty(window, 'sessionStorage', {
  value: mockSessionStorage
})

describe('Topic Selection Store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useTopicSelectionStore.getState().resetStore()
  })

  describe('Initial State', () => {
    it('has correct initial state', () => {
      const state = useTopicSelectionStore.getState()
      
      expect(state.originalSubject).toBe('')
      expect(state.subjectAnalysis).toBe(null)
      expect(state.selectedTopics).toEqual([])
      expect(state.recommendations).toEqual([])
      expect(state.popularCombinations).toEqual([])
      expect(state.isRefining).toBe(false)
      expect(state.hasUnsavedChanges).toBe(false)
      expect(state.currentStep).toBe('subject-analysis')
    })
  })

  describe('Subject Management', () => {
    it('sets original subject correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      
      expect(useTopicSelectionStore.getState().originalSubject).toBe('Chemistry')
      expect(useTopicSelectionStore.getState().hasUnsavedChanges).toBe(true)
    })

    it('sets subject analysis correctly', () => {
      const store = useTopicSelectionStore.getState()
      const mockAnalysis: SubjectAnalysis = {
        subject: 'Chemistry',
        specificity: 'GENERAL',
        specificityScore: 0.3,
        availableTopics: [],
        recommendedRefinement: true
      }
      
      store.setSubjectAnalysis(mockAnalysis)
      
      expect(useTopicSelectionStore.getState().subjectAnalysis).toEqual(mockAnalysis)
      expect(useTopicSelectionStore.getState().hasUnsavedChanges).toBe(true)
    })
  })

  describe('Topic Selection Management', () => {
    const mockTopics: TopicSelection[] = [
      {
        id: 'organic-chemistry',
        subject: 'Chemistry',
        topic: 'Organic Chemistry',
        selected: true
      },
      {
        id: 'inorganic-chemistry',
        subject: 'Chemistry',
        topic: 'Inorganic Chemistry',
        selected: true
      }
    ]

    it('sets selected topics correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setSelectedTopics(mockTopics)
      
      expect(useTopicSelectionStore.getState().selectedTopics).toEqual(mockTopics)
      expect(useTopicSelectionStore.getState().hasUnsavedChanges).toBe(true)
    })

    it('adds topic correctly', () => {
      const store = useTopicSelectionStore.getState()
      const newTopic: TopicSelection = {
        id: 'physical-chemistry',
        subject: 'Chemistry',
        topic: 'Physical Chemistry',
        selected: true
      }
      
      store.addSelectedTopic(newTopic)
      
      const state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(1)
      expect(state.selectedTopics[0]).toEqual(newTopic)
      expect(state.hasUnsavedChanges).toBe(true)
    })

    it('does not add duplicate topics', () => {
      const store = useTopicSelectionStore.getState()
      const topic: TopicSelection = {
        id: 'organic-chemistry',
        subject: 'Chemistry',
        topic: 'Organic Chemistry',
        selected: true
      }
      
      store.addSelectedTopic(topic)
      store.addSelectedTopic(topic) // Try to add same topic again
      
      expect(useTopicSelectionStore.getState().selectedTopics).toHaveLength(1)
    })

    it('removes topic correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setSelectedTopics(mockTopics)
      store.removeSelectedTopic('organic-chemistry')
      
      const state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(1)
      expect(state.selectedTopics[0].id).toBe('inorganic-chemistry')
    })

    it('toggles topic selection correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      
      // Toggle on
      store.toggleTopicSelection('Organic Chemistry', { id: 'organic-chemistry' })
      
      let state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(1)
      expect(state.selectedTopics[0].topic).toBe('Organic Chemistry')
      
      // Toggle off
      store.toggleTopicSelection('Organic Chemistry', {})
      
      state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(0)
    })
  })

  describe('Bulk Operations', () => {
    it('selects topics by names correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry', 'Inorganic Chemistry', 'Physical Chemistry'])
      
      const state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(3)
      expect(state.selectedTopics.map(t => t.topic)).toEqual([
        'Organic Chemistry',
        'Inorganic Chemistry',
        'Physical Chemistry'
      ])
    })

    it('merges with existing selections without duplicates', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry'])
      store.selectTopicsByNames(['Organic Chemistry', 'Inorganic Chemistry'])
      
      const state = useTopicSelectionStore.getState()
      expect(state.selectedTopics).toHaveLength(2)
      expect(state.selectedTopics.map(t => t.topic)).toEqual([
        'Organic Chemistry',
        'Inorganic Chemistry'
      ])
    })

    it('clears all selections correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.selectTopicsByNames(['Organic Chemistry', 'Inorganic Chemistry'])
      store.clearAllSelections()
      
      expect(useTopicSelectionStore.getState().selectedTopics).toHaveLength(0)
    })
  })

  describe('Utility Functions', () => {
    it('gets selected topic names correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry', 'Inorganic Chemistry'])
      
      const names = store.getSelectedTopicNames()
      expect(names).toEqual(['Organic Chemistry', 'Inorganic Chemistry'])
    })

    it('checks for valid selection correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      expect(store.hasValidSelection()).toBe(false)
      
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry'])
      
      expect(store.hasValidSelection()).toBe(true)
    })

    it('generates selection summary correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry', 'Inorganic Chemistry'])
      
      const summary = store.getSelectionSummary()
      expect(summary.count).toBe(2)
      expect(summary.subjects).toEqual(['Chemistry'])
      expect(summary.topics).toEqual(['Organic Chemistry', 'Inorganic Chemistry'])
    })
  })

  describe('Step Management', () => {
    it('sets current step correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      store.setCurrentStep('topic-selection')
      expect(useTopicSelectionStore.getState().currentStep).toBe('topic-selection')
    })

    it('checks if can proceed to next step correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      // Initially on subject-analysis, no analysis set
      expect(store.canProceedToNextStep()).toBe(false)
      
      // Set analysis
      store.setSubjectAnalysis({
        subject: 'Chemistry',
        specificity: 'GENERAL',
        specificityScore: 0.3,
        availableTopics: [],
        recommendedRefinement: true
      })
      
      expect(store.canProceedToNextStep()).toBe(true)
      
      // Move to topic-selection
      store.setCurrentStep('topic-selection')
      expect(store.canProceedToNextStep()).toBe(false) // No topics selected
      
      // Select topics
      store.selectTopicsByNames(['Organic Chemistry'])
      expect(store.canProceedToNextStep()).toBe(true)
    })

    it('navigates steps correctly', () => {
      const store = useTopicSelectionStore.getState()
      
      // Set up valid states
      store.setSubjectAnalysis({
        subject: 'Chemistry',
        specificity: 'GENERAL',
        specificityScore: 0.3,
        availableTopics: [],
        recommendedRefinement: true
      })
      
      // Go to next step
      store.goToNextStep()
      expect(useTopicSelectionStore.getState().currentStep).toBe('topic-selection')
      
      // Go back
      store.goToPreviousStep()
      expect(useTopicSelectionStore.getState().currentStep).toBe('subject-analysis')
    })
  })

  describe('Store Reset', () => {
    it('resets store to initial state', () => {
      const store = useTopicSelectionStore.getState()
      
      // Make some changes
      store.setOriginalSubject('Chemistry')
      store.selectTopicsByNames(['Organic Chemistry'])
      store.setCurrentStep('topic-selection')
      
      // Reset
      store.resetStore()
      
      const state = useTopicSelectionStore.getState()
      expect(state.originalSubject).toBe('')
      expect(state.selectedTopics).toEqual([])
      expect(state.currentStep).toBe('subject-analysis')
      expect(state.hasUnsavedChanges).toBe(false)
    })
  })

  describe('Popular Combinations and Recommendations', () => {
    it('applies popular combination correctly', () => {
      const store = useTopicSelectionStore.getState()
      const combination = {
        topics: ['Organic Chemistry', 'Inorganic Chemistry'],
        frequency: 85,
        description: 'Popular combo'
      }
      
      store.setOriginalSubject('Chemistry')
      store.selectPopularCombination(combination)
      
      const names = store.getSelectedTopicNames()
      expect(names).toEqual(['Organic Chemistry', 'Inorganic Chemistry'])
    })

    it('applies recommendation correctly', () => {
      const store = useTopicSelectionStore.getState()
      const recommendation = {
        topics: ['Physical Chemistry', 'Analytical Chemistry'],
        reason: 'POPULAR_COMBINATION' as const,
        confidence: 0.8,
        description: 'Recommended topics'
      }
      
      store.setOriginalSubject('Chemistry')
      store.applyRecommendation(recommendation)
      
      const names = store.getSelectedTopicNames()
      expect(names).toEqual(['Physical Chemistry', 'Analytical Chemistry'])
    })
  })
})