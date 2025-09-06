import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TopicRefinementModal } from '@/components/browse/TopicRefinementModal'
import { trpc } from '@/lib/trpc/client'
import type { TopicRefinementModalProps } from '@/types/topic-refinement'

// Mock tRPC client
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    content: {
      getTopicRefinement: {
        useQuery: vi.fn()
      },
      getTopicRecommendations: {
        useQuery: vi.fn()
      }
    }
  }
}))

// Mock the UI components
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: any) => open ? <div data-testid="dialog">{children}</div> : null,
  DialogContent: ({ children }: any) => <div data-testid="dialog-content">{children}</div>,
  DialogHeader: ({ children }: any) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }: any) => <h1 data-testid="dialog-title">{children}</h1>,
  DialogDescription: ({ children }: any) => <p data-testid="dialog-description">{children}</p>
}))

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className, onClick }: any) => (
    <div data-testid="card" className={className} onClick={onClick}>
      {children}
    </div>
  ),
  CardContent: ({ children }: any) => <div data-testid="card-content">{children}</div>,
  CardHeader: ({ children }: any) => <div data-testid="card-header">{children}</div>,
  CardTitle: ({ children }: any) => <h2 data-testid="card-title">{children}</h2>,
  CardDescription: ({ children }: any) => <p data-testid="card-description">{children}</p>
}))

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, variant }: any) => (
    <button 
      data-testid="button" 
      onClick={onClick} 
      disabled={disabled}
      data-variant={variant}
    >
      {children}
    </button>
  )
}))

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children, variant }: any) => (
    <span data-testid="badge" data-variant={variant}>
      {children}
    </span>
  )
}))

const mockTopicRefinementData = {
  analysis: {
    subject: 'Chemistry',
    specificity: 'GENERAL' as const,
    specificityScore: 0.3,
    availableTopics: [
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
        contentCount: 20,
        difficultyDistribution: {
          BEGINNER: 8,
          INTERMEDIATE: 8,
          ADVANCED: 4
        }
      }
    ],
    recommendedRefinement: true
  },
  recommendations: [
    {
      topics: ['Organic Chemistry', 'Inorganic Chemistry'],
      reason: 'POPULAR_COMBINATION' as const,
      confidence: 0.8,
      description: 'These topics are frequently studied together'
    }
  ],
  popularCombinations: [
    {
      topics: ['Organic Chemistry', 'Inorganic Chemistry'],
      frequency: 85,
      description: 'Most popular combination for chemistry students'
    }
  ]
}

const mockDynamicRecommendations = {
  recommendations: [
    {
      topics: ['Physical Chemistry'],
      reason: 'CONTENT_SIMILARITY' as const,
      confidence: 0.7,
      description: 'Topics that complement your current selection'
    }
  ]
}

describe('TopicRefinementModal', () => {
  const defaultProps: TopicRefinementModalProps = {
    isOpen: true,
    onClose: vi.fn(),
    subject: 'Chemistry',
    onTopicsSelected: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    
    // Mock successful tRPC queries by default
    ;(trpc.content.getTopicRefinement.useQuery as any).mockReturnValue({
      data: mockTopicRefinementData,
      isLoading: false
    })
    
    ;(trpc.content.getTopicRecommendations.useQuery as any).mockReturnValue({
      data: mockDynamicRecommendations
    })
  })

  it('renders loading state when data is loading', () => {
    ;(trpc.content.getTopicRefinement.useQuery as any).mockReturnValue({
      data: null,
      isLoading: true
    })

    render(<TopicRefinementModal {...defaultProps} />)
    
    expect(screen.getByText('Analyzing available topics...')).toBeInTheDocument()
  })

  it('renders modal with topic refinement data', () => {
    render(<TopicRefinementModal {...defaultProps} />)
    
    expect(screen.getByTestId('dialog')).toBeInTheDocument()
    expect(screen.getByText('Refine Your Topic Selection')).toBeInTheDocument()
    expect(screen.getByText(/We found 2 specific topics/)).toBeInTheDocument()
    expect(screen.getByText('Subject Analysis')).toBeInTheDocument()
    expect(screen.getByText('Available Topics')).toBeInTheDocument()
  })

  it('displays available topics correctly', () => {
    render(<TopicRefinementModal {...defaultProps} />)
    
    expect(screen.getByText('Organic Chemistry')).toBeInTheDocument()
    expect(screen.getByText('Inorganic Chemistry')).toBeInTheDocument()
    expect(screen.getByText('25 content items')).toBeInTheDocument()
    expect(screen.getByText('20 content items')).toBeInTheDocument()
  })

  it('allows topic selection by clicking cards', async () => {
    const user = userEvent.setup()
    render(<TopicRefinementModal {...defaultProps} />)
    
    const organicChemistryCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    
    await user.click(organicChemistryCard!)
    
    expect(screen.getByText('Your Selection')).toBeInTheDocument()
    expect(screen.getByText(/1 topic selected/)).toBeInTheDocument()
  })

  it('displays popular combinations', () => {
    render(<TopicRefinementModal {...defaultProps} />)
    
    expect(screen.getByText('Popular Combinations')).toBeInTheDocument()
    expect(screen.getByText('85% choose this')).toBeInTheDocument()
    expect(screen.getByText('Most popular combination for chemistry students')).toBeInTheDocument()
  })

  it('shows dynamic recommendations after topic selection', async () => {
    const user = userEvent.setup()
    render(<TopicRefinementModal {...defaultProps} />)
    
    // Select a topic first
    const organicChemistryCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    await user.click(organicChemistryCard!)
    
    // Check if dynamic recommendations appear
    expect(screen.getByText('Recommended for You')).toBeInTheDocument()
    expect(screen.getByText('Physical Chemistry')).toBeInTheDocument()
  })

  it('enables proceed button when topics are selected', async () => {
    const user = userEvent.setup()
    render(<TopicRefinementModal {...defaultProps} />)
    
    // Initially, proceed button should be disabled
    const proceedButtons = screen.getAllByTestId('button').filter(btn => 
      btn.textContent?.includes('Generate Exam')
    )
    expect(proceedButtons[0]).toBeDisabled()
    
    // Select a topic
    const organicChemistryCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    await user.click(organicChemistryCard!)
    
    // Now proceed button should be enabled
    await waitFor(() => {
      expect(proceedButtons[0]).not.toBeDisabled()
    })
  })

  it('calls onTopicsSelected when proceeding with selection', async () => {
    const user = userEvent.setup()
    const mockOnTopicsSelected = vi.fn()
    
    render(
      <TopicRefinementModal 
        {...defaultProps} 
        onTopicsSelected={mockOnTopicsSelected}
      />
    )
    
    // Select a topic
    const organicChemistryCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    await user.click(organicChemistryCard!)
    
    // Click proceed button
    const proceedButtons = screen.getAllByTestId('button').filter(btn => 
      btn.textContent?.includes('Generate Exam')
    )
    await user.click(proceedButtons[0])
    
    expect(mockOnTopicsSelected).toHaveBeenCalledWith(['Organic Chemistry'])
  })

  it('handles skip refinement option', async () => {
    const user = userEvent.setup()
    const mockOnTopicsSelected = vi.fn()
    
    render(
      <TopicRefinementModal 
        {...defaultProps} 
        onTopicsSelected={mockOnTopicsSelected}
      />
    )
    
    const skipButton = screen.getByText('Skip - Use General Subject')
    await user.click(skipButton)
    
    expect(mockOnTopicsSelected).toHaveBeenCalledWith([])
  })

  it('handles error state when analysis fails', () => {
    ;(trpc.content.getTopicRefinement.useQuery as any).mockReturnValue({
      data: null,
      isLoading: false
    })

    render(<TopicRefinementModal {...defaultProps} />)
    
    expect(screen.getByText('Topic Analysis Unavailable')).toBeInTheDocument()
    expect(screen.getByText(/Unable to analyze topics/)).toBeInTheDocument()
  })

  it('allows removing selected topics by clicking them again', async () => {
    const user = userEvent.setup()
    render(<TopicRefinementModal {...defaultProps} />)
    
    // Select a topic
    const organicChemistryCard = screen.getByText('Organic Chemistry').closest('[data-testid="card"]')
    await user.click(organicChemistryCard!)
    
    expect(screen.getByText('Your Selection')).toBeInTheDocument()
    
    // Click the selected topic badge to remove it
    const selectedBadge = screen.getByText(/Organic Chemistry ×/)
    await user.click(selectedBadge)
    
    expect(screen.queryByText('Your Selection')).not.toBeInTheDocument()
  })

  it('applies popular combination when select button is clicked', async () => {
    const user = userEvent.setup()
    render(<TopicRefinementModal {...defaultProps} />)
    
    const selectButton = screen.getByText('Select')
    await user.click(selectButton)
    
    expect(screen.getByText('Your Selection')).toBeInTheDocument()
    expect(screen.getByText(/2 topics selected/)).toBeInTheDocument()
  })

  it('closes modal when cancel is clicked', async () => {
    const user = userEvent.setup()
    const mockOnClose = vi.fn()
    
    render(
      <TopicRefinementModal 
        {...defaultProps} 
        onClose={mockOnClose}
      />
    )
    
    const cancelButton = screen.getByText('Cancel')
    await user.click(cancelButton)
    
    expect(mockOnClose).toHaveBeenCalled()
  })
})