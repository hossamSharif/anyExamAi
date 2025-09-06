'use client'

import { useState, useMemo } from 'react'
import { useIntersection } from '@mantine/hooks'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { 
  BookOpen, 
  Clock, 
  CheckCircle, 
  AlertTriangle, 
  Eye,
  ExternalLink,
  Star
} from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import { cn } from '@/lib/utils'

interface TopicPreviewProps {
  topic: string
  difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'
  limit?: number
  className?: string
  onContentSelect?: (contentId: string) => void
  lazy?: boolean
}

interface ContentItem {
  id: string
  topic: string
  title: string
  preview: string
  difficulty_level: string
  quality_score: number
  validation_status: string
  source_attribution: string
  wordCount: number
  estimatedReadTime: number
}

export default function TopicPreview({ 
  topic, 
  difficulty, 
  limit = 5,
  className = '',
  onContentSelect,
  lazy = true
}: TopicPreviewProps) {
  const [expanded, setExpanded] = useState(false)
  const [selectedContent, setSelectedContent] = useState<string | null>(null)

  // Intersection observer for lazy loading
  const { ref, entry } = useIntersection({
    threshold: 0.1,
  })

  const shouldLoad = !lazy || entry?.isIntersecting

  const { data: contentData, isLoading, error } = trpc.contentOptimized.getContentPreview.useQuery(
    { topic, difficulty, limit: expanded ? limit * 2 : limit },
    { 
      enabled: shouldLoad,
      staleTime: 10 * 60 * 1000, // 10 minutes
      cacheTime: 30 * 60 * 1000, // 30 minutes
    }
  )

  // Memoized content processing
  const processedContent = useMemo(() => {
    if (!contentData?.content) return []
    
    return contentData.content.map((item: ContentItem) => ({
      ...item,
      qualityColor: item.quality_score >= 0.8 ? 'green' : 
                   item.quality_score >= 0.6 ? 'yellow' : 'red',
      difficultyColor: item.difficulty_level === 'BEGINNER' ? 'green' :
                       item.difficulty_level === 'INTERMEDIATE' ? 'yellow' : 'red'
    }))
  }, [contentData])

  const handleContentClick = (contentId: string) => {
    setSelectedContent(contentId)
    onContentSelect?.(contentId)
  }

  const handleExpandToggle = () => {
    setExpanded(!expanded)
  }

  // Render skeleton while loading
  if (!shouldLoad) {
    return (
      <div ref={ref} className={cn("w-full", className)}>
        <TopicPreviewSkeleton />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className={cn("w-full", className)}>
        <TopicPreviewSkeleton />
      </div>
    )
  }

  if (error || !contentData) {
    return (
      <Card className={cn("w-full", className)}>
        <CardContent className="flex items-center justify-center p-8">
          <div className="text-center">
            <AlertTriangle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              Unable to load content preview
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (processedContent.length === 0) {
    return (
      <Card className={cn("w-full", className)}>
        <CardContent className="flex items-center justify-center p-8">
          <div className="text-center">
            <BookOpen className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              No content available for this topic
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={cn("w-full", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              {topic}
              {difficulty && (
                <Badge 
                  variant={difficulty === 'BEGINNER' ? 'default' : 
                          difficulty === 'INTERMEDIATE' ? 'secondary' : 'destructive'}
                  className="text-xs"
                >
                  {difficulty}
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              {contentData.totalFound} content item{contentData.totalFound !== 1 ? 's' : ''} available
            </CardDescription>
          </div>
          
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              Updated {new Date(contentData.fetchedAt).toLocaleDateString()}
            </Badge>
            {contentData.totalFound > limit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExpandToggle}
                className="text-xs"
              >
                {expanded ? `Show Less` : `Show All (${contentData.totalFound})`}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {processedContent.map((content, index) => (
          <Card
            key={content.id}
            className={cn(
              "p-4 cursor-pointer transition-all duration-200 hover:shadow-md",
              selectedContent === content.id && "ring-2 ring-primary",
              "border-l-4 border-l-transparent hover:border-l-primary"
            )}
            onClick={() => handleContentClick(content.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="font-medium truncate" title={content.title}>
                    {content.title}
                  </h4>
                  
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {content.validation_status === 'VALIDATED' && (
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    )}
                    
                    {content.quality_score >= 0.8 && (
                      <Star className="h-3 w-3 text-yellow-500 fill-current" />
                    )}
                  </div>
                </div>

                <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                  {content.preview}
                </p>

                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {content.estimatedReadTime} min read
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <Eye className="h-3 w-3" />
                    {content.wordCount} words
                  </div>
                  
                  <Badge 
                    variant="outline" 
                    className={cn(
                      "text-xs px-1",
                      content.difficultyColor === 'green' && "border-green-200 text-green-700",
                      content.difficultyColor === 'yellow' && "border-yellow-200 text-yellow-700",
                      content.difficultyColor === 'red' && "border-red-200 text-red-700"
                    )}
                  >
                    {content.difficulty_level}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2 flex-shrink-0">
                <div className="flex items-center gap-1">
                  <div 
                    className={cn(
                      "w-2 h-2 rounded-full",
                      content.qualityColor === 'green' && "bg-green-500",
                      content.qualityColor === 'yellow' && "bg-yellow-500",
                      content.qualityColor === 'red' && "bg-red-500"
                    )}
                    title={`Quality Score: ${(content.quality_score * 100).toFixed(0)}%`}
                  />
                  <span className="text-xs text-muted-foreground">
                    {(content.quality_score * 100).toFixed(0)}%
                  </span>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={(e) => {
                    e.stopPropagation()
                    // Open content in new tab/modal
                  }}
                >
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </div>
            </div>

            {content.source_attribution && (
              <div className="mt-3 pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  Source: {content.source_attribution}
                </p>
              </div>
            )}
          </Card>
        ))}

        {/* Progressive loading indicator */}
        {expanded && contentData.totalFound > processedContent.length && (
          <div className="flex items-center justify-center py-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
              Loading more content...
            </div>
          </div>
        )}

        {/* Summary stats */}
        <div className="mt-4 pt-3 border-t border-border">
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="text-sm">
              <div className="font-medium text-green-600">
                {processedContent.filter(c => c.validation_status === 'VALIDATED').length}
              </div>
              <div className="text-xs text-muted-foreground">Validated</div>
            </div>
            
            <div className="text-sm">
              <div className="font-medium text-blue-600">
                {Math.round(processedContent.reduce((sum, c) => sum + c.quality_score, 0) / processedContent.length * 100)}%
              </div>
              <div className="text-xs text-muted-foreground">Avg Quality</div>
            </div>
            
            <div className="text-sm">
              <div className="font-medium text-purple-600">
                {Math.round(processedContent.reduce((sum, c) => sum + c.estimatedReadTime, 0))} min
              </div>
              <div className="text-xs text-muted-foreground">Total Read Time</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// Skeleton component for loading state
function TopicPreviewSkeleton() {
  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-5 w-20" />
        </div>
        <Skeleton className="h-4 w-48" />
      </CardHeader>

      <CardContent className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-4 rounded-full" />
                </div>
                <Skeleton className="h-4 w-full mb-1" />
                <Skeleton className="h-4 w-3/4 mb-3" />
                <div className="flex items-center gap-3">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Skeleton className="h-3 w-8" />
                <Skeleton className="h-6 w-8" />
              </div>
            </div>
          </Card>
        ))}
        
        <div className="mt-4 pt-3 border-t border-border">
          <div className="grid grid-cols-3 gap-4 text-center">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="text-sm">
                <Skeleton className="h-5 w-8 mx-auto mb-1" />
                <Skeleton className="h-3 w-16 mx-auto" />
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}