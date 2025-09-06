'use client'

import { useState, useMemo, useCallback, Suspense, lazy } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useInView } from 'react-intersection-observer'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { 
  ChevronRight, 
  BookOpen, 
  Search, 
  Layers, 
  Filter,
  TrendingUp,
  Clock,
  CheckCircle
} from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import { cn } from '@/lib/utils'

// Lazy load topic content for better performance
const TopicPreview = lazy(() => import('./TopicPreview'))

export interface CategoryWithStats {
  subject: string
  topics: Array<{
    topic: string
    difficulty_levels: string[]
    contentCount: number
    validatedCount: number
  }>
  totalContent: number
  validatedContent: number
  stats?: {
    validationRate: number
    topicCount: number
    avgContentPerTopic: number
  }
}

export interface CategoryBrowserOptimizedProps {
  onCategorySelect?: (category: CategoryWithStats) => void
  onTopicSelect?: (topic: string, subject: string) => void
  className?: string
  enableVirtualization?: boolean
  showStats?: boolean
}

interface FilterState {
  search: string
  minTopics: number
  validatedOnly: boolean
  sortBy: 'name' | 'topics' | 'validation' | 'recent'
}

export default function CategoryBrowserOptimized({ 
  onCategorySelect, 
  onTopicSelect,
  className = '',
  enableVirtualization = true,
  showStats = true
}: CategoryBrowserOptimizedProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryWithStats | null>(null)
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    minTopics: 0,
    validatedOnly: false,
    sortBy: 'name'
  })

  // Intersection observer for progressive loading
  const { ref: loadMoreRef, inView } = useInView({
    threshold: 0,
    rootMargin: '200px'
  })

  // Fetch category hierarchy with stats
  const { data: hierarchyData, isLoading, error, hasNextPage, fetchNextPage, isFetchingNextPage } = 
    trpc.contentOptimized.getCategoryHierarchy.useInfiniteQuery(
      { 
        includeStats: showStats 
      },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        staleTime: 5 * 60 * 1000, // 5 minutes
        cacheTime: 30 * 60 * 1000, // 30 minutes
      }
    )

  // Load more when in view
  if (inView && hasNextPage && !isFetchingNextPage) {
    fetchNextPage()
  }

  // Memoized filtered and sorted categories
  const filteredCategories = useMemo(() => {
    if (!hierarchyData?.pages) return []
    
    const allCategories = hierarchyData.pages.flatMap(page => page.subjects)
    
    return allCategories
      .filter(category => {
        // Search filter
        if (filters.search && !category.subject.toLowerCase().includes(filters.search.toLowerCase())) {
          const hasMatchingTopic = category.topics.some(topic => 
            topic.topic.toLowerCase().includes(filters.search.toLowerCase())
          )
          if (!hasMatchingTopic) return false
        }
        
        // Minimum topics filter
        if (filters.minTopics > 0 && category.topics.length < filters.minTopics) {
          return false
        }
        
        // Validated content filter
        if (filters.validatedOnly && category.validatedContent === 0) {
          return false
        }
        
        return true
      })
      .sort((a, b) => {
        switch (filters.sortBy) {
          case 'topics':
            return b.topics.length - a.topics.length
          case 'validation':
            return (b.stats?.validationRate || 0) - (a.stats?.validationRate || 0)
          case 'recent':
            // Sort by total content as proxy for recent activity
            return b.totalContent - a.totalContent
          case 'name':
          default:
            return a.subject.localeCompare(b.subject)
        }
      })
  }, [hierarchyData, filters])

  // Virtualization setup
  const parentRef = useState<HTMLDivElement | null>(null)[0]
  const virtualizer = useVirtualizer({
    count: filteredCategories.length,
    getScrollElement: () => parentRef,
    estimateSize: () => 280, // Estimated card height
    enabled: enableVirtualization && filteredCategories.length > 20
  })

  const handleCategoryClick = useCallback((category: CategoryWithStats) => {
    setSelectedCategory(category)
    onCategorySelect?.(category)
  }, [onCategorySelect])

  const handleCategoryExpand = useCallback((subject: string) => {
    setExpandedCategories(prev => {
      const newSet = new Set(prev)
      if (newSet.has(subject)) {
        newSet.delete(subject)
      } else {
        newSet.add(subject)
      }
      return newSet
    })
  }, [])

  const handleTopicClick = useCallback((topic: string, subject: string) => {
    onTopicSelect?.(topic, subject)
  }, [onTopicSelect])

  const renderCategoryCard = useCallback((category: CategoryWithStats, index: number) => {
    const isSelected = selectedCategory?.subject === category.subject
    const isExpanded = expandedCategories.has(category.subject)
    const validationRate = category.stats?.validationRate || 0

    return (
      <Card
        key={category.subject}
        className={cn(
          "group cursor-pointer transition-all duration-200 hover:shadow-lg",
          isSelected && "ring-2 ring-primary shadow-md",
          "mb-4"
        )}
      >
        <CardHeader 
          onClick={() => handleCategoryClick(category)}
          className="pb-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Layers className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg group-hover:text-primary transition-colors">
                  {category.subject}
                </CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="outline" className="text-xs">
                    {category.topics.length} topics
                  </Badge>
                  {showStats && (
                    <Badge 
                      variant={validationRate > 80 ? "default" : validationRate > 50 ? "secondary" : "outline"}
                      className="text-xs"
                    >
                      {validationRate.toFixed(0)}% validated
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {showStats && (
                <div className="text-right text-sm text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <BookOpen className="h-3 w-3" />
                    {category.totalContent} items
                  </div>
                  {category.stats && (
                    <div className="flex items-center gap-1 text-xs">
                      <TrendingUp className="h-3 w-3" />
                      {category.stats.avgContentPerTopic} avg/topic
                    </div>
                  )}
                </div>
              )}
              <ChevronRight 
                className={cn(
                  "h-4 w-4 text-muted-foreground transition-all duration-200",
                  "group-hover:text-primary",
                  isExpanded && "rotate-90"
                )} 
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm text-muted-foreground">
                {category.validatedContent} validated
              </span>
            </div>
            <Button
              variant={isSelected ? "default" : "outline"}
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                handleCategoryExpand(category.subject)
              }}
              className="transition-all duration-200"
            >
              {isExpanded ? 'Collapse' : 'View Topics'}
            </Button>
          </div>

          {/* Progressive topic loading */}
          {isExpanded && (
            <div className="mt-4 border-t pt-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {category.topics.slice(0, 12).map((topic) => (
                  <Card
                    key={`${category.subject}-${topic.topic}`}
                    className="p-3 hover:bg-accent cursor-pointer transition-colors text-center"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleTopicClick(topic.topic, category.subject)
                    }}
                  >
                    <div className="text-sm font-medium mb-1 truncate" title={topic.topic}>
                      {topic.topic}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {topic.contentCount} items
                    </div>
                    <div className="flex justify-center gap-1 mt-1">
                      {topic.difficulty_levels.map((level) => (
                        <Badge
                          key={level}
                          variant="outline"
                          className="text-xs px-1 py-0"
                        >
                          {level[0]}
                        </Badge>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
              
              {category.topics.length > 12 && (
                <div className="mt-3 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      // Load more topics or navigate to dedicated topic page
                    }}
                  >
                    View all {category.topics.length} topics
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    )
  }, [selectedCategory, expandedCategories, showStats, handleCategoryClick, handleCategoryExpand, handleTopicClick])

  if (isLoading) {
    return (
      <div className={className}>
        <CategoryBrowserSkeleton />
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("flex items-center justify-center min-h-[400px]", className)}>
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

  return (
    <div className={className}>
      {/* Header and filters */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Browse by Subject</h2>
            <p className="text-muted-foreground">
              Explore {filteredCategories.length} subjects with curated educational content
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search subjects or topics..."
                value={filters.search}
                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                className="pl-10 w-64"
              />
            </div>
            
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
            >
              <Filter className="h-4 w-4" />
              Filters
            </Button>
          </div>
        </div>

        {/* Quick filter chips */}
        <div className="flex gap-2 flex-wrap">
          <Button
            variant={filters.sortBy === 'name' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilters(prev => ({ ...prev, sortBy: 'name' }))}
          >
            A-Z
          </Button>
          <Button
            variant={filters.sortBy === 'topics' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilters(prev => ({ ...prev, sortBy: 'topics' }))}
          >
            Most Topics
          </Button>
          <Button
            variant={filters.sortBy === 'validation' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilters(prev => ({ ...prev, sortBy: 'validation' }))}
          >
            Best Quality
          </Button>
          <Button
            variant={filters.validatedOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilters(prev => ({ ...prev, validatedOnly: !prev.validatedOnly }))}
          >
            Validated Only
          </Button>
        </div>
      </div>

      {/* Category grid with virtualization */}
      {enableVirtualization && filteredCategories.length > 20 ? (
        <div
          ref={parentRef as any}
          className="h-[600px] overflow-auto"
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => (
              <div
                key={virtualItem.key}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${virtualItem.size}px`,
                  transform: `translateY(${virtualItem.start}px)`,
                }}
              >
                {renderCategoryCard(filteredCategories[virtualItem.index], virtualItem.index)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCategories.map((category, index) => renderCategoryCard(category, index))}
        </div>
      )}

      {/* Load more indicator */}
      {hasNextPage && (
        <div ref={loadMoreRef} className="flex justify-center mt-8">
          {isFetchingNextPage ? (
            <div className="flex items-center gap-2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
              <span className="text-sm text-muted-foreground">Loading more subjects...</span>
            </div>
          ) : (
            <Button onClick={() => fetchNextPage()} variant="outline">
              Load More Subjects
            </Button>
          )}
        </div>
      )}

      {filteredCategories.length === 0 && !isLoading && (
        <div className="flex items-center justify-center min-h-[400px]">
          <Card className="p-8 max-w-md text-center">
            <div className="mb-4">
              <BookOpen className="h-12 w-12 text-muted-foreground mx-auto" />
            </div>
            <CardTitle className="mb-2">No Subjects Found</CardTitle>
            <CardDescription>
              {filters.search 
                ? `No subjects match "${filters.search}". Try adjusting your search.`
                : 'Content categories will appear here once educational materials are added to the system.'
              }
            </CardDescription>
            {filters.search && (
              <Button 
                className="mt-4" 
                onClick={() => setFilters(prev => ({ ...prev, search: '' }))}
              >
                Clear Search
              </Button>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}

// Skeleton component for loading state
function CategoryBrowserSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-5 w-96" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      
      <div className="flex gap-2 mb-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20" />
        ))}
      </div>

      <div className="space-y-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="mb-4">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Skeleton className="h-10 w-10 rounded-lg" />
                  <div>
                    <Skeleton className="h-6 w-32 mb-2" />
                    <div className="flex gap-2">
                      <Skeleton className="h-5 w-16" />
                      <Skeleton className="h-5 w-20" />
                    </div>
                  </div>
                </div>
                <Skeleton className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-24" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}