import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchInput, { type SearchResult } from '@/components/browse/SearchInput'
import { trpc } from '@/lib/trpc/client'

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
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

const mockSuggestions = ['Mathematics', 'Calculus', 'Linear Algebra']

const mockSearchResults: SearchResult[] = [
  {
    id: '1',
    subject: 'Mathematics',
    topic: 'Calculus',
    title: 'Introduction to Derivatives',
    preview: 'Learn the fundamental concepts of derivatives and their applications...',
    difficulty: 'intermediate',
    source: 'MIT OpenCourseWare'
  },
  {
    id: '2',
    subject: 'Mathematics',
    topic: 'Algebra',
    title: 'Linear Equations',
    preview: 'Solving systems of linear equations using various methods...',
    difficulty: 'beginner',
    source: 'Khan Academy'
  }
]

describe('SearchInput', () => {
  let user: ReturnType<typeof userEvent.setup>

  beforeEach(() => {
    user = userEvent.setup()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.clearAllTimers()
  })

  it('renders with default placeholder', () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput />)
    
    expect(screen.getByPlaceholderText('Search subjects, topics, or content...')).toBeInTheDocument()
  })

  it('renders with custom placeholder', () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput placeholder="Custom placeholder" />)
    
    expect(screen.getByPlaceholderText('Custom placeholder')).toBeInTheDocument()
  })

  it('shows dropdown when typing', async () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: mockSuggestions },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: mockSearchResults, total: 2 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'math')
    
    await waitFor(() => {
      expect(screen.getByText('Suggestions')).toBeInTheDocument()
      mockSuggestions.forEach(suggestion => {
        expect(screen.getByText(suggestion)).toBeInTheDocument()
      })
    })
  })

  it('shows search results in dropdown', async () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: [] },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: mockSearchResults, total: 2 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'calculus')
    
    await waitFor(() => {
      expect(screen.getByText('2 results found')).toBeInTheDocument()
      expect(screen.getByText('Introduction to Derivatives')).toBeInTheDocument()
      expect(screen.getByText('Linear Equations')).toBeInTheDocument()
    })
  })

  it('shows loading state', async () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    } as any)

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'math')
    
    await waitFor(() => {
      expect(screen.getByText('Searching...')).toBeInTheDocument()
    })
  })

  it('handles suggestion selection', async () => {
    const mockOnSuggestionSelect = vi.fn()
    
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: mockSuggestions },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: [], total: 0 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput onSuggestionSelect={mockOnSuggestionSelect} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'math')
    
    await waitFor(() => {
      const suggestion = screen.getByText('Mathematics')
      fireEvent.click(suggestion)
    })
    
    expect(mockOnSuggestionSelect).toHaveBeenCalledWith('Mathematics')
  })

  it('handles search execution on Enter key', async () => {
    const mockOnSearch = vi.fn()
    
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: [] },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: mockSearchResults, total: 2 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput onSearch={mockOnSearch} />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'calculus')
    await user.keyboard('{Enter}')
    
    expect(mockOnSearch).toHaveBeenCalledWith('calculus', mockSearchResults)
  })

  it('handles keyboard navigation in dropdown', async () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: mockSuggestions },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: [], total: 0 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'math')
    
    await waitFor(() => {
      expect(screen.getByText('Mathematics')).toBeInTheDocument()
    })
    
    // Navigate down and select with Enter
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    
    expect(input).toHaveValue('Mathematics')
  })

  it('clears search when clear button is clicked', async () => {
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

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'test')
    
    const clearButton = screen.getByRole('button')
    await user.click(clearButton)
    
    expect(input).toHaveValue('')
  })

  it('closes dropdown on Escape key', async () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: { suggestions: mockSuggestions },
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: { results: [], total: 0 },
      isLoading: false,
      error: null
    } as any)

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'math')
    
    await waitFor(() => {
      expect(screen.getByText('Mathematics')).toBeInTheDocument()
    })
    
    await user.keyboard('{Escape}')
    
    await waitFor(() => {
      expect(screen.queryByText('Mathematics')).not.toBeInTheDocument()
    })
  })

  it('shows no results message when no matches found', async () => {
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

    render(<SearchInput />)
    
    const input = screen.getByRole('textbox')
    await user.type(input, 'nonexistent')
    
    await waitFor(() => {
      expect(screen.getByText('No results found for "nonexistent"')).toBeInTheDocument()
    })
  })

  it('applies custom className', () => {
    vi.mocked(trpc.content.getSearchSuggestions.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)
    
    vi.mocked(trpc.content.searchContent.useQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null
    } as any)

    const { container } = render(<SearchInput className="custom-class" />)
    expect(container.firstChild).toHaveClass('custom-class')
  })
})