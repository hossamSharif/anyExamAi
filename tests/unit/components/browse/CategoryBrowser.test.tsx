import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import CategoryBrowser, { type Category } from '@/components/browse/CategoryBrowser'
import { trpc } from '@/lib/trpc/client'

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
      getCategories: {
        useQuery: vi.fn()
      }
    }
  }
}))

const mockCategories: Category[] = [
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
  },
  {
    id: 'computer-science',
    name: 'Computer Science',
    description: '12 topics available',
    topicCount: 12
  }
]

describe('CategoryBrowser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders loading skeleton when data is loading', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    // Check for loading skeletons by looking for skeleton animation class
    const skeletons = document.querySelectorAll('.animate-pulse')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders error state when there is an error', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Network error')
    } as any)

    render(<CategoryBrowser />)
    
    expect(screen.getByText('Unable to Load Categories')).toBeInTheDocument()
    expect(screen.getByText('There was an error loading the subject categories. Please try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument()
  })

  it('renders empty state when no categories are available', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: [] },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    expect(screen.getByText('No Categories Available')).toBeInTheDocument()
    expect(screen.getByText('Content categories will appear here once educational materials are added to the system.')).toBeInTheDocument()
  })

  it('renders categories successfully', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    expect(screen.getByText('Browse by Subject')).toBeInTheDocument()
    expect(screen.getByText('Explore educational content organized by major academic subjects and topics.')).toBeInTheDocument()
    
    // Check all categories are rendered
    mockCategories.forEach(category => {
      expect(screen.getByText(category.name)).toBeInTheDocument()
      expect(screen.getByText(category.description)).toBeInTheDocument()
    })
    
    // Check topic counts (using getAllByText for duplicate content)
    const topicCounts = screen.getAllByText('5 topics available')
    expect(topicCounts.length).toBeGreaterThan(0)
    
    const scienceTopicCounts = screen.getAllByText('8 topics available') 
    expect(scienceTopicCounts.length).toBeGreaterThan(0)
  })

  it('calls onCategorySelect when a category is clicked', async () => {
    const mockOnCategorySelect = vi.fn()
    
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser onCategorySelect={mockOnCategorySelect} />)
    
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')
    expect(mathCategory).toBeInTheDocument()
    
    fireEvent.click(mathCategory!)
    
    expect(mockOnCategorySelect).toHaveBeenCalledWith(mockCategories[0])
  })

  it('shows selected state when category is selected', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    const mathCategory = screen.getByText('Mathematics').closest('.cursor-pointer')!
    fireEvent.click(mathCategory)
    
    // Check if the selected category has the ring styling
    expect(mathCategory).toHaveClass('ring-2', 'ring-primary')
  })

  it('renders explore buttons for each category', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    const exploreButtons = screen.getAllByText('Explore')
    expect(exploreButtons).toHaveLength(mockCategories.length)
  })

  it('applies custom className', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    const { container } = render(<CategoryBrowser className="custom-class" />)
    expect(container.firstChild).toHaveClass('custom-class')
  })

  it('has proper accessibility attributes', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    render(<CategoryBrowser />)
    
    // Check for proper headings
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Browse by Subject')
    
    // Check for buttons
    const exploreButtons = screen.getAllByRole('button', { name: 'Explore' })
    expect(exploreButtons).toHaveLength(mockCategories.length)
  })

  it('handles responsive design classes', () => {
    vi.mocked(trpc.content.getCategories.useQuery).mockReturnValue({
      data: { categories: mockCategories },
      isLoading: false,
      error: null
    } as any)

    const { container } = render(<CategoryBrowser />)
    
    // Check for responsive grid classes
    const gridContainer = container.querySelector('.grid')
    expect(gridContainer).toHaveClass('grid-cols-1', 'md:grid-cols-2', 'lg:grid-cols-3')
  })
})