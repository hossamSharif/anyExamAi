'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChevronRight, BookOpen, Search, Layers } from 'lucide-react'
import { trpc } from '@/lib/trpc/client'

export interface Category {
  id: string
  name: string
  description: string
  topicCount: number
}

export interface CategoryBrowserProps {
  onCategorySelect?: (category: Category) => void
  className?: string
}

export default function CategoryBrowser({ onCategorySelect, className = '' }: CategoryBrowserProps) {
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null)
  
  const { data: categoriesData, isLoading, error } = trpc.content.getCategories.useQuery()

  const handleCategoryClick = (category: Category) => {
    setSelectedCategory(category)
    onCategorySelect?.(category)
  }

  if (isLoading) {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ${className}`}>
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="h-[200px]">
            <CardHeader>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-4 w-1/2 mb-4" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className={`flex items-center justify-center min-h-[400px] ${className}`}>
        <Card className="p-8 max-w-md text-center">
          <div className="mb-4">
            <Search className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">Unable to Load Categories</CardTitle>
          <CardDescription className="mb-4">
            There was an error loading the subject categories. Please try again.
          </CardDescription>
          <Button onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </Card>
      </div>
    )
  }

  const categories = categoriesData?.categories || []

  if (categories.length === 0) {
    return (
      <div className={`flex items-center justify-center min-h-[400px] ${className}`}>
        <Card className="p-8 max-w-md text-center">
          <div className="mb-4">
            <BookOpen className="h-12 w-12 text-muted-foreground mx-auto" />
          </div>
          <CardTitle className="mb-2">No Categories Available</CardTitle>
          <CardDescription>
            Content categories will appear here once educational materials are added to the system.
          </CardDescription>
        </Card>
      </div>
    )
  }

  return (
    <div className={className}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight mb-2">Browse by Subject</h2>
        <p className="text-muted-foreground">
          Explore educational content organized by major academic subjects and topics.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((category) => {
          const isSelected = selectedCategory?.id === category.id
          
          return (
            <Card
              key={category.id}
              className={`group cursor-pointer transition-all duration-200 hover:shadow-lg hover:scale-[1.02] ${
                isSelected ? 'ring-2 ring-primary shadow-md scale-[1.01]' : ''
              }`}
              onClick={() => handleCategoryClick(category)}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Layers className="h-5 w-5 text-primary" />
                    <CardTitle className="text-lg group-hover:text-primary transition-colors">
                      {category.name}
                    </CardTitle>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <CardDescription className="text-sm">
                  {category.description}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    {category.topicCount} topic{category.topicCount !== 1 ? 's' : ''} available
                  </span>
                  <Button
                    variant={isSelected ? "default" : "outline"}
                    size="sm"
                    className="transition-all duration-200"
                  >
                    Explore
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}