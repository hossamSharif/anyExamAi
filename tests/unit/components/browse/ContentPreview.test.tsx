import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ContentPreview, { type ContentItem, type ContentStats } from '@/components/browse/ContentPreview'
import type { Topic } from '@/components/browse/SubcategoryNavigation'
import { trpc } from '@/lib/trpc/client'

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
      getContentPreview: {
        useQuery: vi.fn()
      }
    }
  }
}))

const mockTopic: Topic = {
  id: 'calculus',
  name: 'Calculus',
  subject: 'Mathematics',
  contentCount: 5
}

const mockContent: ContentItem[] = [
  {
    id: '1',
    title: 'Introduction to Derivatives',
    difficulty: 'intermediate',
    preview: 'Learn the fundamental concepts of derivatives and their applications in calculus...'
  },
  {
    id: '2',
    title: 'Limits and Continuity',
    difficulty: 'beginner',
    preview: 'Understanding the concept of limits and how they relate to continuity...'
  },
  {
    id: '3',
    title: 'Integration Techniques',
    difficulty: 'advanced',
    preview: 'Advanced methods for solving complex integrals including substitution...'
  }
]

const mockStats: ContentStats = {
  totalItems: 3,
  difficultyBreakdown: {
    beginner: 1,
    intermediate: 1,
    advanced: 1
  },
  estimatedQuestions: 15
}

const mockPreviewData = {
  content: mockContent,
  stats: mockStats,
  subject: 'Mathematics',
  topic: 'Calculus'
}

describe('ContentPreview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns null when no topic is selected', () => {
    const { container } = render(
      <ContentPreview selectedTopic={null} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders loading skeleton when data is loading', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    // Check for loading skeletons
    const skeletons = screen.getAllByTestId(/skeleton/i)
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders error state when there is an error', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Network error')
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    expect(screen.getByText('Unable to Load Content')).toBeInTheDocument()
    expect(screen.getByText('There was an error loading content for Calculus. Please try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument()
  })

  it('renders empty state when no content is available', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: { content: [], stats: { totalItems: 0, difficultyBreakdown: {}, estimatedQuestions: 0 }, subject: 'Mathematics', topic: 'Calculus' },
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    expect(screen.getByText('No Content Available')).toBeInTheDocument()
    expect(screen.getByText('No study materials are currently available for Calculus.')).toBeInTheDocument()
  })

  it('renders content preview successfully', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    // Check header
    expect(screen.getByText('Calculus')).toBeInTheDocument()
    expect(screen.getByText('Mathematics • 3 content items available')).toBeInTheDocument()
    
    // Check content items
    mockContent.forEach(item => {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.preview)).toBeInTheDocument()
    })
    
    // Check statistics
    expect(screen.getByText('Content Statistics')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument() // Total items
    expect(screen.getByText('15')).toBeInTheDocument() // Estimated questions
  })

  it('renders difficulty badges correctly', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    expect(screen.getByText('beginner')).toBeInTheDocument()
    expect(screen.getByText('intermediate')).toBeInTheDocument()
    expect(screen.getByText('advanced')).toBeInTheDocument()
  })

  it('renders difficulty breakdown in statistics', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    // Check difficulty levels in stats
    expect(screen.getByText('Difficulty Levels')).toBeInTheDocument()
    
    // Each difficulty should appear twice - once in content items and once in stats
    const beginnerElements = screen.getAllByText('beginner')
    const intermediateElements = screen.getAllByText('intermediate')
    const advancedElements = screen.getAllByText('advanced')
    
    expect(beginnerElements.length).toBeGreaterThan(1)
    expect(intermediateElements.length).toBeGreaterThan(1)
    expect(advancedElements.length).toBeGreaterThan(1)
  })

  it('calls onBack when back button is clicked', () => {
    const mockOnBack = vi.fn()
    
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} onBack={mockOnBack} />)
    
    const backButton = screen.getByText('Back to Topics')
    fireEvent.click(backButton)
    
    expect(mockOnBack).toHaveBeenCalled()
  })

  it('calls onStartExam when generate exam button is clicked', () => {
    const mockOnStartExam = vi.fn()
    
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} onStartExam={mockOnStartExam} />)
    
    const generateExamButton = screen.getByText('Generate Exam')
    fireEvent.click(generateExamButton)
    
    expect(mockOnStartExam).toHaveBeenCalledWith(mockTopic, mockStats)
  })

  it('has proper accessibility attributes', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    // Check for proper headings
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Calculus')
    
    // Check for buttons
    expect(screen.getByRole('button', { name: 'Back to Topics' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate Exam' })).toBeInTheDocument()
  })

  it('handles responsive design with proper grid layout', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    const { container } = render(<ContentPreview selectedTopic={mockTopic} />)
    
    // Check for responsive grid classes
    const gridContainer = container.querySelector('.grid')
    expect(gridContainer).toHaveClass('grid-cols-1', 'lg:grid-cols-3')
  })

  it('applies custom className', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    const { container } = render(
      <ContentPreview selectedTopic={mockTopic} className="custom-class" />
    )
    expect(container.firstChild).toHaveClass('custom-class')
  })

  it('renders available content section correctly', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    expect(screen.getByText('Available Content')).toBeInTheDocument()
    expect(screen.getByText('Study materials and topics ready for exam generation')).toBeInTheDocument()
  })

  it('renders estimated questions correctly', () => {
    vi.mocked(trpc.content.getContentPreview.useQuery).mockReturnValue({
      data: mockPreviewData,
      isLoading: false,
      error: null
    } as any)

    render(<ContentPreview selectedTopic={mockTopic} />)
    
    expect(screen.getByText('Est. Questions')).toBeInTheDocument()
    expect(screen.getByText('15')).toBeInTheDocument()
  })
})