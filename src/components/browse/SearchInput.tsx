'use client'

import { useState, useRef, useEffect } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Search, X, Clock, TrendingUp } from 'lucide-react'
import { trpc } from '@/lib/trpc/client'
import { useDebounce } from '@/hooks/useDebounce'

export interface SearchResult {
  id: string
  subject: string
  topic: string
  title: string
  preview: string
  difficulty: string
  source: string
}

export interface SearchInputProps {
  onSearch?: (query: string, results: SearchResult[]) => void
  onSuggestionSelect?: (suggestion: string) => void
  placeholder?: string
  className?: string
  defaultSubject?: string
}

export default function SearchInput({
  onSearch,
  onSuggestionSelect,
  placeholder = "Search subjects, topics, or content...",
  className = '',
  defaultSubject
}: SearchInputProps) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const debouncedQuery = useDebounce(query, 300)
  const inputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Get search suggestions
  const { data: suggestionsData, isLoading: suggestionsLoading } = 
    trpc.content.getSearchSuggestions.useQuery(
      { query: debouncedQuery },
      { enabled: debouncedQuery.length > 0 }
    )

  // Get search results
  const { data: searchData, isLoading: searchLoading } = 
    trpc.content.searchContent.useQuery(
      { query: debouncedQuery, subject: defaultSubject },
      { enabled: debouncedQuery.length > 0 }
    )

  const suggestions = suggestionsData?.suggestions || []
  const searchResults = searchData?.results || []

  // Handle search execution
  const executeSearch = (searchQuery: string) => {
    if (searchQuery.trim()) {
      onSearch?.(searchQuery, searchResults)
      setIsOpen(false)
      inputRef.current?.blur()
    }
  }

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setQuery(value)
    setSelectedIndex(-1)
    setIsOpen(value.length > 0)
  }

  // Handle suggestion selection
  const handleSuggestionSelect = (suggestion: string) => {
    setQuery(suggestion)
    setIsOpen(false)
    onSuggestionSelect?.(suggestion)
    executeSearch(suggestion)
  }

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        )
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1)
        break
      case 'Enter':
        e.preventDefault()
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSuggestionSelect(suggestions[selectedIndex])
        } else {
          executeSearch(query)
        }
        break
      case 'Escape':
        setIsOpen(false)
        setSelectedIndex(-1)
        inputRef.current?.blur()
        break
    }
  }

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        !inputRef.current?.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Clear search
  const clearSearch = () => {
    setQuery('')
    setIsOpen(false)
    setSelectedIndex(-1)
    inputRef.current?.focus()
  }

  return (
    <div className={`relative ${className}`}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => query.length > 0 && setIsOpen(true)}
          className="pl-10 pr-10"
        />
        {query && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearSearch}
            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0 hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && (query.length > 0) && (
        <Card 
          ref={dropdownRef}
          className="absolute top-full left-0 right-0 mt-1 z-50 max-h-96 overflow-y-auto shadow-lg"
        >
          {(suggestionsLoading || searchLoading) && (
            <div className="p-4 text-center text-sm text-muted-foreground">
              <div className="flex items-center justify-center space-x-2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />
                <span>Searching...</span>
              </div>
            </div>
          )}

          {!suggestionsLoading && !searchLoading && (
            <>
              {/* Suggestions */}
              {suggestions.length > 0 && (
                <div className="p-2">
                  <div className="flex items-center space-x-2 px-2 py-1 text-xs font-medium text-muted-foreground">
                    <TrendingUp className="h-3 w-3" />
                    <span>Suggestions</span>
                  </div>
                  {suggestions.map((suggestion, index) => (
                    <button
                      key={suggestion}
                      onClick={() => handleSuggestionSelect(suggestion)}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                        index === selectedIndex
                          ? 'bg-primary text-primary-foreground'
                          : 'hover:bg-muted'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        <span className="truncate">{suggestion}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Search Results Preview */}
              {searchResults.length > 0 && (
                <div className="border-t p-2">
                  <div className="px-2 py-1 text-xs font-medium text-muted-foreground">
                    {searchData?.total} result{searchData?.total !== 1 ? 's' : ''} found
                  </div>
                  {searchResults.slice(0, 3).map((result) => (
                    <button
                      key={result.id}
                      onClick={() => executeSearch(query)}
                      className="w-full text-left px-3 py-3 rounded-md hover:bg-muted transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-medium truncate">
                          {result.title}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {result.subject} • {result.topic} • {result.difficulty}
                        </div>
                        <div className="text-xs text-muted-foreground line-clamp-2">
                          {result.preview}
                        </div>
                      </div>
                    </button>
                  ))}
                  
                  {searchResults.length > 3 && (
                    <button
                      onClick={() => executeSearch(query)}
                      className="w-full text-center px-3 py-2 text-xs text-primary hover:bg-muted transition-colors rounded-md"
                    >
                      View all {searchData?.total} results
                    </button>
                  )}
                </div>
              )}

              {/* No results */}
              {!suggestionsLoading && !searchLoading && 
               suggestions.length === 0 && searchResults.length === 0 && 
               debouncedQuery.length > 0 && (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  No results found for "{debouncedQuery}"
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  )
}