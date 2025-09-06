import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SubcategoryNavigation, { type Topic } from '@/components/browse/SubcategoryNavigation'
import type { Category } from '@/components/browse/CategoryBrowser'
import { trpc } from '@/lib/trpc/client'

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
      getTopicsBySubject: {
        useQuery: vi.fn()
      }
    }
  }
}))

const mockCategory: Category = {
  id: 'mathematics',
  name: 'Mathematics',
  description: '5 topics available',
  topicCount: 5
}

const mockTopics: Topic[] = [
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
  },
  {
    id: 'geometry',
    name: 'Geometry',
    subject: 'Mathematics',
    contentCount: 15
  }
]

describe('SubcategoryNavigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns null when no category is selected', () => {
    const { container } = render(
      <SubcategoryNavigation selectedCategory={null} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders loading skeleton when data is loading', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    // Check for loading skeletons by looking for skeleton animation class
    const skeletons = document.querySelectorAll('.animate-pulse')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders error state when there is an error', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Network error')
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    expect(screen.getByText('Unable to Load Topics')).toBeInTheDocument()
    expect(screen.getByText('There was an error loading topics for Mathematics. Please try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument()
  })

  it('renders empty state when no topics are available', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: [], subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    expect(screen.getByText('No Topics Available')).toBeInTheDocument()
    expect(screen.getByText('No topics are currently available in the Mathematics category.')).toBeInTheDocument()
  })

  it('renders topics successfully', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    expect(screen.getByText('Mathematics Topics')).toBeInTheDocument()
    expect(screen.getByText('Choose a specific topic to explore available study materials and generate exams.')).toBeInTheDocument()
    
    // Check all topics are rendered
    mockTopics.forEach(topic => {
      expect(screen.getByText(topic.name)).toBeInTheDocument()
      expect(screen.getByText(`${topic.contentCount} content item${topic.contentCount !== 1 ? 's' : ''} available`)).toBeInTheDocument()
    })
  })

  it('renders breadcrumb navigation', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    expect(screen.getByText('Categories')).toBeInTheDocument()
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
  })

  it('calls onTopicSelect when a topic is clicked', () => {
    const mockOnTopicSelect = vi.fn()
    
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(
      <SubcategoryNavigation 
        selectedCategory={mockCategory} 
        onTopicSelect={mockOnTopicSelect}
      />
    )
    
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')
    expect(calculusTopic).toBeInTheDocument()
    
    fireEvent.click(calculusTopic!)
    
    expect(mockOnTopicSelect).toHaveBeenCalledWith(mockTopics[0])
  })

  it('calls onBackToCategories when back button is clicked', () => {
    const mockOnBackToCategories = vi.fn()
    
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(
      <SubcategoryNavigation 
        selectedCategory={mockCategory} 
        onBackToCategories={mockOnBackToCategories}
      />
    )
    
    const backButton = screen.getByText('Categories')
    fireEvent.click(backButton)
    
    expect(mockOnBackToCategories).toHaveBeenCalled()
  })

  it('shows selected state when topic is selected', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')!
    fireEvent.click(calculusTopic)
    
    // Check if the selected topic has the ring styling
    expect(calculusTopic).toHaveClass('ring-2', 'ring-primary')
  })

  it('shows continue button when topic is selected', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    const calculusTopic = screen.getByText('Calculus').closest('.cursor-pointer')!
    fireEvent.click(calculusTopic)
    
    expect(screen.getByText('Continue to Calculus')).toBeInTheDocument()
  })

  it('has proper accessibility attributes', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    // Check for proper headings
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Mathematics Topics')
    
    // Check for buttons
    const backButtons = screen.getAllByText('Back to Categories')
    expect(backButtons.length).toBeGreaterThan(0)
    
    const viewContentButtons = screen.getAllByText('View Content')
    expect(viewContentButtons).toHaveLength(mockTopics.length)
  })

  it('handles responsive design classes', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    const { container } = render(<SubcategoryNavigation selectedCategory={mockCategory} />)
    
    // Check for responsive grid classes
    const gridContainer = container.querySelector('.grid')
    expect(gridContainer).toHaveClass('grid-cols-1', 'md:grid-cols-2', 'lg:grid-cols-3')
  })

  it('applies custom className', () => {
    vi.mocked(trpc.content.getTopicsBySubject.useQuery).mockReturnValue({
      data: { topics: mockTopics, subject: 'Mathematics' },
      isLoading: false,
      error: null
    } as any)

    const { container } = render(
      <SubcategoryNavigation selectedCategory={mockCategory} className="custom-class" />
    )
    expect(container.firstChild).toHaveClass('custom-class')
  })
})