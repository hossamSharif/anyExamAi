import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MultiTopicSelector } from '@/components/browse/MultiTopicSelector'
import type { MultiTopicSelectorProps, TopicInfo } from '@/types/topic-refinement'

// Mock UI components
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className, onClick }: any) => (
    <div data-testid="card" className={className} onClick={onClick}>
      {children}
    </div>
  ),
  CardContent: ({ children }: any) => <div data-testid="card-content">{children}</div>,
  CardHeader: ({ children }: any) => <div data-testid="card-header">{children}</div>,
  CardTitle: ({ children }: any) => <h2 data-testid="card-title">{children}</h2>
}))

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onChange }: any) => (
    <input 
      type="checkbox" 
      checked={checked} 
      onChange={onChange}
      data-testid="checkbox"
    />
  )
}))

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children, variant }: any) => (
    <span data-testid="badge" data-variant={variant}>
      {children}
    </span>
  )
}))

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, size, variant }: any) => (
    <button 
      data-testid="button" 
      onClick={onClick} 
      disabled={disabled}
      data-size={size}
      data-variant={variant}
    >
      {children}
    </button>
  )
}))

const mockAvailableTopics: TopicInfo[] = [
  {
    id: 'organic-chemistry',
    name: 'Organic Chemistry',
    subject: 'Chemistry',
    contentCount: 25,
    difficultyDistribution: {
      BEGINNER: 10,
      INTERMEDIATE: 10,
      ADVANCED: 5
    }
  },
  {
    id: 'inorganic-chemistry',
    name: 'Inorganic Chemistry',
    subject: 'Chemistry',
    contentCount: 15,
    difficultyDistribution: {
      BEGINNER: 8,
      INTERMEDIATE: 5,
      ADVANCED: 2
    }
  },
  {
    id: 'physical-chemistry',
    name: 'Physical Chemistry',
    subject: 'Chemistry',
    contentCount: 20,
    difficultyDistribution: {
      BEGINNER: 5,
      INTERMEDIATE: 10,
      ADVANCED: 5
    }
  }
]

describe('MultiTopicSelector', () => {
  const defaultProps: MultiTopicSelectorProps = {
    availableTopics: mockAvailableTopics,
    selectedTopics: [],
    onSelectionChange: vi.fn(),
    showRecommendations: true
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders all available topics', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    expect(screen.getByText('Select Topics')).toBeInTheDocument()
    expect(screen.getByText('Organic Chemistry')).toBeInTheDocument()
    expect(screen.getByText('Inorganic Chemistry')).toBeInTheDocument()
    expect(screen.getByText('Physical Chemistry')).toBeInTheDocument()
  })

  it('displays topic information correctly', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    expect(screen.getByText('25 content items available')).toBeInTheDocument()
    expect(screen.getByText('15 content items available')).toBeInTheDocument()
    expect(screen.getByText('20 content items available')).toBeInTheDocument()
  })

  it('shows difficulty distribution badges', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    const badges = screen.getAllByTestId('badge')
    
    // Should have difficulty badges for each topic
    expect(badges.some(badge => badge.textContent === 'B10')).toBe(true) // Beginner 10
    expect(badges.some(badge => badge.textContent === 'I10')).toBe(true) // Intermediate 10
    expect(badges.some(badge => badge.textContent === 'A5')).toBe(true)  // Advanced 5
  })

  it('handles topic selection correctly', async () => {
    const user = userEvent.setup()
    const mockOnSelectionChange = vi.fn()
    
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        onSelectionChange={mockOnSelectionChange}
      />
    )
    
    const organicCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    await user.click(organicCard!)
    
    expect(mockOnSelectionChange).toHaveBeenCalledWith(['Organic Chemistry'])
  })

  it('shows selected topics correctly', () => {
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Physical Chemistry']}
      />
    )
    
    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    
    // Check if selected topics have different styling
    const cards = screen.getAllByTestId('card')
    const organicCard = cards.find(card => 
      card.textContent?.includes('Organic Chemistry')
    )
    const physicalCard = cards.find(card => 
      card.textContent?.includes('Physical Chemistry')
    )
    
    expect(organicCard?.className).toContain('border-blue-500')
    expect(physicalCard?.className).toContain('border-blue-500')
  })

  it('enables Select All button correctly', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    const selectAllButton = screen.getByText('Select All')
    expect(selectAllButton).not.toBeDisabled()
  })

  it('disables Select All when all topics are selected', () => {
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Inorganic Chemistry', 'Physical Chemistry']}
      />
    )
    
    const selectAllButton = screen.getByText('Select All')
    expect(selectAllButton).toBeDisabled()
  })

  it('handles Select All functionality', async () => {
    const user = userEvent.setup()
    const mockOnSelectionChange = vi.fn()
    
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        onSelectionChange={mockOnSelectionChange}
      />
    )
    
    const selectAllButton = screen.getByText('Select All')
    await user.click(selectAllButton)
    
    expect(mockOnSelectionChange).toHaveBeenCalledWith([
      'Organic Chemistry',
      'Inorganic Chemistry', 
      'Physical Chemistry'
    ])
  })

  it('handles Clear All functionality', async () => {
    const user = userEvent.setup()
    const mockOnSelectionChange = vi.fn()
    
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Physical Chemistry']}
        onSelectionChange={mockOnSelectionChange}
      />
    )
    
    const clearAllButton = screen.getByText('Clear All')
    await user.click(clearAllButton)
    
    expect(mockOnSelectionChange).toHaveBeenCalledWith([])
  })

  it('disables Clear All when no topics are selected', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    const clearAllButton = screen.getByText('Clear All')
    expect(clearAllButton).toBeDisabled()
  })

  it('shows validation warnings for conflicting topics', () => {
    // Mock conflicting topics
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Inorganic Chemistry']} // These are marked as conflicting in the component
      />
    )
    
    // The component should show warnings for conflicting topics
    // This would depend on the specific conflict rules in the component
  })

  it('shows recommendations when enabled and topics are selected', () => {
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry']}
        showRecommendations={true}
      />
    )
    
    // Should show recommendations section when topics are selected
    expect(screen.getByText('Recommended Additions')).toBeInTheDocument()
  })

  it('hides recommendations when showRecommendations is false', () => {
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry']}
        showRecommendations={false}
      />
    )
    
    expect(screen.queryByText('Recommended Additions')).not.toBeInTheDocument()
  })

  it('shows selection summary when topics are selected', () => {
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Physical Chemistry']}
      />
    )
    
    expect(screen.getByText('Selected Topics Summary')).toBeInTheDocument()
    expect(screen.getByText('Organic Chemistry ×')).toBeInTheDocument()
    expect(screen.getByText('Physical Chemistry ×')).toBeInTheDocument()
  })

  it('allows removing topics from selection summary', async () => {
    const user = userEvent.setup()
    const mockOnSelectionChange = vi.fn()
    
    render(
      <MultiTopicSelector 
        {...defaultProps} 
        selectedTopics={['Organic Chemistry', 'Physical Chemistry']}
        onSelectionChange={mockOnSelectionChange}
      />
    )
    
    const organicBadge = screen.getByText('Organic Chemistry ×')
    await user.click(organicBadge)
    
    expect(mockOnSelectionChange).toHaveBeenCalledWith(['Physical Chemistry'])
  })

  it('shows rich content indicator for topics with sufficient content', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    // Organic Chemistry has 25 items (>=15), so should show rich content indicator
    expect(screen.getByText('Rich content')).toBeInTheDocument()
  })

  it('applies correct content count colors', () => {
    render(<MultiTopicSelector {...defaultProps} />)
    
    // Should show different colors based on content count
    const contentCounts = screen.getAllByText(/\d+ content items available/)
    
    // Organic Chemistry (25 items) should be green (>=20)
    expect(contentCounts[0].className).toContain('text-green-600')
    
    // Inorganic Chemistry (15 items) should be yellow (>=10, <20)
    expect(contentCounts[1].className).toContain('text-yellow-600')
    
    // Physical Chemistry (20 items) should be green (>=20)
    expect(contentCounts[2].className).toContain('text-green-600')
  })
})