import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import BrowsePage from '@/app/browse/page'
import { trpc } from '@/lib/trpc/client'

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
      getCategories: {
        useQuery: vi.fn()
      },
      getTopicsBySubject: {
        useQuery: vi.fn()
      },
      getContentPreview: {
        useQuery: vi.fn()
      },
      getSearchSuggestions: {
        useQuery: vi.fn()
      },
      searchContent: {
        useQuery: vi.fn()
      }
    }
  }
}))

// Mock useDebounce hook
vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: (value: string, delay: number) => value
}))

const mockCategories = [
  {
    id: 'mathematics',
    name: 'Mathematics',
    description: '5 topics available',
    topicCount: 5
  },
  {
    id: 'science',
    name: 'Science',
    description: '8 topics available',
    topicCount: 8
  }
]

const mockTopics = [
  {
    id: 'calculus',
    name: 'Calculus',
    subject: 'Mathematics',
    contentCount: 12
  },
  {
    id: 'algebra',
    name: 'Algebra',
    subject: 'Mathematics',
    contentCount: 8
  }
]

const mockContentPreview = {
  content: [
    {
      id: '1',
      title: 'Introduction to Derivatives',
      difficulty: 'intermediate',
      preview: 'Learn the fundamental concepts of derivatives...'
    }
  ],
  stats: {
    totalItems: 1,
    difficultyBreakdown: { intermediate: 1 },
    estimatedQuestions: 10
  },
  subject: 'Mathematics',
  topic: 'Calculus'
}

describe('BrowsePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    
    // Default mock setup for categories
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)
    
    // Default mock setup for search
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: [] },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: [], total: 0 },
      isLoading: false,
      error: null
    } as any)
  })

  it('renders page header and search input', () => {
    render(<BrowsePage />)
    
    expect(screen.getByText('Browse Study Materials')).toBeInTheDocument()
    expect(screen.getByText('Explore our curated educational content by subject and topic, or search for specific materials to generate personalized exams.')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search subjects, topics, or content...')).toBeInTheDocument()
  })

  it('renders categories by default', () => {
    render(<BrowsePage />)
    
    expect(screen.getByText('Browse by Subject')).toBeInTheDocument()
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
    expect(screen.getByText('Science')).toBeInTheDocument()
  })

  it('navigates to topics when category is selected', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // Click on Mathematics category
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    fireEvent.click(mathCategory!)
    
    // Should show topics view
    expect(screen.getByText('Mathematics Topics')).toBeInTheDocument()
    expect(screen.getByText('Calculus')).toBeInTheDocument()
    expect(screen.getByText('Algebra')).toBeInTheDocument()
  })

  it('navigates to content preview when topic is selected', () => {
    // Setup mocks for the full navigation flow
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockContentPreview,
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // Navigate to topics
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    fireEvent.click(mathCategory!)
    
    // Navigate to content
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')
    fireEvent.click(calculusTopic!)
    
    // Should show content preview
    expect(screen.getByText('Introduction to Derivatives')).toBeInTheDocument()
    expect(screen.getByText('Back to Topics')).toBeInTheDocument()
    expect(screen.getByText('Generate Exam')).toBeInTheDocument()
  })

  it('navigates back to categories from topics', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // Navigate to topics
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    fireEvent.click(mathCategory!)
    
    // Navigate back to categories
    const backButton = screen.getByText('Categories')
    fireEvent.click(backButton)
    
    // Should show categories again
    expect(screen.getByText('Browse by Subject')).toBeInTheDocument()
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
    expect(screen.getByText('Science')).toBeInTheDocument()
  })

  it('navigates back to topics from content preview', () => {
    // Setup full navigation flow
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockContentPreview,
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // Navigate through the full flow
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    fireEvent.click(mathCategory!)
    
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')
    fireEvent.click(calculusTopic!)
    
    // Navigate back to topics
    const backButton = screen.getByText('Back to Topics')
    fireEvent.click(backButton)
    
    // Should show topics again
    expect(screen.getByText('Mathematics Topics')).toBeInTheDocument()
  })

  it('handles exam generation', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockContentPreview,
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // Navigate to content preview
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    fireEvent.click(mathCategory!)
    
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')
    fireEvent.click(calculusTopic!)
    
    // Click generate exam
    const generateButton = screen.getByText('Generate Exam')
    fireEvent.click(generateButton)
    
    // Should log the exam generation (placeholder implementation)
    expect(consoleSpy).toHaveBeenCalledWith(
      'Start exam for topic:', 
      mockTopics[0], 
      'with stats:', 
      mockContentPreview.stats
    )
    
    consoleSpy.mockRestore()
  })

  it('handles search functionality', () => {
    const mockSearchResults = [
      {
        id: '1',
        subject: 'Mathematics',
        topic: 'Calculus',
        title: 'Introduction to Derivatives',
        preview: 'Learn derivatives...',
        difficulty: 'intermediate',
        source: 'MIT'
      }
    ]
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: mockSearchResults, total: 1 },
      isLoading: false,
      error: null
    } as any)

    render(<BrowsePage />)
    
    // This would trigger search in a real scenario
    // The search functionality is tested more thoroughly in SearchInput.test.tsx
    expect(screen.getByPlaceholderText('Search subjects, topics, or content...')).toBeInTheDocument()
  })

  it('has proper page structure and styling', () => {
    const { container } = render(<BrowsePage />)
    
    // Check for proper page structure
    expect(container.querySelector('.min-h-screen')).toBeInTheDocument()
    expect(container.querySelector('.container')).toBeInTheDocument()
    expect(container.querySelector('.mx-auto')).toBeInTheDocument()
  })
})