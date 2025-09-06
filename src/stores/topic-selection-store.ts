'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  TopicRefinementState,
  SubjectAnalysis,
  TopicSelection,
  TopicRecommendation,
  PopularCombination
} from '@/types/topic-refinement'

interface TopicSelectionStore extends TopicRefinementState {
  // Step management for multi-step refinement process
  currentStep: 'subject-analysis' | 'topic-selection' | 'preview' | 'complete'
  
  // Actions
  setOriginalSubject: (subject: string) => void
  setSubjectAnalysis: (analysis: SubjectAnalysis | null) => void
  setSelectedTopics: (topics: TopicSelection[]) => void
  addSelectedTopic: (topic: TopicSelection) => void
  removeSelectedTopic: (topicId: string) => void
  toggleTopicSelection: (topicName: string, topicData: Partial<TopicSelection>) => void
  setRecommendations: (recommendations: TopicRecommendation[]) => void
  setPopularCombinations: (combinations: PopularCombination[]) => void
  setIsRefining: (isRefining: boolean) => void
  markUnsavedChanges: (hasChanges: boolean) => void
  
  // Bulk operations
  selectTopicsByNames: (topicNames: string[]) => void
  clearAllSelections: () => void
  selectPopularCombination: (combination: PopularCombination) => void
  applyRecommendation: (recommendation: TopicRecommendation) => void
  
  // Session management
  resetStore: () => void
  getSelectedTopicNames: () => string[]
  hasValidSelection: () => boolean
  getSelectionSummary: () => {
    count: number
    subjects: string[]
    topics: string[]
  }
  
  // Step management
  setCurrentStep: (step: TopicSelectionStore['currentStep']) => void
  canProceedToNextStep: () => boolean
  goToNextStep: () => void
  goToPreviousStep: () => void
}

const initialState: TopicRefinementState = {
  originalSubject: '',
  subjectAnalysis: null,
  selectedTopics: [],
  recommendations: [],
  popularCombinations: [],
  isRefining: false,
  hasUnsavedChanges: false
}

export const useTopicSelectionStore = create<TopicSelectionStore>()(
  persist(
    (set, get) => ({
      ...initialState,
      currentStep: 'subject-analysis' as const,

      // Basic setters
      setOriginalSubject: (subject: string) => 
        set({ originalSubject: subject, hasUnsavedChanges: true }),
      
      setSubjectAnalysis: (analysis: SubjectAnalysis | null) => 
        set({ subjectAnalysis: analysis, hasUnsavedChanges: true }),
      
      setSelectedTopics: (topics: TopicSelection[]) => 
        set({ selectedTopics: topics, hasUnsavedChanges: true }),
      
      setRecommendations: (recommendations: TopicRecommendation[]) => 
        set({ recommendations, hasUnsavedChanges: true }),
      
      setPopularCombinations: (combinations: PopularCombination[]) => 
        set({ popularCombinations: combinations, hasUnsavedChanges: true }),
      
      setIsRefining: (isRefining: boolean) => 
        set({ isRefining }),
      
      markUnsavedChanges: (hasChanges: boolean) => 
        set({ hasUnsavedChanges: hasChanges }),

      // Topic selection management
      addSelectedTopic: (topic: TopicSelection) =>
        set((state) => {
          const exists = state.selectedTopics.some(t => t.id === topic.id)
          if (exists) return state
          
          return {
            selectedTopics: [...state.selectedTopics, { ...topic, selected: true }],
            hasUnsavedChanges: true
          }
        }),

      removeSelectedTopic: (topicId: string) =>
        set((state) => ({
          selectedTopics: state.selectedTopics.filter(t => t.id !== topicId),
          hasUnsavedChanges: true
        })),

      toggleTopicSelection: (topicName: string, topicData: Partial<TopicSelection>) =>
        set((state) => {
          const existingIndex = state.selectedTopics.findIndex(t => t.topic === topicName)
          
          if (existingIndex >= 0) {
            // Remove if exists
            return {
              selectedTopics: state.selectedTopics.filter((_, index) => index !== existingIndex),
              hasUnsavedChanges: true
            }
          } else {
            // Add new selection
            const newTopic: TopicSelection = {
              id: topicData.id || topicName.toLowerCase().replace(/\s+/g, '-'),
              subject: topicData.subject || state.originalSubject,
              topic: topicName,
              selected: true,
              contentPreview: topicData.contentPreview
            }
            
            return {
              selectedTopics: [...state.selectedTopics, newTopic],
              hasUnsavedChanges: true
            }
          }
        }),

      // Bulk operations
      selectTopicsByNames: (topicNames: string[]) =>
        set((state) => {
          const newTopics: TopicSelection[] = topicNames.map(name => {
            const existing = state.selectedTopics.find(t => t.topic === name)
            if (existing) return existing
            
            return {
              id: name.toLowerCase().replace(/\s+/g, '-'),
              subject: state.originalSubject,
              topic: name,
              selected: true
            }
          })
          
          // Merge with existing selections, avoiding duplicates
          const mergedTopics = [...state.selectedTopics]
          newTopics.forEach(newTopic => {
            if (!mergedTopics.some(t => t.topic === newTopic.topic)) {
              mergedTopics.push(newTopic)
            }
          })
          
          return {
            selectedTopics: mergedTopics,
            hasUnsavedChanges: true
          }
        }),

      clearAllSelections: () =>
        set({ selectedTopics: [], hasUnsavedChanges: true }),

      selectPopularCombination: (combination: PopularCombination) => {
        const { selectTopicsByNames } = get()
        selectTopicsByNames(combination.topics)
      },

      applyRecommendation: (recommendation: TopicRecommendation) => {
        const { selectTopicsByNames } = get()
        selectTopicsByNames(recommendation.topics)
      },

      // Utility functions
      getSelectedTopicNames: () => 
        get().selectedTopics.map(t => t.topic),

      hasValidSelection: () => 
        get().selectedTopics.length > 0,

      getSelectionSummary: () => {
        const state = get()
        const subjects = Array.from(new Set(state.selectedTopics.map(t => t.subject)))
        const topics = state.selectedTopics.map(t => t.topic)
        
        return {
          count: state.selectedTopics.length,
          subjects,
          topics
        }
      },

      // Step management
      setCurrentStep: (step: TopicSelectionStore['currentStep']) =>
        set({ currentStep: step }),

      canProceedToNextStep: () => {
        const state = get()
        switch (state.currentStep) {
          case 'subject-analysis':
            return Boolean(state.subjectAnalysis)
          case 'topic-selection':
            return state.selectedTopics.length > 0
          case 'preview':
            return true
          case 'complete':
            return false
          default:
            return false
        }
      },

      goToNextStep: () => {
        const state = get()
        if (!state.canProceedToNextStep()) return
        
        switch (state.currentStep) {
          case 'subject-analysis':
            set({ currentStep: 'topic-selection' })
            break
          case 'topic-selection':
            set({ currentStep: 'preview' })
            break
          case 'preview':
            set({ currentStep: 'complete' })
            break
        }
      },

      goToPreviousStep: () => {
        const state = get()
        switch (state.currentStep) {
          case 'topic-selection':
            set({ currentStep: 'subject-analysis' })
            break
          case 'preview':
            set({ currentStep: 'topic-selection' })
            break
          case 'complete':
            set({ currentStep: 'preview' })
            break
        }
      },

      // Reset store
      resetStore: () =>
        set({
          ...initialState,
          currentStep: 'subject-analysis'
        })
    }),
    {
      name: 'topic-selection-store',
      storage: createJSONStorage(() => {
        // Use sessionStorage for temporary state that shouldn't persist across browser sessions
        if (typeof window !== 'undefined') {
          return window.sessionStorage
        }
        // Fallback for server-side rendering
        return {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {}
        }
      }),
      
      // Only persist essential data to avoid storage bloat
      partialize: (state) => ({
        originalSubject: state.originalSubject,
        selectedTopics: state.selectedTopics,
        subjectAnalysis: state.subjectAnalysis,
        currentStep: state.currentStep,
        hasUnsavedChanges: state.hasUnsavedChanges
      }),
      
      // Skip hydration on server-side
      skipHydration: true
    }
  )
)

// Hook for safely using the store in React components
export const useTopicSelectionStoreWithHydration = () => {
  const store = useTopicSelectionStore()
  
  // Ensure hydration has occurred before using the store
  if (typeof window !== 'undefined' && !useTopicSelectionStore.persist.hasHydrated()) {
    useTopicSelectionStore.persist.rehydrate()
  }
  
  return store
}

// Utility hook for checking if user has unsaved changes (useful for navigation guards)
export const useUnsavedChangesWarning = () => {
  const hasUnsavedChanges = useTopicSelectionStore(state => state.hasUnsavedChanges)
  
  // This could be extended to show browser warnings when navigating away
  return {
    hasUnsavedChanges,
    warnBeforeUnload: hasUnsavedChanges
  }
}