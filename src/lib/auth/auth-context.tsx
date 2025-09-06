'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { User as SupabaseUser, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { AuthService } from './auth-service'
import { trpc } from '@/lib/trpc/client'
import type { AuthContextType, User } from './types'

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null)
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  
  // const utils = trpc.useUtils() // For future use with tRPC invalidation
  const createUserProfile = trpc.user.createProfile.useMutation()
  const getUserProfile = trpc.user.getProfile.useQuery(undefined, {
    enabled: !!supabaseUser && !!session,
    retry: 1,
  })

  useEffect(() => {
    let refreshTimer: NodeJS.Timeout | null = null

    // Get initial session
    const getInitialSession = async () => {
      try {
        const initialSession = await AuthService.getSession()
        setSession(initialSession)
        setSupabaseUser(initialSession?.user ?? null)
        
        if (initialSession?.user) {
          // Profile will be fetched automatically by the getUserProfile query
          
          // Set up automatic token refresh
          if (initialSession.expires_at) {
            const expiresAt = initialSession.expires_at * 1000
            const now = Date.now()
            const timeUntilRefresh = expiresAt - now - 60000 // Refresh 1 minute before expiry
            
            if (timeUntilRefresh > 0) {
              refreshTimer = setTimeout(async () => {
                try {
                  await refreshSession()
                } catch (error) {
                  console.error('Auto refresh failed:', error)
                }
              }, timeUntilRefresh)
            }
          }
        }
      } catch (error) {
        console.error('Error getting initial session:', error)
      } finally {
        setIsLoading(false)
      }
    }

    getInitialSession()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        console.log('Auth state change:', event, newSession?.user?.email)
        
        // Clear existing refresh timer
        if (refreshTimer) {
          clearTimeout(refreshTimer)
          refreshTimer = null
        }
        
        setSession(newSession)
        setSupabaseUser(newSession?.user ?? null)
        
        if (newSession?.user) {
          // Profile will be fetched automatically by the getUserProfile query
          
          // Set up new refresh timer
          if (newSession.expires_at) {
            const expiresAt = newSession.expires_at * 1000
            const now = Date.now()
            const timeUntilRefresh = expiresAt - now - 60000 // Refresh 1 minute before expiry
            
            if (timeUntilRefresh > 0) {
              refreshTimer = setTimeout(async () => {
                try {
                  await refreshSession()
                } catch (error) {
                  console.error('Auto refresh failed:', error)
                }
              }, timeUntilRefresh)
            }
          }
        } else {
          setUser(null)
        }
        
        setIsLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
      if (refreshTimer) {
        clearTimeout(refreshTimer)
      }
    }
  }, [])

  // Handle user profile data
  useEffect(() => {
    if (getUserProfile.data) {
      const dbUser = getUserProfile.data
      setUser({
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        subscription_tier: dbUser.subscription_tier as 'free' | 'premium',
        created_at: dbUser.created_at,
        last_active: dbUser.last_active,
        auth_id: dbUser.auth_id,
      })
      setIsLoading(false)
    } else if (getUserProfile.isError && supabaseUser) {
      // If user profile doesn't exist, create it
      createUserProfile.mutate({
        authId: supabaseUser.id,
        email: supabaseUser.email!,
        fullName: supabaseUser.user_metadata?.full_name,
      })
    }
  }, [getUserProfile.data, getUserProfile.isError, supabaseUser, createUserProfile])

  // Handle profile creation completion
  useEffect(() => {
    if (createUserProfile.data) {
      const dbUser = createUserProfile.data
      setUser({
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        subscription_tier: dbUser.subscription_tier as 'free' | 'premium',
        created_at: dbUser.created_at,
        last_active: dbUser.last_active,
        auth_id: dbUser.auth_id,
      })
      setIsLoading(false)
    }
  }, [createUserProfile.data])

  const login = async (email: string, password: string) => {
    setIsLoading(true)
    try {
      await AuthService.signIn(email, password)
      // Session will be updated via the auth state change listener
    } catch (error) {
      setIsLoading(false)
      throw error
    }
  }

  const logout = async () => {
    setIsLoading(true)
    try {
      await AuthService.signOut()
      setUser(null)
      setSupabaseUser(null)
      setSession(null)
    } catch (error) {
      console.error('Error during logout:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const refreshSession = async () => {
    try {
      const { session: newSession } = await AuthService.refreshSession()
      setSession(newSession)
      setSupabaseUser(newSession?.user ?? null)
    } catch (error) {
      console.error('Error refreshing session:', error)
      throw error
    }
  }

  const value: AuthContextType = {
    user,
    supabaseUser,
    session,
    isLoading,
    login,
    logout,
    refreshSession,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}