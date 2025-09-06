import '@testing-library/jest-dom'
import { vi } from 'vitest'
import React from 'react'

// Make React available globally
global.React = React

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

// Mock Supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      getSession: vi.fn(),
      refreshSession: vi.fn(),
      resend: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}))

// Mock tRPC
vi.mock('@/lib/trpc/client', () => ({
  trpc: {
    useUtils: vi.fn(() => ({})),
    user: {
      createProfile: {
        useMutation: vi.fn(() => ({ mutate: vi.fn() })),
      },
      getProfile: {
        useQuery: vi.fn(() => ({ data: null, isError: false })),
      },
      updateLastActive: {
        useMutation: vi.fn(() => ({ mutate: vi.fn() })),
      },
    },
  },
}))

// Mock window.location
Object.defineProperty(window, 'location', {
  value: {
    search: '',
  },
  writable: true,
})

// Mock ResizeObserver for Radix UI components
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}))