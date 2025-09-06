'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Loader2, ArrowLeft, ArrowRight } from 'lucide-react'
import { MultiTopicSelector } from '@/components/browse/MultiTopicSelector'
import { PopularCombinations } from '@/components/browse/PopularCombinations'
import { SelectedTopicsSummary } from '@/components/browse/SelectedTopicsSummary'
import { useTopicSelectionStore } from '@/stores/topic-selection-store'
import { trpc } from '@/lib/trpc/client'
import type { TopicInfo, TopicSelection } from '@/types/topic-refinement'

export default function TopicRefinementPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const subject = decodeURIComponent(params.subject as string)
  const returnUrl = searchParams.get('return') || '/browse'
  
  const {
    selectedTopics,
    subjectAnalysis,
    recommendations,
    popularCombinations,
    currentStep,
    setOriginalSubject,
    setSubjectAnalysis,
    setRecommendations,
    setPopularCombinations,
    setSelectedTopics,
    selectTopicsByNames,
    setCurrentStep,
    resetStore,
    getSelectedTopicNames
  } = useTopicSelectionStore()

  // Fetch topic refinement data
  const { data: refinementData, isLoading, error } = trpc.content.getTopicRefinement.useQuery(
    { subject },
    { 
      enabled: Boolean(subject),
      refetchOnWindowFocus: false
    }
  )

  // Initialize store with subject
  useEffect(() => {
    if (subject) {
      setOriginalSubject(subject)
      setCurrentStep('subject-analysis')
    }
    
    // Cleanup on unmount
    return () => {
      // Don't reset store immediately to allow navigation back
    }
  }, [subject, setOriginalSubject, setCurrentStep])

  // Update store with fetched data
  useEffect(() => {
    if (refinementData) {
      setSubjectAnalysis(refinementData.analysis)
      setRecommendations(refinementData.recommendations)
      setPopularCombinations(refinementData.popularCombinations)
      
      if (currentStep === 'subject-analysis') {
        setCurrentStep('topic-selection')
      }
    }
  }, [refinementData, setSubjectAnalysis, setRecommendations, setPopularCombinations, currentStep, setCurrentStep])

  const handleTopicSelectionChange = (topicNames: string[]) => {
    const topicSelections: TopicSelection[] = topicNames.map(name => {
      const existing = selectedTopics.find(t => t.topic === name)
      if (existing) return existing
      
      return {
        id: name.toLowerCase().replace(/\s+/g, '-'),
        subject: subject,
        topic: name,
        selected: true
      }
    })
    
    setSelectedTopics(topicSelections)
  }

  const handleSelectCombination = (topicNames: string[]) => {
    selectTopicsByNames(topicNames)
  }

  const handleProceedToPreview = () => {
    if (selectedTopics.length > 0) {
      setCurrentStep('preview')
    }
  }

  const handleBackToSelection = () => {
    setCurrentStep('topic-selection')
  }

  const handleProceedToExam = () => {
    // Navigate to exam generation with selected topics
    const selectedTopicNames = getSelectedTopicNames()
    const queryParams = new URLSearchParams({
      subject,
      topics: selectedTopicNames.join(','),
      source: 'refinement'
    })
    
    router.push(`/exams/generate?${queryParams.toString()}`)
  }

  const handleSkipRefinement = () => {
    // Proceed with general subject
    const queryParams = new URLSearchParams({
      subject,
      source: 'general'
    })
    
    router.push(`/exams/generate?${queryParams.toString()}`)
  }

  const handleCancel = () => {
    resetStore()
    router.push(returnUrl)
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <Card>
            <CardContent className="p-8">
              <div className="flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin mr-3" />
                <span className="text-lg">Analyzing available topics for "{subject}"...</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-8 text-center">
              <h2 className="text-xl font-semibold text-red-800 mb-4">
                Unable to Analyze Topics
              </h2>
              <p className="text-red-700 mb-6">
                We couldn't analyze available topics for "{subject}". This might be because 
                there's no curated content available for this subject yet.
              </p>
              <div className="flex justify-center space-x-4">
                <Button variant="outline" onClick={handleCancel}>
                  Go Back
                </Button>
                <Button onClick={handleSkipRefinement}>
                  Proceed with General Subject
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  const availableTopics: TopicInfo[] = subjectAnalysis?.availableTopics || []
  const selectedTopicNames = getSelectedTopicNames()

  // Create combined preview for summary
  const combinedPreview = {
    totalItems: availableTopics
      .filter(topic => selectedTopicNames.includes(topic.name))
      .reduce((sum, topic) => sum + topic.contentCount, 0),
    estimatedQuestions: Math.max(
      Math.floor(availableTopics
        .filter(topic => selectedTopicNames.includes(topic.name))
        .reduce((sum, topic) => sum + topic.contentCount, 0) / 3), 
      5
    ),
    difficultyBreakdown: availableTopics
      .filter(topic => selectedTopicNames.includes(topic.name))
      .reduce((acc, topic) => {
        Object.entries(topic.difficultyDistribution).forEach(([level, count]) => {
          acc[level as keyof typeof acc] = (acc[level as keyof typeof acc] || 0) + count
        })
        return acc
      }, {} as Record<string, number>),
    sampleTitles: selectedTopics.slice(0, 5).map(t => `Sample content for ${t.topic}`)
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Refine Your Topic Selection
              </h1>
              <p className="text-lg text-gray-600">
                Subject: <span className="font-semibold">{subject}</span>
              </p>
            </div>
            <Button variant="ghost" onClick={handleCancel}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Cancel
            </Button>
          </div>

          {/* Progress indicator */}
          <div className="mt-6">
            <div className="flex items-center space-x-4">
              <div className={`flex items-center space-x-2 ${
                currentStep === 'topic-selection' || currentStep === 'preview' ? 'text-blue-600' : 'text-gray-400'
              }`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  currentStep === 'topic-selection' || currentStep === 'preview' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
                }`}>
                  1
                </div>
                <span className="text-sm font-medium">Select Topics</span>
              </div>
              <div className={`w-8 h-0.5 ${
                currentStep === 'preview' ? 'bg-blue-600' : 'bg-gray-200'
              }`} />
              <div className={`flex items-center space-x-2 ${
                currentStep === 'preview' ? 'text-blue-600' : 'text-gray-400'
              }`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  currentStep === 'preview' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
                }`}>
                  2
                </div>
                <span className="text-sm font-medium">Review & Confirm</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content based on current step */}
        {currentStep === 'topic-selection' && (
          <div className="space-y-8">
            {/* Subject Analysis Summary */}
            {subjectAnalysis && (
              <Card className="border-blue-200 bg-blue-50/50">
                <CardContent className="p-6">
                  <h3 className="text-lg font-semibold mb-3">Analysis Results</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">Specificity:</span>
                      <span className="ml-2 font-medium">{subjectAnalysis.specificity}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Available Topics:</span>
                      <span className="ml-2 font-medium">{availableTopics.length}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Refinement:</span>
                      <span className={`ml-2 font-medium ${
                        subjectAnalysis.recommendedRefinement ? 'text-orange-600' : 'text-green-600'
                      }`}>
                        {subjectAnalysis.recommendedRefinement ? 'Recommended' : 'Optional'}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Topic Selection */}
            <MultiTopicSelector
              availableTopics={availableTopics}
              selectedTopics={selectedTopicNames}
              onSelectionChange={handleTopicSelectionChange}
              showRecommendations={true}
            />

            {/* Popular Combinations and Recommendations */}
            <PopularCombinations
              combinations={popularCombinations}
              recommendations={recommendations}
              onSelectCombination={handleSelectCombination}
              selectedTopics={selectedTopicNames}
            />

            {/* Action Buttons */}
            <div className="flex justify-between items-center pt-6 border-t">
              <Button variant="ghost" onClick={handleSkipRefinement}>
                Skip - Use General Subject
              </Button>
              <div className="flex space-x-3">
                <Button variant="outline" onClick={handleCancel}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleProceedToPreview}
                  disabled={selectedTopics.length === 0}
                >
                  Review Selection ({selectedTopics.length})
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {currentStep === 'preview' && (
          <div className="space-y-8">
            <SelectedTopicsSummary
              selectedTopics={selectedTopics}
              combinedPreview={combinedPreview}
              onEdit={handleBackToSelection}
              onProceed={handleProceedToExam}
            />
          </div>
        )}
      </div>
    </div>
  )
}