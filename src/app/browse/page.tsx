'use client'

import { useState } from 'react'
import CategoryBrowser, { type Category } from '@/components/browse/CategoryBrowser'
import SubcategoryNavigation, { type Topic } from '@/components/browse/SubcategoryNavigation'
import ContentPreview, { type ContentStats } from '@/components/browse/ContentPreview'
import SearchInput, { type SearchResult } from '@/components/browse/SearchInput'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { BookOpen, Search as SearchIcon, ArrowRight } from 'lucide-react'

type ViewState = 'categories' | 'topics' | 'content' | 'search'

export default function BrowsePage() {
  const [currentView, setCurrentView] = useState<ViewState>('categories')
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null)
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])

  const handleCategorySelect = (category: Category) => {
    setSelectedCategory(category)
    setSelectedTopic(null)
    setCurrentView('topics')
  }

  const handleTopicSelect = (topic: Topic) => {
    setSelectedTopic(topic)
    setCurrentView('content')
  }

  const handleBackToCategories = () => {
    setSelectedCategory(null)
    setSelectedTopic(null)
    setCurrentView('categories')
  }

  const handleBackToTopics = () => {
    setSelectedTopic(null)
    setCurrentView('topics')
  }

  const handleSearch = (query: string, results: SearchResult[]) => {
    setSearchQuery(query)
    setSearchResults(results)
    setCurrentView('search')
  }

  const handleStartExam = (topic: Topic, stats: ContentStats) => {
    // TODO: Navigate to exam generation with selected topic
    console.log('Start exam for topic:', topic, 'with stats:', stats)
  }

  const handleBackToMain = () => {
    setCurrentView('categories')
    setSearchQuery('')
    setSearchResults([])
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight mb-4">
            Browse Study Materials
          </h1>
          <p className="text-lg text-muted-foreground mb-6 max-w-2xl mx-auto">
            Explore our curated educational content by subject and topic, or search for specific materials to generate personalized exams.
          </p>
          
          {/* Search Bar */}
          <SearchInput
            onSearch={handleSearch}
            className="max-w-md mx-auto"
            defaultSubject={selectedCategory?.name}
          />
        </div>

        {/* Content Area */}
        <div className="w-full">
          {currentView === 'categories' && (
            <CategoryBrowser
              onCategorySelect={handleCategorySelect}
              className="w-full"
            />
          )}

          {currentView === 'topics' && (
            <SubcategoryNavigation
              selectedCategory={selectedCategory}
              onTopicSelect={handleTopicSelect}
              onBackToCategories={handleBackToCategories}
              className="w-full"
            />
          )}

          {currentView === 'content' && (
            <ContentPreview
              selectedTopic={selectedTopic}
              onBack={handleBackToTopics}
              onStartExam={handleStartExam}
              className="w-full"
            />
          )}

          {currentView === 'search' && (
            <div className="w-full">
              {/* Search Results Header */}
              <div className="mb-6">
                <Button 
                  variant="ghost" 
                  onClick={handleBackToMain}
                  className="mb-4"
                >
                  <ArrowRight className="h-4 w-4 mr-2 rotate-180" />
                  Back to Browse
                </Button>
                <h2 className="text-2xl font-bold tracking-tight mb-2">
                  Search Results for "{searchQuery}"
                </h2>
                <p className="text-muted-foreground">
                  {searchResults.length} result{searchResults.length !== 1 ? 's' : ''} found
                </p>
              </div>

              {/* Search Results */}
              {searchResults.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.map((result) => (
                    <Card 
                      key={result.id}
                      className="group cursor-pointer transition-all duration-200 hover:shadow-lg hover:scale-[1.02]"
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <BookOpen className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                          <div className="ml-3 flex-1">
                            <CardTitle className="text-base group-hover:text-primary transition-colors line-clamp-2">
                              {result.title}
                            </CardTitle>
                            <CardDescription className="text-sm mt-1">
                              {result.subject} • {result.topic}
                            </CardDescription>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground line-clamp-3 mb-3">
                          {result.preview}
                        </p>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground capitalize">
                            {result.difficulty}
                          </span>
                          <Button size="sm" variant="outline">
                            View Content
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="p-8 max-w-md mx-auto text-center">
                  <div className="mb-4">
                    <SearchIcon className="h-12 w-12 text-muted-foreground mx-auto" />
                  </div>
                  <CardTitle className="mb-2">No Results Found</CardTitle>
                  <CardDescription className="mb-4">
                    We couldn't find any content matching "{searchQuery}". Try different keywords or browse by category.
                  </CardDescription>
                  <Button onClick={handleBackToMain}>
                    Browse Categories
                  </Button>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}