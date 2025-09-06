import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { AuthProvider, useAuth } from '@/lib/auth'
import { ReactNode } from 'react'
import { TRPCProvider } from '@/lib/trpc/provider'

// Mock components
const wrapper = ({ children }: { children: ReactNode }) => (
  <TRPCProvider>
    <AuthProvider>
      {children}
    </AuthProvider>
  </TRPCProvider>
)

describe('useAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('throws error when used outside AuthProvider', () => {
    expect(() => {
      renderHook(() => useAuth())
    }).toThrow('useAuth must be used within an AuthProvider')
  })

  it('provides initial auth state', () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBe(null)
    expect(result.current.supabaseUser).toBe(null)
    expect(result.current.session).toBe(null)
    expect(result.current.isLoading).toBe(true)
    expect(typeof result.current.login).toBe('function')
    expect(typeof result.current.logout).toBe('function')
    expect(typeof result.current.refreshSession).toBe('function')
  })

  it('handles login success', async () => {
    const { supabase } = await import('@/lib/supabase')
    
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: {
        user: { id: '1', email: 'test@example.com' } as any,
        session: { access_token: 'token' } as any,
      },
      error: null,
    } as any)

    const { result } = renderHook(() => useAuth(), { wrapper })

    await result.current.login('test@example.com', 'password')

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password',
    })
  })

  it('handles login error', async () => {
    const { supabase } = await import('@/lib/supabase')
    
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid credentials' } as any,
    } as any)

    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(
      result.current.login('test@example.com', 'wrongpassword')
    ).rejects.toThrow('Invalid credentials')
  })

  it('handles logout', async () => {
    const { supabase } = await import('@/lib/supabase')
    
    vi.mocked(supabase.auth.signOut).mockResolvedValue({
      error: null,
    })

    const { result } = renderHook(() => useAuth(), { wrapper })

    await result.current.logout()

    expect(supabase.auth.signOut).toHaveBeenCalled()
  })

  it('handles session refresh', async () => {
    const { supabase } = await import('@/lib/supabase')
    
    vi.mocked(supabase.auth.refreshSession).mockResolvedValue({
      data: {
        user: { id: '1', email: 'test@example.com' } as any,
        session: { access_token: 'new_token' } as any,
      },
      error: null,
    } as any)

    const { result } = renderHook(() => useAuth(), { wrapper })

    await result.current.refreshSession()

    expect(supabase.auth.refreshSession).toHaveBeenCalled()
  })
})