'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AlertCircle, CheckCircle2, X, Check, BookOpen } from 'lucide-react'
import type { 
  MultiTopicSelectorProps,
  TopicInfo,
  DifficultyLevel
} from '@/types/topic-refinement'

// Topic combination validation rules
const CONFLICTING_TOPICS = [
  ['Organic Chemistry', 'Inorganic Chemistry'], // Different chemistry branches
  ['Classical Physics', 'Quantum Physics'], // Different physics approaches
  ['Beginner Math', 'Advanced Calculus'] // Different difficulty levels
]

const COMPLEMENTARY_TOPICS = [
  ['JavaScript Fundamentals', 'React Basics'],
  ['Database Design', 'SQL Queries'],
  ['Organic Chemistry', 'Chemical Reactions']
]

export function MultiTopicSelector({
  availableTopics,
  selectedTopics,
  onSelectionChange,
  showRecommendations = true
}: MultiTopicSelectorProps) {
  const [validationWarnings, setValidationWarnings] = useState<string[]>([])
  const [recommendedTopics, setRecommendedTopics] = useState<string[]>([])

  // Validate topic combinations and generate warnings/recommendations
  useEffect(() => {
    const warnings: string[] = []
    const recommended: string[] = []

    if (selectedTopics.length > 0) {
      // Check for conflicting topics
      CONFLICTING_TOPICS.forEach(conflictGroup => {
        const selectedInGroup = selectedTopics.filter(topic => 
          conflictGroup.some(conflictTopic => 
            topic.toLowerCase().includes(conflictTopic.toLowerCase())
          )
        )
        if (selectedInGroup.length > 1) {
          warnings.push(`Conflicting topics detected: ${selectedInGroup.join(', ')}. Consider focusing on one approach.`)
        }
      })

      // Check for unbalanced difficulty levels
      const selectedTopicInfo = availableTopics.filter(t => selectedTopics.includes(t.name))
      const difficultyLevels = selectedTopicInfo.reduce((acc, topic) => {
        Object.keys(topic.difficultyDistribution).forEach(level => {
          if (topic.difficultyDistribution[level as DifficultyLevel] > 0) {
            acc.add(level)
          }
        })
        return acc
      }, new Set<string>())

      if (difficultyLevels.size > 2) {
        warnings.push('Topics span multiple difficulty levels. Consider focusing on similar difficulty for better exam coherence.')
      }

      // Recommend complementary topics
      if (showRecommendations) {
        COMPLEMENTARY_TOPICS.forEach(compGroup => {
          const hasTopicInGroup = selectedTopics.some(topic =>
            compGroup.some(compTopic => 
              topic.toLowerCase().includes(compTopic.toLowerCase())
            )
          )
          if (hasTopicInGroup) {
            compGroup.forEach(compTopic => {
              const matchingTopic = availableTopics.find(t => 
                t.name.toLowerCase().includes(compTopic.toLowerCase()) &&
                !selectedTopics.includes(t.name)
              )
              if (matchingTopic && !recommended.includes(matchingTopic.name)) {
                recommended.push(matchingTopic.name)
              }
            })
          }
        })
      }
    }

    setValidationWarnings(warnings)
    setRecommendedTopics(recommended.slice(0, 3)) // Limit recommendations
  }, [selectedTopics, availableTopics, showRecommendations])

  const handleTopicToggle = (topicName: string) => {
    const newSelection = selectedTopics.includes(topicName)
      ? selectedTopics.filter(t => t !== topicName)
      : [...selectedTopics, topicName]
    
    onSelectionChange(newSelection)
  }

  const handleSelectAll = () => {
    onSelectionChange(availableTopics.map(t => t.name))
  }

  const handleClearAll = () => {
    onSelectionChange([])
  }

  const handleSelectRecommended = (topicName: string) => {
    if (!selectedTopics.includes(topicName)) {
      onSelectionChange([...selectedTopics, topicName])
    }
  }

  const getDifficultyBadgeVariant = (level: string) => {
    switch (level) {
      case 'BEGINNER': return 'secondary' as const
      case 'INTERMEDIATE': return 'default' as const
      case 'ADVANCED': return 'destructive' as const
      default: return 'outline' as const
    }
  }

  const getContentCountColor = (count: number) => {
    if (count >= 20) return 'text-green-600'
    if (count >= 10) return 'text-yellow-600'
    return 'text-red-600'
  }

  return (
    <div className="space-y-6">
      {/* Header with bulk actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <BookOpen className="h-5 w-5" />
          <h2 className="text-xl font-semibold">Select Topics</h2>
          <Badge variant="outline">
            {selectedTopics.length} of {availableTopics.length}
          </Badge>
        </div>
        <div className="flex space-x-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleClearAll}
            disabled={selectedTopics.length === 0}
          >
            <X className="h-4 w-4 mr-1" />
            Clear All
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleSelectAll}
            disabled={selectedTopics.length === availableTopics.length}
          >
            <Check className="h-4 w-4 mr-1" />
            Select All
          </Button>
        </div>
      </div>

      {/* Validation Warnings */}
      {validationWarnings.length > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center space-x-2 text-yellow-800">
              <AlertCircle className="h-4 w-4" />
              <span>Selection Warnings</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {validationWarnings.map((warning, index) => (
                <li key={index} className="text-sm text-yellow-700 flex items-start space-x-2">
                  <span className="text-yellow-600 mt-1">•</span>
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Topic Selection Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {availableTopics.map((topic) => {
          const isSelected = selectedTopics.includes(topic.name)
          
          return (
            <Card 
              key={topic.id}
              className={`transition-all cursor-pointer ${
                isSelected 
                  ? 'border-blue-500 bg-blue-50/50 shadow-md' 
                  : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'
              }`}
              onClick={() => handleTopicToggle(topic.name)}
            >
              <CardContent className="p-4">
                <div className="flex items-start space-x-3">
                  <Checkbox 
                    checked={isSelected}
                    onChange={() => {}} // Controlled by card click
                    className="mt-1"
                  />
                  <div className="flex-1 space-y-2">
                    <div>
                      <h3 className="font-medium text-sm leading-tight">{topic.name}</h3>
                      <p className={`text-xs mt-1 ${getContentCountColor(topic.contentCount)}`}>
                        {topic.contentCount} content items available
                      </p>
                    </div>
                    
                    {/* Difficulty Distribution */}
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(topic.difficultyDistribution).map(([level, count]) => (
                        count > 0 && (
                          <Badge 
                            key={level}
                            variant={getDifficultyBadgeVariant(level)}
                            className="text-xs px-1 py-0"
                          >
                            {level.charAt(0)}{count}
                          </Badge>
                        )
                      ))}
                    </div>

                    {/* Content Quality Indicator */}
                    {topic.contentCount >= 15 && (
                      <div className="flex items-center space-x-1">
                        <CheckCircle2 className="h-3 w-3 text-green-500" />
                        <span className="text-xs text-green-600">Rich content</span>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Recommendations */}
      {showRecommendations && recommendedTopics.length > 0 && selectedTopics.length > 0 && (
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center space-x-2 text-green-800">
              <CheckCircle2 className="h-4 w-4" />
              <span>Recommended Additions</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-green-700 mb-3">
              Based on your selection, these topics would complement your study focus:
            </p>
            <div className="flex flex-wrap gap-2">
              {recommendedTopics.map((topicName) => {
                const topicInfo = availableTopics.find(t => t.name === topicName)
                if (!topicInfo) return null

                return (
                  <Button
                    key={topicName}
                    variant="outline"
                    size="sm"
                    className="h-auto py-2 px-3 text-left"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleSelectRecommended(topicName)
                    }}
                  >
                    <div>
                      <div className="font-medium text-sm">{topicName}</div>
                      <div className="text-xs text-gray-500">
                        {topicInfo.contentCount} items
                      </div>
                    </div>
                  </Button>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Selection Summary */}
      {selectedTopics.length > 0 && (
        <Card className="border-blue-200 bg-blue-50/30">
          <CardContent className="p-4">
            <h3 className="font-semibold text-sm mb-2">Selected Topics Summary</h3>
            <div className="flex flex-wrap gap-2">
              {selectedTopics.map((topicName) => (
                <Badge 
                  key={topicName}
                  variant="default"
                  className="cursor-pointer hover:bg-red-500 transition-colors"
                  onClick={() => handleTopicToggle(topicName)}
                >
                  {topicName} ×
                </Badge>
              ))}
            </div>
            <p className="text-xs text-blue-600 mt-2">
              Click any selected topic to remove it from your selection.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}