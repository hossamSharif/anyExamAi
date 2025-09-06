'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChevronRight, ChevronLeft, BookOpen, FileText, Home } from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import type { Category } from './CategoryBrowser'

export interface Topic {
  id: string
  name: string
  subject: string
  contentCount: number
}

export interface SubcategoryNavigationProps {
  selectedCategory: Category | null
  onTopicSelect?: (topic: Topic) => void
  onBackToCategories?: () => void
  className?: string
}

export default function SubcategoryNavigation({ 
  selectedCategory, 
  onTopicSelect, 
  onBackToCategories,
  className = '' 
}: SubcategoryNavigationProps) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null)

  const { data: topicsData, isLoading, error } = trpc.content.getTopicsBySubject.useQuery(
    { subject: selectedCategory?.name || '' },
    { enabled: !!selectedCategory }
  )

  const handleTopicClick = (topic: Topic) => {
    setSelectedTopic(topic)
    onTopicSelect?.(topic)
  }

  const handleBackClick = () => {
    setSelectedTopic(null)
    onBackToCategories?.()
  }

  if (!selectedCategory) {
    return null
  }

  if (isLoading) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index} className="h-[160px]">
              <CardHeader>
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-1/2 mb-4" />
                <Skeleton className="h-9 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Button 
            variant="ghost" 
            onClick={handleBackClick}
            className="mb-4"
          >
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to Categories
          </Button>
        </div>
        <Card className="p-8 max-w-md mx-auto text-center">
          <div className="mb-4">
            <FileText className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">Unable to Load Topics</CardTitle>
          <CardDescription className="mb-4">
            There was an error loading topics for {selectedCategory.name}. Please try again.
          </CardDescription>
          <Button onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </Card>
      </div>
    )
  }

  const topics = topicsData?.topics || []

  if (topics.length === 0) {
    return (
      <div className={className}>
        <div className="mb-6">
          <Button 
            variant="ghost" 
            onClick={handleBackClick}
            className="mb-4"
          >
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to Categories
          </Button>
        </div>
        <Card className="p-8 max-w-md mx-auto text-center">
          <div className="mb-4">
            <BookOpen className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">No Topics Available</CardTitle>
          <CardDescription>
            No topics are currently available in the {selectedCategory.name} category.
          </CardDescription>
        </Card>
      </div>
    )
  }

  return (
    <div className={className}>
      {/* Breadcrumb Navigation */}
      <div className="flex items-center space-x-2 mb-6 text-sm text-muted-foreground">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleBackClick}
          className="px-2 hover:text-foreground"
        >
          <Home className="h-4 w-4 mr-1" />
          Categories
        </Button>
        <ChevronRight className="h-4 w-4" />
        <span className="font-medium text-foreground">{selectedCategory.name}</span>
      </div>

      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight mb-2">{selectedCategory.name} Topics</h2>
        <p className="text-muted-foreground">
          Choose a specific topic to explore available study materials and generate exams.
        </p>
      </div>

      {/* Topics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {topics.map((topic) => {
          const isSelected = selectedTopic?.id === topic.id
          
          return (
            <Card
              key={topic.id}
              className={`group cursor-pointer transition-all duration-200 hover:shadow-lg hover:scale-[1.02] ${
                isSelected ? 'ring-2 ring-primary shadow-md scale-[1.01]' : ''
              }`}
              onClick={() => handleTopicClick(topic)}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base group-hover:text-primary transition-colors">
                      {topic.name}
                    </CardTitle>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <CardDescription className="text-sm">
                  {topic.contentCount} content item{topic.contentCount !== 1 ? 's' : ''} available
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    Subject: {topic.subject}
                  </span>
                  <Button
                    variant={isSelected ? "default" : "outline"}
                    size="sm"
                    className="transition-all duration-200"
                  >
                    View Content
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Navigation Actions */}
      <div className="flex justify-between items-center mt-8 pt-6 border-t">
        <Button 
          variant="outline" 
          onClick={handleBackClick}
        >
          <ChevronLeft className="h-4 w-4 mr-2" />
          Back to Categories
        </Button>
        
        {selectedTopic && (
          <Button onClick={() => handleTopicClick(selectedTopic)}>
            Continue to {selectedTopic.name}
            <ChevronRight className="h-4 w-4 ml-2" />
          </Button>
        )}
      </div>
    </div>
  )
}