import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginForm } from '@/components/forms/LoginForm'

// Mock the auth hook
vi.mock('@/lib/auth', () => ({
  useAuth: vi.fn(() => ({
    login: vi.fn(),
    user: null,
    isLoading: false,
  })),
}))

describe('LoginForm', () => {
  const user = userEvent.setup()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders login form fields', () => {
    render(<LoginForm />)

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
    expect(screen.getByText(/forgot your password/i)).toBeInTheDocument()
  })

  it('validates email field', async () => {
    render(<LoginForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    
    await user.type(emailInput, 'invalid-email')
    await user.tab()

    await waitFor(() => {
      expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument()
    })
  })

  it('validates password field', async () => {
    render(<LoginForm />)

    const passwordInput = screen.getByLabelText(/password/i)
    
    await user.type(passwordInput, '12345')
    await user.tab()

    await waitFor(() => {
      expect(screen.getByText(/password must be at least 6 characters/i)).toBeInTheDocument()
    })
  })

  it('disables submit button when form is invalid', () => {
    render(<LoginForm />)

    const submitButton = screen.getByRole('button', { name: /sign in/i })
    expect(submitButton).toBeDisabled()
  })

  it('enables submit button when form is valid', async () => {
    render(<LoginForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/password/i)
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'password123')

    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /sign in/i })
      expect(submitButton).toBeEnabled()
    })
  })

  it('calls login function on form submission', async () => {
    const { useAuth } = await import('@/lib/auth')
    const mockLogin = vi.fn()
    
    vi.mocked(useAuth).mockReturnValue({
      login: mockLogin as any,
      user: null,
      supabaseUser: null,
      session: null,
      isLoading: false,
      logout: vi.fn(),
      refreshSession: vi.fn(),
    })

    render(<LoginForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/password/i)
    const submitButton = screen.getByRole('button', { name: /sign in/i })
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'password123')
    await user.click(submitButton)

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('test@example.com', 'password123')
    })
  })

  it('shows error message on login failure', async () => {
    const { useAuth } = await import('@/lib/auth')
    const mockLogin = vi.fn().mockRejectedValue(new Error('Invalid credentials'))
    
    vi.mocked(useAuth).mockReturnValue({
      login: mockLogin as any,
      user: null,
      supabaseUser: null,
      session: null,
      isLoading: false,
      logout: vi.fn(),
      refreshSession: vi.fn(),
    })

    render(<LoginForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/password/i)
    const submitButton = screen.getByRole('button', { name: /sign in/i })
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'wrongpassword')
    await user.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/invalid credentials/i)).toBeInTheDocument()
    })
  })

  it('shows loading state during login', async () => {
    const { useAuth } = await import('@/lib/auth')
    const mockLogin = vi.fn(() => new Promise(resolve => setTimeout(resolve, 100)))
    
    vi.mocked(useAuth).mockReturnValue({
      login: mockLogin as any,
      user: null,
      supabaseUser: null,
      session: null,
      isLoading: false,
      logout: vi.fn(),
      refreshSession: vi.fn(),
    })

    render(<LoginForm />)

    const emailInput = screen.getByLabelText(/email address/i)
    const passwordInput = screen.getByLabelText(/password/i)
    const submitButton = screen.getByRole('button', { name: /sign in/i })
    
    await user.type(emailInput, 'test@example.com')
    await user.type(passwordInput, 'password123')
    await user.click(submitButton)

    expect(screen.getByText(/signing in/i)).toBeInTheDocument()
  })
})