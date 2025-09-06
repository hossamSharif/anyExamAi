import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Home from '@/app/page'

// Mock Next.js components
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('Landing Page', () => {
  it('renders main heading correctly', () => {
    render(<Home />)

    expect(screen.getByText('AnyExam AI')).toBeInTheDocument()
    expect(screen.getByText('Student Portal')).toBeInTheDocument()
  })

  it('displays the main value proposition', () => {
    render(<Home />)

    expect(
      screen.getByText(/Transform your documents into personalized exams with AI/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Upload your study materials and get instant, adaptive assessments/)
    ).toBeInTheDocument()
  })

  it('renders authentication buttons', () => {
    render(<Home />)

    const signInButton = screen.getByRole('link', { name: /sign in to your account/i })
    const createAccountButton = screen.getByRole('link', { name: /create free account/i })

    expect(signInButton).toBeInTheDocument()
    expect(signInButton).toHaveAttribute('href', '/login')

    expect(createAccountButton).toBeInTheDocument()
    expect(createAccountButton).toHaveAttribute('href', '/register')
  })

  it('displays quick stats section', () => {
    render(<Home />)

    expect(screen.getByText('AI-Powered')).toBeInTheDocument()
    expect(screen.getByText('Smart exam generation')).toBeInTheDocument()
    expect(screen.getByText('Instant')).toBeInTheDocument()
    expect(screen.getByText('Real-time feedback')).toBeInTheDocument()
    expect(screen.getByText('Adaptive')).toBeInTheDocument()
    expect(screen.getByText('Personalized learning')).toBeInTheDocument()
  })

  it('renders all feature cards', () => {
    render(<Home />)

    // Feature titles
    expect(screen.getByText('Document Upload')).toBeInTheDocument()
    expect(screen.getByText('AI-Generated Questions')).toBeInTheDocument()
    expect(screen.getByText('Instant Feedback')).toBeInTheDocument()
    expect(screen.getByText('Progress Tracking')).toBeInTheDocument()
    expect(screen.getByText('Adaptive Learning')).toBeInTheDocument()
    expect(screen.getByText('Study Analytics')).toBeInTheDocument()

    // Feature descriptions
    expect(
      screen.getByText(/Upload PDFs, Word docs, or text files to generate exams automatically/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Multiple choice, true\/false, and short answer questions tailored to your content/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Get immediate results with detailed explanations and learning insights/)
    ).toBeInTheDocument()
  })

  it('displays "How It Works" section', () => {
    render(<Home />)

    expect(screen.getByText('How It Works')).toBeInTheDocument()

    // Steps
    expect(screen.getByText('Upload Documents')).toBeInTheDocument()
    expect(screen.getByText('AI Creates Exams')).toBeInTheDocument()
    expect(screen.getByText('Learn & Improve')).toBeInTheDocument()

    // Step descriptions
    expect(
      screen.getByText(/Upload your study materials, notes, or textbook chapters/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Our AI analyzes your content and generates personalized questions/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Take exams, get instant feedback, and track your progress/)
    ).toBeInTheDocument()
  })

  it('has final call-to-action section', () => {
    render(<Home />)

    expect(screen.getByText('Ready to Start Learning?')).toBeInTheDocument()
    expect(
      screen.getByText(/Join thousands of students using AI to enhance their study experience/)
    ).toBeInTheDocument()

    const ctaButton = screen.getByRole('link', { name: /get started free/i })
    expect(ctaButton).toBeInTheDocument()
    expect(ctaButton).toHaveAttribute('href', '/register')
  })

  it('uses proper semantic HTML structure', () => {
    render(<Home />)

    // Should have proper heading hierarchy
    const h1Elements = screen.getAllByRole('heading', { level: 1 })
    expect(h1Elements).toHaveLength(1)

    const h2Elements = screen.getAllByRole('heading', { level: 2 })
    expect(h2Elements.length).toBeGreaterThan(0)

    const h3Elements = screen.getAllByRole('heading', { level: 3 })
    expect(h3Elements.length).toBeGreaterThan(0)
  })

  it('has proper link structure', () => {
    render(<Home />)

    const links = screen.getAllByRole('link')
    
    // Should have multiple links (auth buttons + CTA)
    expect(links.length).toBeGreaterThanOrEqual(3)

    // All links should have proper href attributes
    links.forEach(link => {
      expect(link).toHaveAttribute('href')
      const href = link.getAttribute('href')
      expect(href).toMatch(/^\//)
    })
  })

  it('contains responsive design classes', () => {
    const { container } = render(<Home />)
    const html = container.innerHTML

    // Should contain responsive utility classes
    expect(html).toMatch(/md:/)
    expect(html).toMatch(/sm:/)
    expect(html).toMatch(/lg:/)
  })

  it('has proper gradient background', () => {
    const { container } = render(<Home />)

    const mainDiv = container.firstChild as HTMLElement
    expect(mainDiv).toHaveClass('bg-gradient-to-br')
    expect(mainDiv).toHaveClass('from-blue-50')
    expect(mainDiv).toHaveClass('to-indigo-100')
  })

  it('displays numbered steps correctly', () => {
    render(<Home />)

    // Check for numbered steps in "How It Works" section
    const step1 = screen.getByText('1')
    const step2 = screen.getByText('2')
    const step3 = screen.getByText('3')

    expect(step1).toBeInTheDocument()
    expect(step2).toBeInTheDocument()
    expect(step3).toBeInTheDocument()

    // These should be in circular elements
    expect(step1.closest('div')).toHaveClass('rounded-full')
    expect(step2.closest('div')).toHaveClass('rounded-full')
    expect(step3.closest('div')).toHaveClass('rounded-full')
  })

  it('has accessible color contrast', () => {
    render(<Home />)

    // Main heading should have proper text color
    const mainHeading = screen.getByText('AnyExam AI')
    expect(mainHeading).toHaveClass('text-gray-900')

    // Blue accent text should be visible
    const studentPortal = screen.getByText('Student Portal')
    expect(studentPortal).toHaveClass('text-blue-600')
  })
})