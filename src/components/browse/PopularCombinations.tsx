'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TrendingUp, Users, Star, BarChart3 } from 'lucide-react'
import type { 
  PopularCombination,
  TopicRecommendation 
} from '@/types/topic-refinement'

interface PopularCombinationsProps {
  combinations: PopularCombination[]
  recommendations: TopicRecommendation[]
  onSelectCombination: (topics: string[]) => void
  selectedTopics?: string[]
}

// Course sequence data (simulated - would come from analytics in production)
const COURSE_SEQUENCES = [
  {
    sequence: ['JavaScript Fundamentals', 'ES6 Features', 'React Basics', 'React Advanced'],
    title: 'Frontend Development Path',
    description: 'Progressive learning path for web development'
  },
  {
    sequence: ['Organic Chemistry Basics', 'Functional Groups', 'Reaction Mechanisms', 'Synthesis'],
    title: 'Organic Chemistry Mastery',
    description: 'Build foundational to advanced organic chemistry knowledge'
  },
  {
    sequence: ['Algebra Fundamentals', 'Functions', 'Calculus I', 'Calculus II'],
    title: 'Mathematics Progression',
    description: 'Step-by-step mathematical concept building'
  }
]

export function PopularCombinations({
  combinations,
  recommendations,
  onSelectCombination,
  selectedTopics = []
}: PopularCombinationsProps) {
  const getRecommendationIcon = (reason: TopicRecommendation['reason']) => {
    switch (reason) {
      case 'POPULAR_COMBINATION':
        return <TrendingUp className="h-4 w-4" />
      case 'COURSE_SEQUENCE':
        return <BarChart3 className="h-4 w-4" />
      case 'DIFFICULTY_PROGRESSION':
        return <Star className="h-4 w-4" />
      case 'CONTENT_SIMILARITY':
        return <Users className="h-4 w-4" />
      default:
        return <Users className="h-4 w-4" />
    }
  }

  const getRecommendationColor = (reason: TopicRecommendation['reason']) => {
    switch (reason) {
      case 'POPULAR_COMBINATION':
        return 'text-blue-600'
      case 'COURSE_SEQUENCE':
        return 'text-purple-600'
      case 'DIFFICULTY_PROGRESSION':
        return 'text-orange-600'
      case 'CONTENT_SIMILARITY':
        return 'text-green-600'
      default:
        return 'text-gray-600'
    }
  }

  const getConfidenceBadgeVariant = (confidence: number) => {
    if (confidence >= 0.8) return 'default'
    if (confidence >= 0.6) return 'secondary'
    return 'outline'
  }

  // Filter relevant course sequences based on available combinations/recommendations
  const relevantSequences = COURSE_SEQUENCES.filter(sequence => {
    const allTopics = [...combinations.flatMap(c => c.topics), ...recommendations.flatMap(r => r.topics)]
    return sequence.sequence.some(topic => 
      allTopics.some(availableTopic => 
        availableTopic.toLowerCase().includes(topic.toLowerCase()) ||
        topic.toLowerCase().includes(availableTopic.toLowerCase())
      )
    )
  })

  return (
    <div className="space-y-6">
      {/* Popular Combinations */}
      {combinations.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
            <TrendingUp className="h-5 w-5 text-blue-600" />
            <span>Popular Topic Combinations</span>
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {combinations.map((combo, index) => (
              <Card key={index} className="border-blue-200 hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <Users className="h-4 w-4 text-blue-600" />
                        <Badge variant="secondary" className="text-xs">
                          {combo.frequency}% of students
                        </Badge>
                        {combo.averageScore && (
                          <Badge variant="outline" className="text-xs">
                            Avg: {Math.round(combo.averageScore)}%
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {combo.topics.map((topic, idx) => (
                          <Badge 
                            key={idx} 
                            variant={selectedTopics.includes(topic) ? "default" : "outline"} 
                            className="text-xs"
                          >
                            {topic}
                            {selectedTopics.includes(topic) && <span className="ml-1">✓</span>}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-sm text-gray-600">{combo.description}</p>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => onSelectCombination(combo.topics)}
                      disabled={combo.topics.every(topic => selectedTopics.includes(topic))}
                    >
                      {combo.topics.every(topic => selectedTopics.includes(topic)) ? 'Selected' : 'Select'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* AI Recommendations */}
      {recommendations.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
            <Star className="h-5 w-5 text-orange-600" />
            <span>Personalized Recommendations</span>
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {recommendations.map((rec, index) => (
              <Card key={index} className="border-orange-200 bg-orange-50/30 hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <span className={getRecommendationColor(rec.reason)}>
                          {getRecommendationIcon(rec.reason)}
                        </span>
                        <Badge 
                          variant={getConfidenceBadgeVariant(rec.confidence)} 
                          className="text-xs"
                        >
                          {Math.round(rec.confidence * 100)}% match
                        </Badge>
                        <Badge variant="outline" className="text-xs capitalize">
                          {rec.reason.replace('_', ' ').toLowerCase()}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {rec.topics.map((topic, idx) => (
                          <Badge 
                            key={idx} 
                            variant={selectedTopics.includes(topic) ? "default" : "secondary"} 
                            className="text-xs"
                          >
                            {topic}
                            {selectedTopics.includes(topic) && <span className="ml-1">✓</span>}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-sm text-gray-700">{rec.description}</p>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => onSelectCombination(rec.topics)}
                      disabled={rec.topics.every(topic => selectedTopics.includes(topic))}
                    >
                      {rec.topics.every(topic => selectedTopics.includes(topic)) ? 'Applied' : 'Apply'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Course Sequences */}
      {relevantSequences.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
            <BarChart3 className="h-5 w-5 text-purple-600" />
            <span>Suggested Learning Paths</span>
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {relevantSequences.map((sequence, index) => (
              <Card key={index} className="border-purple-200 bg-purple-50/30">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center space-x-2">
                    <BarChart3 className="h-4 w-4 text-purple-600" />
                    <span>{sequence.title}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-600 mb-3">{sequence.description}</p>
                  
                  {/* Progressive sequence display */}
                  <div className="flex items-center space-x-2 mb-3">
                    {sequence.sequence.map((topic, idx) => (
                      <div key={idx} className="flex items-center">
                        <Badge 
                          variant={selectedTopics.some(st => st.toLowerCase().includes(topic.toLowerCase())) ? "default" : "outline"}
                          className="text-xs whitespace-nowrap"
                        >
                          {topic}
                        </Badge>
                        {idx < sequence.sequence.length - 1 && (
                          <div className="mx-2 text-gray-400">→</div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center">
                    <div className="text-xs text-gray-500">
                      {sequence.sequence.filter(topic => 
                        selectedTopics.some(st => st.toLowerCase().includes(topic.toLowerCase()))
                      ).length} of {sequence.sequence.length} topics selected
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => {
                        // Select topics from the sequence that are available
                        const availableTopicsInSequence = sequence.sequence.filter(topic =>
                          combinations.some(combo => 
                            combo.topics.some(ct => 
                              ct.toLowerCase().includes(topic.toLowerCase()) ||
                              topic.toLowerCase().includes(ct.toLowerCase())
                            )
                          ) || recommendations.some(rec =>
                            rec.topics.some(rt =>
                              rt.toLowerCase().includes(topic.toLowerCase()) ||
                              topic.toLowerCase().includes(rt.toLowerCase())
                            )
                          )
                        )
                        onSelectCombination(availableTopicsInSequence)
                      }}
                    >
                      Follow Path
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {combinations.length === 0 && recommendations.length === 0 && (
        <Card className="border-gray-200">
          <CardContent className="p-8 text-center">
            <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-600 mb-2">
              No Recommendations Available
            </h3>
            <p className="text-sm text-gray-500">
              Recommendations will appear as you select topics or when analytics data is available.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}