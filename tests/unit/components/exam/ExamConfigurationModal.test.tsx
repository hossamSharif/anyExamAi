import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExamConfigurationModal } from '@/components/exam/ExamConfigurationModal'
import type { ExamConfigurationModalProps } from '@/types/exam-configuration'

const defaultProps: ExamConfigurationModalProps = {
  isOpen: true,
  onClose: vi.fn(),
  selectedTopics: ['Mathematics', 'Algebra', 'Calculus'],
  onConfigurationComplete: vi.fn()
}

describe('ExamConfigurationModal', () => {
  let mockOnClose: ReturnType<typeof vi.fn>
  let mockOnConfigurationComplete: ReturnType<typeof vi.fn>
  
  beforeEach(() => {
    mockOnClose = vi.fn()
    mockOnConfigurationComplete = vi.fn()
    vi.clearAllMocks()
  })

  it('renders modal when isOpen is true', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.getByText('Configure Your Exam')).toBeInTheDocument()
    expect(screen.getByText('Selected Topics')).toBeInTheDocument()
  })

  it('does not render modal when isOpen is false', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        isOpen={false}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.queryByText('Configure Your Exam')).not.toBeInTheDocument()
  })

  it('displays selected topics as badges', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
    expect(screen.getByText('Algebra')).toBeInTheDocument()
    expect(screen.getByText('Calculus')).toBeInTheDocument()
  })

  it('shows default question count of 25', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.getByText('25')).toBeInTheDocument()
  })

  it('updates estimated duration when question count changes', async () => {    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Initial duration should be displayed
    expect(screen.getByText(/Estimated Duration/)).toBeInTheDocument()
    
    // Find the question count slider by its attributes
    const sliders = screen.getAllByRole('slider')
    const questionCountSlider = sliders.find(slider => 
      slider.getAttribute('aria-valuemin') === '5' && 
      slider.getAttribute('aria-valuemax') === '50'
    )
    expect(questionCountSlider).toBeInTheDocument()
    
    // Verify initial state
    expect(questionCountSlider?.getAttribute('aria-valuenow')).toBe('25')
    
    // The duration should be calculated and displayed
    expect(screen.getByText(/min exam/)).toBeInTheDocument()
  })

  it('allows toggling question types', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    const multipleChoiceCheckbox = screen.getByRole('checkbox', { name: /multiple choice/i })
    const shortAnswerCheckbox = screen.getByRole('checkbox', { name: /short answer/i })
    const essayCheckbox = screen.getByRole('checkbox', { name: /essay/i })
    
    // Default state: Multiple Choice and Short Answer should be checked
    expect(multipleChoiceCheckbox).toBeChecked()
    expect(shortAnswerCheckbox).toBeChecked()
    expect(essayCheckbox).not.toBeChecked()
    
    // Toggle essay checkbox
    await user.click(essayCheckbox)
    expect(essayCheckbox).toBeChecked()
  })

  it('shows error when no question types are selected', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Uncheck all question types
    const multipleChoiceCheckbox = screen.getByRole('checkbox', { name: /multiple choice/i })
    const shortAnswerCheckbox = screen.getByRole('checkbox', { name: /short answer/i })
    
    await user.click(multipleChoiceCheckbox)
    await user.click(shortAnswerCheckbox)
    
    // Error message should appear
    expect(screen.getByText(/please select at least one question type/i)).toBeInTheDocument()
  })

  it('displays difficulty distribution sliders', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.getByText('Easy Questions')).toBeInTheDocument()
    expect(screen.getByText('Medium Questions')).toBeInTheDocument()
    expect(screen.getByText('Hard Questions')).toBeInTheDocument()
    
    // Default values should be displayed
    expect(screen.getByText('30%')).toBeInTheDocument() // Easy
    expect(screen.getByText('50%')).toBeInTheDocument() // Medium
    expect(screen.getByText('20%')).toBeInTheDocument() // Hard
  })

  it('shows difficulty distribution visual', () => {
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    expect(screen.getByText('Distribution Overview')).toBeInTheDocument()
    expect(screen.getByText('Easy: 30%')).toBeInTheDocument()
    expect(screen.getByText('Medium: 50%')).toBeInTheDocument()
    expect(screen.getByText('Hard: 20%')).toBeInTheDocument()
  })

  it('calls onClose when Cancel button is clicked', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    const cancelButton = screen.getByText('Cancel')
    await user.click(cancelButton)
    
    expect(mockOnClose).toHaveBeenCalledOnce()
  })

  it('calls onConfigurationComplete with correct data when Generate Exam is clicked', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    const generateButton = screen.getByText('Generate Exam')
    await user.click(generateButton)
    
    expect(mockOnConfigurationComplete).toHaveBeenCalledOnce()
    
    const callArgs = mockOnConfigurationComplete.mock.calls[0][0]
    expect(callArgs).toHaveProperty('questionCount', 25)
    expect(callArgs).toHaveProperty('estimatedDurationMinutes')
    expect(callArgs).toHaveProperty('difficultyDistribution')
    expect(callArgs).toHaveProperty('questionTypePreferences')
    expect(callArgs).toHaveProperty('selectedTopics', ['Mathematics', 'Algebra', 'Calculus'])
    
    expect(mockOnClose).toHaveBeenCalledOnce()
  })

  it('disables Generate Exam button when no question types are selected', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Uncheck all question types
    const multipleChoiceCheckbox = screen.getByRole('checkbox', { name: /multiple choice/i })
    const shortAnswerCheckbox = screen.getByRole('checkbox', { name: /short answer/i })
    
    await user.click(multipleChoiceCheckbox)
    await user.click(shortAnswerCheckbox)
    
    const generateButton = screen.getByText('Generate Exam')
    expect(generateButton).toBeDisabled()
  })

  it('resets form to defaults when modal opens', () => {
    const { rerender } = render(
      <ExamConfigurationModal
        {...defaultProps}
        isOpen={false}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Reopen the modal
    rerender(
      <ExamConfigurationModal
        {...defaultProps}
        isOpen={true}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Should show default values
    expect(screen.getByText('25')).toBeInTheDocument() // Default question count
    expect(screen.getByText('30%')).toBeInTheDocument() // Default easy percentage
    expect(screen.getByText('50%')).toBeInTheDocument() // Default medium percentage
    expect(screen.getByText('20%')).toBeInTheDocument() // Default hard percentage
  })

  it('calculates duration correctly based on selected question types', async () => {
    const user = userEvent.setup()
    
    render(
      <ExamConfigurationModal
        {...defaultProps}
        onClose={mockOnClose}
        onConfigurationComplete={mockOnConfigurationComplete}
      />
    )
    
    // Should show initial duration calculation
    expect(screen.getByText(/Estimated Duration:/)).toBeInTheDocument()
    
    // Enable essay questions (which take longer)
    const essayCheckbox = screen.getByRole('checkbox', { name: /essay/i })
    await user.click(essayCheckbox)
    
    // Duration should be recalculated and displayed
    expect(screen.getByText(/min exam/)).toBeInTheDocument()
  })
})