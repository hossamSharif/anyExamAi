import type { User as SupabaseUser, Session } from '@supabase/supabase-js'

export interface User {
  id: string
  email: string
  name: string | null
  subscription_tier: 'free' | 'premium'
  created_at: Date
  last_active: Date
  auth_id: string
}

export interface AuthStore {
  user: User | null
  session: Session | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

export interface AuthContextType extends AuthStore {
  supabaseUser: SupabaseUser | null
}