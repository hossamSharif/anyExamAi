'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { 
  Clock, 
  FileText, 
  BarChart3, 
  Edit3, 
  ArrowRight, 
  AlertTriangle,
  CheckCircle2,
  TrendingUp
} from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import type { 
  SelectedTopicsSummaryProps,
  ContentPreview,
  TopicSelection,
  DifficultyLevel
} from '@/types/topic-refinement'

export function SelectedTopicsSummary({
  selectedTopics,
  combinedPreview,
  onEdit,
  onProceed
}: SelectedTopicsSummaryProps) {
  const [detailedPreview, setDetailedPreview] = useState<any>(null)
  
  // Get detailed content preview for selected topics
  const { data: contentPreview, isLoading } = trpc.content.getContentPreviewForTopics.useQuery(
    { 
      subject: selectedTopics[0]?.subject || '',
      selectedTopics: selectedTopics.map(t => t.topic)
    },
    { 
      enabled: selectedTopics.length > 0,
      refetchOnWindowFocus: false
    }
  )

  useEffect(() => {
    if (contentPreview) {
      setDetailedPreview(contentPreview)
    }
  }, [contentPreview])

  const getDifficultyColor = (level: DifficultyLevel) => {
    switch (level) {
      case 'BEGINNER': return 'text-green-600'
      case 'INTERMEDIATE': return 'text-yellow-600'
      case 'ADVANCED': return 'text-red-600'
      default: return 'text-gray-600'
    }
  }

  const getDifficultyProgress = (breakdown: Record<DifficultyLevel, number>) => {
    const total = Object.values(breakdown).reduce((sum, count) => sum + count, 0)
    if (total === 0) return { beginner: 0, intermediate: 0, advanced: 0 }
    
    return {
      beginner: Math.round(((breakdown.BEGINNER || 0) / total) * 100),
      intermediate: Math.round(((breakdown.INTERMEDIATE || 0) / total) * 100),
      advanced: Math.round(((breakdown.ADVANCED || 0) / total) * 100)
    }
  }

  const getEstimatedDuration = (questionCount: number) => {
    const baseTime = questionCount * 1.5 // 1.5 minutes per question
    const bufferTime = Math.ceil(baseTime * 0.2) // 20% buffer for review
    return Math.ceil(baseTime + bufferTime)
  }

  const getQualityScore = () => {
    if (!combinedPreview) return 0
    
    let score = 0
    
    // Base score from content availability
    if (combinedPreview.totalItems >= 20) score += 30
    else if (combinedPreview.totalItems >= 10) score += 20
    else if (combinedPreview.totalItems >= 5) score += 10
    
    // Question count scoring
    if (combinedPreview.estimatedQuestions >= 20) score += 25
    else if (combinedPreview.estimatedQuestions >= 10) score += 15
    else if (combinedPreview.estimatedQuestions >= 5) score += 10
    
    // Difficulty balance scoring
    const difficultyCount = Object.keys(combinedPreview.difficultyBreakdown).length
    if (difficultyCount >= 3) score += 25
    else if (difficultyCount >= 2) score += 15
    else score += 5
    
    // Topic count scoring
    if (selectedTopics.length >= 3) score += 20
    else if (selectedTopics.length >= 2) score += 15
    else score += 10
    
    return Math.min(score, 100)
  }

  const qualityScore = getQualityScore()
  const difficultyProgress = getDifficultyProgress(combinedPreview?.difficultyBreakdown || {})
  const estimatedDuration = getEstimatedDuration(combinedPreview?.estimatedQuestions || 5)
  
  const getQualityBadge = (score: number) => {
    if (score >= 80) return { variant: 'default' as const, text: 'Excellent', color: 'text-green-600' }
    if (score >= 60) return { variant: 'secondary' as const, text: 'Good', color: 'text-yellow-600' }
    if (score >= 40) return { variant: 'outline' as const, text: 'Fair', color: 'text-orange-600' }
    return { variant: 'destructive' as const, text: 'Limited', color: 'text-red-600' }
  }

  const quality = getQualityBadge(qualityScore)

  if (selectedTopics.length === 0) {
    return (
      <Card className="border-gray-200">
        <CardContent className="p-8 text-center">
          <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600 mb-2">
            No Topics Selected
          </h3>
          <p className="text-sm text-gray-500 mb-4">
            Select topics to see your exam preview and estimated metrics.
          </p>
          <Button variant="outline" onClick={onEdit}>
            Select Topics
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Quality Score */}
      <Card className="border-blue-200 bg-blue-50/30">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl flex items-center space-x-2">
              <CheckCircle2 className="h-6 w-6 text-blue-600" />
              <span>Exam Preview</span>
            </CardTitle>
            <div className="flex items-center space-x-3">
              <div className="text-right">
                <div className="text-sm text-gray-500">Content Quality</div>
                <div className={`font-bold ${quality.color}`}>
                  {qualityScore}% {quality.text}
                </div>
              </div>
              <Badge variant={quality.variant} className="text-sm">
                {quality.text}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Selected Topics */}
            <div>
              <h4 className="font-medium text-sm mb-2 flex items-center space-x-1">
                <FileText className="h-4 w-4" />
                <span>Selected Topics ({selectedTopics.length})</span>
              </h4>
              <div className="space-y-1">
                {selectedTopics.map((topic, index) => (
                  <Badge key={index} variant="default" className="mr-1 mb-1">
                    {topic.topic}
                  </Badge>
                ))}
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                className="mt-2 p-0 h-auto"
                onClick={onEdit}
              >
                <Edit3 className="h-3 w-3 mr-1" />
                Edit Selection
              </Button>
            </div>

            {/* Content Metrics */}
            <div>
              <h4 className="font-medium text-sm mb-2 flex items-center space-x-1">
                <BarChart3 className="h-4 w-4" />
                <span>Content Available</span>
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Content Items:</span>
                  <span className="font-medium">{combinedPreview?.totalItems || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Est. Questions:</span>
                  <span className="font-medium">{combinedPreview?.estimatedQuestions || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Sample Titles:</span>
                  <span className="font-medium">{combinedPreview?.sampleTitles?.length || 0}</span>
                </div>
              </div>
            </div>

            {/* Exam Estimation */}
            <div>
              <h4 className="font-medium text-sm mb-2 flex items-center space-x-1">
                <Clock className="h-4 w-4" />
                <span>Exam Estimation</span>
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Duration:</span>
                  <span className="font-medium">{estimatedDuration} minutes</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Question Count:</span>
                  <span className="font-medium">{detailedPreview?.estimatedExamMetrics?.totalQuestions || combinedPreview?.estimatedQuestions || 5}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Difficulty Mix:</span>
                  <span className="font-medium text-green-600">Balanced</span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Difficulty Distribution */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg flex items-center space-x-2">
            <TrendingUp className="h-5 w-5" />
            <span>Difficulty Distribution</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div className="text-center">
                <div className="text-green-600 font-medium">Beginner</div>
                <div className="text-2xl font-bold text-green-600">{difficultyProgress.beginner}%</div>
              </div>
              <div className="text-center">
                <div className="text-yellow-600 font-medium">Intermediate</div>
                <div className="text-2xl font-bold text-yellow-600">{difficultyProgress.intermediate}%</div>
              </div>
              <div className="text-center">
                <div className="text-red-600 font-medium">Advanced</div>
                <div className="text-2xl font-bold text-red-600">{difficultyProgress.advanced}%</div>
              </div>
            </div>
            
            <div className="space-y-2">
              <Progress value={difficultyProgress.beginner} className="h-2" />
              <div className="flex justify-between text-xs text-gray-500">
                <span>Easy Questions</span>
                <span>{Math.round((combinedPreview?.estimatedQuestions || 0) * difficultyProgress.beginner / 100)} questions</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Content Preview Samples */}
      {combinedPreview?.sampleTitles && combinedPreview.sampleTitles.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Sample Content</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {combinedPreview.sampleTitles.slice(0, 5).map((title, index) => (
                <div key={index} className="flex items-center space-x-2 p-2 bg-gray-50 rounded text-sm">
                  <FileText className="h-4 w-4 text-gray-400" />
                  <span>{title}</span>
                </div>
              ))}
              {combinedPreview.sampleTitles.length > 5 && (
                <div className="text-xs text-gray-500 text-center mt-2">
                  ...and {combinedPreview.sampleTitles.length - 5} more content items
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Warnings */}
      {detailedPreview?.warnings && detailedPreview.warnings.length > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center space-x-2 text-yellow-800">
              <AlertTriangle className="h-5 w-5" />
              <span>Content Notices</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {detailedPreview.warnings.map((warning: string, index: number) => (
                <li key={index} className="text-sm text-yellow-700 flex items-start space-x-2">
                  <span className="text-yellow-600 mt-1">•</span>
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex justify-between items-center pt-4">
        <div className="text-sm text-gray-600">
          Ready to generate your personalized exam with {selectedTopics.length} topic{selectedTopics.length !== 1 ? 's' : ''}
        </div>
        <div className="flex space-x-3">
          <Button variant="outline" onClick={onEdit}>
            <Edit3 className="h-4 w-4 mr-2" />
            Edit Topics
          </Button>
          <Button onClick={onProceed}>
            Generate Exam
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </div>
    </div>
  )
}