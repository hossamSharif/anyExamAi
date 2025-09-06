'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { 
  BookOpen, 
  FileText, 
  ChevronLeft, 
  Play, 
  BarChart3,
  Clock,
  Zap,
  Brain
} from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import type { Topic } from './SubcategoryNavigation'

export interface ContentItem {
  id: string
  title: string
  difficulty: string
  preview: string
}

export interface ContentStats {
  totalItems: number
  difficultyBreakdown: Record<string, number>
  estimatedQuestions: number
}

export interface ContentPreviewProps {
  selectedTopic: Topic | null
  onBack?: () => void
  onStartExam?: (topic: Topic, stats: ContentStats) => void
  className?: string
}

const difficultyColors = {
  beginner: 'bg-green-100 text-green-800 border-green-200',
  intermediate: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  advanced: 'bg-red-100 text-red-800 border-red-200',
  unknown: 'bg-gray-100 text-gray-800 border-gray-200'
}

const difficultyIcons = {
  beginner: <Zap className="h-3 w-3" />,
  intermediate: <BarChart3 className="h-3 w-3" />,
  advanced: <Brain className="h-3 w-3" />,
  unknown: <FileText className="h-3 w-3" />
}

export default function ContentPreview({ 
  selectedTopic, 
  onBack, 
  onStartExam,
  className = '' 
}: ContentPreviewProps) {
  const { data: previewData, isLoading, error } = trpc.content.getContentPreview.useQuery(
    { 
      subject: selectedTopic?.subject || '', 
      topic: selectedTopic?.name || '' 
    },
    { enabled: !!selectedTopic }
  )

  if (!selectedTopic) {
    return null
  }

  if (isLoading) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-32" />
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="p-4 border rounded">
                      <Skeleton className="h-5 w-3/4 mb-2" />
                      <Skeleton className="h-4 w-1/4 mb-3" />
                      <Skeleton className="h-4 w-full mb-2" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-24" />
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Button variant="ghost" onClick={onBack} className="mb-4">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
        <Card className="p-8 max-w-md mx-auto text-center">
          <div className="mb-4">
            <FileText className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">Unable to Load Content</CardTitle>
          <CardDescription className="mb-4">
            There was an error loading content for {selectedTopic.name}. Please try again.
          </CardDescription>
          <Button onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </Card>
      </div>
    )
  }

  const content = previewData?.content || []
  const stats = previewData?.stats || { totalItems: 0, difficultyBreakdown: {}, estimatedQuestions: 0 }

  if (content.length === 0) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Button variant="ghost" onClick={onBack} className="mb-4">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
        <Card className="p-8 max-w-md mx-auto text-center">
          <div className="mb-4">
            <BookOpen className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">No Content Available</CardTitle>
          <CardDescription>
            No study materials are currently available for {selectedTopic.name}.
          </CardDescription>
        </Card>
      </div>
    )
  }

  return (
    <div className={className}>
      {/* Header */}
      <div className="mb-6">
        <Button variant="ghost" onClick={onBack} className="mb-4">
          <ChevronLeft className="h-4 w-4 mr-2" />
          Back to Topics
        </Button>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight mb-1">
              {selectedTopic.name}
            </h2>
            <p className="text-muted-foreground">
              {selectedTopic.subject} • {stats.totalItems} content items available
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Content List */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FileText className="h-5 w-5" />
                <span>Available Content</span>
              </CardTitle>
              <CardDescription>
                Study materials and topics ready for exam generation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {content.map((item, index) => (
                  <div
                    key={item.id}
                    className="p-4 border rounded-lg hover:border-primary/50 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-medium text-sm leading-tight pr-2">
                        {item.title}
                      </h4>
                      <Badge 
                        variant="outline" 
                        className={`text-xs flex-shrink-0 ${difficultyColors[item.difficulty as keyof typeof difficultyColors] || difficultyColors.unknown}`}
                      >
                        <span className="mr-1">
                          {difficultyIcons[item.difficulty as keyof typeof difficultyIcons] || difficultyIcons.unknown}
                        </span>
                        {item.difficulty || 'Unknown'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.preview}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Stats and Actions */}
        <div className="space-y-4">
          {/* Content Statistics */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Content Statistics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Items</span>
                <span className="font-medium">{stats.totalItems}</span>
              </div>
              
              <div className="space-y-2">
                <span className="text-sm text-muted-foreground">Difficulty Levels</span>
                {Object.entries(stats.difficultyBreakdown).map(([level, count]) => (
                  <div key={level} className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      {difficultyIcons[level as keyof typeof difficultyIcons] || difficultyIcons.unknown}
                      <span className="text-xs capitalize">{level}</span>
                    </div>
                    <span className="text-xs font-medium">{count}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span>Est. Questions</span>
                  </div>
                  <span className="font-medium text-primary">{stats.estimatedQuestions}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Action Button */}
          <Card>
            <CardContent className="pt-6">
              <Button 
                onClick={() => onStartExam?.(selectedTopic, stats)}
                className="w-full"
                size="lg"
              >
                <Play className="h-4 w-4 mr-2" />
                Generate Exam
              </Button>
              <p className="text-xs text-muted-foreground text-center mt-2">
                Create a personalized exam from this content
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}