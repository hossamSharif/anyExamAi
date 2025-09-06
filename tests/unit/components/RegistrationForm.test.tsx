import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RegistrationForm } from '@/components/forms/RegistrationForm'

// Mock the auth service
vi.mock('@/lib/auth', () => ({
  AuthService: {
    register: vi.fn(),
  },
}))

describe('RegistrationForm', () => {
  const user = userEvent.setup()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders registration form fields', () => {
    render(<RegistrationForm />)

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument()
  })

  it('validates email field', async () => {
    render(<RegistrationForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    
    await user.type(emailInput, 'invalid-email')
    await user.tab()

    await waitFor(() => {
      expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument()
    })
  })

  it('validates password strength requirements', async () => {
    render(<RegistrationForm />)

    const passwordInput = screen.getByLabelText(/^password$/i)
    
    await user.type(passwordInput, 'weak')

    await waitFor(() => {
      expect(screen.getByText(/password must contain at least one/i)).toBeInTheDocument()
    })
  })

  it('validates password confirmation match', async () => {
    render(<RegistrationForm />)

    const passwordInput = screen.getByLabelText(/^password$/i)
    const confirmPasswordInput = screen.getByLabelText(/confirm password/i)
    
    await user.type(passwordInput, 'StrongPass123')
    await user.type(confirmPasswordInput, 'DifferentPass123')
    await user.tab()

    await waitFor(() => {
      expect(screen.getByText(/passwords don't match/i)).toBeInTheDocument()
    })
  })

  it('shows password strength indicator', async () => {
    render(<RegistrationForm />)

    const passwordInput = screen.getByLabelText(/^password$/i)
    
    await user.type(passwordInput, 'StrongPass123!')

    await waitFor(() => {
      expect(screen.getByText(/password strength:/i)).toBeInTheDocument()
      expect(screen.getByText(/strong/i)).toBeInTheDocument()
    })
  })

  it('disables submit button when form is invalid', () => {
    render(<RegistrationForm />)

    const submitButton = screen.getByRole('button', { name: /create account/i })
    expect(submitButton).toBeDisabled()
  })

  it('enables submit button when form is valid', async () => {
    render(<RegistrationForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/^password$/i)
    const confirmPasswordInput = screen.getByLabelText(/confirm password/i)
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'StrongPass123!')
    await user.type(confirmPasswordInput, 'StrongPass123!')

    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /create account/i })
      expect(submitButton).toBeEnabled()
    })
  })

  it('shows success message after successful registration', async () => {
    const { AuthService } = await import('@/lib/auth')
    
    vi.mocked(AuthService.register).mockResolvedValueOnce({
      user: { id: '1', email: 'test@example.com', email_confirmed_at: null as any },
      session: null,
    } as any)

    render(<RegistrationForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/^password$/i)
    const confirmPasswordInput = screen.getByLabelText(/confirm password/i)
    const submitButton = screen.getByRole('button', { name: /create account/i })
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'StrongPass123!')
    await user.type(confirmPasswordInput, 'StrongPass123!')
    await user.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/registration successful/i)).toBeInTheDocument()
      expect(screen.getByText(/verification email/i)).toBeInTheDocument()
    })
  })

  it('shows error message on registration failure', async () => {
    const { AuthService } = await import('@/lib/auth')
    
    vi.mocked(AuthService.register).mockRejectedValueOnce(
      new Error('User already registered')
    )

    render(<RegistrationForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/^password$/i)
    const confirmPasswordInput = screen.getByLabelText(/confirm password/i)
    const submitButton = screen.getByRole('button', { name: /create account/i })
    
    await user.type(emailInput, 'existing@example.com')
    await user.type(passwordInput, 'StrongPass123!')
    await user.type(confirmPasswordInput, 'StrongPass123!')
    await user.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/user already registered/i)).toBeInTheDocument()
    })
  })
})