'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Loader2, BookOpen, Users, TrendingUp } from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import type { 
  TopicRefinementModalProps,
  SubjectAnalysis,
  TopicRecommendation,
  PopularCombination
} from '@/types/topic-refinement'

export function TopicRefinementModal({ 
  isOpen, 
  onClose, 
  subject, 
  onTopicsSelected 
}: TopicRefinementModalProps) {
  const [selectedTopics, setSelectedTopics] = useState<string[]>([])
  const [showRecommendations, setShowRecommendations] = useState(false)

  // Fetch topic refinement data
  const { data: refinementData, isLoading } = trpc.content.getTopicRefinement.useQuery(
    { subject },
    { 
      enabled: isOpen && Boolean(subject),
      refetchOnWindowFocus: false
    }
  )

  // Fetch dynamic recommendations based on selection
  const { data: dynamicRecommendations } = trpc.content.getTopicRecommendations.useQuery(
    { subject, selectedTopics },
    {
      enabled: isOpen && Boolean(subject) && showRecommendations,
      refetchOnWindowFocus: false
    }
  )

  useEffect(() => {
    if (isOpen) {
      setSelectedTopics([])
      setShowRecommendations(false)
    }
  }, [isOpen])

  const handleTopicToggle = (topicName: string) => {
    setSelectedTopics(prev => {
      const isSelected = prev.includes(topicName)
      const newSelection = isSelected 
        ? prev.filter(t => t !== topicName)
        : [...prev, topicName]
      
      // Show recommendations after first selection
      if (newSelection.length > 0 && !showRecommendations) {
        setShowRecommendations(true)
      }
      
      return newSelection
    })
  }

  const handleProceed = () => {
    if (selectedTopics.length > 0) {
      onTopicsSelected(selectedTopics)
      onClose()
    }
  }

  const handleSkipRefinement = () => {
    onTopicsSelected([])
    onClose()
  }

  if (isLoading) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl">
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-8 w-8 animate-spin mr-3" />
            <span>Analyzing available topics...</span>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  const analysis = refinementData?.analysis
  const recommendations = refinementData?.recommendations || []
  const popularCombinations = refinementData?.popularCombinations || []

  if (!analysis) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Topic Analysis Unavailable</DialogTitle>
            <DialogDescription>
              Unable to analyze topics for "{subject}". Would you like to proceed with the general subject?
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end space-x-3 mt-6">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSkipRefinement}>Proceed with General Subject</Button>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <BookOpen className="h-5 w-5" />
            <span>Refine Your Topic Selection</span>
          </DialogTitle>
          <DialogDescription>
            We found {analysis.availableTopics.length} specific topics for "{subject}". 
            Select topics that match your study focus for a more targeted exam.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Subject Analysis Summary */}
          <Card className="border-blue-200 bg-blue-50/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center space-x-2">
                <span>Subject Analysis</span>
                <Badge variant={analysis.recommendedRefinement ? "destructive" : "secondary"}>
                  {analysis.specificity}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {analysis.recommendedRefinement ? (
                <p className="text-sm text-gray-600">
                  <strong>Recommendation:</strong> This subject appears general and would benefit from topic selection 
                  to create more focused, relevant exam questions.
                </p>
              ) : (
                <p className="text-sm text-gray-600">
                  This subject appears specific enough, but you can still narrow it down further if desired.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Available Topics Grid */}
          <div>
            <h3 className="text-lg font-semibold mb-3 flex items-center space-x-2">
              <span>Available Topics</span>
              <Badge variant="outline">{analysis.availableTopics.length} topics</Badge>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.availableTopics.map((topic) => (
                <Card 
                  key={topic.id}
                  className={`cursor-pointer transition-all border-2 ${
                    selectedTopics.includes(topic.name)
                      ? 'border-blue-500 bg-blue-50/50 shadow-md'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50/50'
                  }`}
                  onClick={() => handleTopicToggle(topic.name)}
                >
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <h4 className="font-medium text-sm">{topic.name}</h4>
                        <p className="text-xs text-gray-500 mt-1">
                          {topic.contentCount} content items
                        </p>
                      </div>
                      <div className="flex flex-col items-end space-y-1">
                        {/* Difficulty distribution badges */}
                        <div className="flex space-x-1">
                          {Object.entries(topic.difficultyDistribution).map(([level, count]) => (
                            count > 0 && (
                              <Badge 
                                key={level} 
                                variant={level === 'BEGINNER' ? 'secondary' : level === 'INTERMEDIATE' ? 'default' : 'destructive'}
                                className="text-xs px-1 py-0"
                              >
                                {level.charAt(0)}{count}
                              </Badge>
                            )
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Popular Combinations */}
          {popularCombinations.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-3 flex items-center space-x-2">
                <TrendingUp className="h-4 w-4" />
                <span>Popular Combinations</span>
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {popularCombinations.map((combo, index) => (
                  <Card key={index} className="border-gray-200">
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex flex-wrap gap-1 mb-1">
                            {combo.topics.map((topic, idx) => (
                              <Badge key={idx} variant="outline" className="text-xs">
                                {topic}
                              </Badge>
                            ))}
                          </div>
                          <p className="text-xs text-gray-500">{combo.description}</p>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Badge variant="secondary" className="text-xs">
                            {combo.frequency}% choose this
                          </Badge>
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => setSelectedTopics(combo.topics)}
                          >
                            Select
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Dynamic Recommendations */}
          {showRecommendations && dynamicRecommendations?.recommendations && dynamicRecommendations.recommendations.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-3 flex items-center space-x-2">
                <Users className="h-4 w-4" />
                <span>Recommended for You</span>
              </h3>
              <div className="space-y-2">
                {dynamicRecommendations.recommendations.map((rec, index) => (
                  <Card key={index} className="border-green-200 bg-green-50/30">
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex flex-wrap gap-1 mb-1">
                            {rec.topics.map((topic, idx) => (
                              <Badge key={idx} variant="default" className="text-xs">
                                {topic}
                              </Badge>
                            ))}
                          </div>
                          <p className="text-xs text-gray-600">{rec.description}</p>
                          <p className="text-xs text-green-600 mt-1">
                            {Math.round(rec.confidence * 100)}% confidence
                          </p>
                        </div>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => setSelectedTopics(prev => [
                            ...prev,
                            ...rec.topics.filter(t => !prev.includes(t))
                          ])}
                        >
                          Add All
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Selection Summary */}
          {selectedTopics.length > 0 && (
            <Card className="border-blue-200 bg-blue-50/30">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Your Selection</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2 mb-3">
                  {selectedTopics.map((topic) => (
                    <Badge 
                      key={topic} 
                      variant="default" 
                      className="cursor-pointer hover:bg-red-500"
                      onClick={() => handleTopicToggle(topic)}
                    >
                      {topic} ×
                    </Badge>
                  ))}
                </div>
                <p className="text-sm text-gray-600">
                  {selectedTopics.length} topic{selectedTopics.length !== 1 ? 's' : ''} selected. 
                  Click topics above to remove them.
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex justify-between items-center pt-4 border-t">
          <Button variant="ghost" onClick={handleSkipRefinement}>
            Skip - Use General Subject
          </Button>
          <div className="flex space-x-3">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button 
              onClick={handleProceed}
              disabled={selectedTopics.length === 0}
            >
              Generate Exam ({selectedTopics.length} topic{selectedTopics.length !== 1 ? 's' : ''})
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}