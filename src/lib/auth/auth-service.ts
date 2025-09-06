import { supabase } from '@/lib/supabase'
import type { AuthError } from '@supabase/supabase-js'

export class AuthService {
  /**
   * Register a new user with email and password
   */
  static async register(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    })

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }

    return data
  }

  /**
   * Sign in with email and password
   */
  static async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }

    return data
  }

  /**
   * Sign out current user
   */
  static async signOut() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }
  }

  /**
   * Get current session
   */
  static async getSession() {
    const { data: { session }, error } = await supabase.auth.getSession()

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }

    return session
  }

  /**
   * Refresh current session
   */
  static async refreshSession() {
    const { data, error } = await supabase.auth.refreshSession()

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }

    return data
  }

  /**
   * Resend email verification
   */
  static async resendVerification(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    })

    if (error) {
      throw new Error(this.getAuthErrorMessage(error))
    }
  }

  /**
   * Convert Supabase auth errors to user-friendly messages
   */
  private static getAuthErrorMessage(error: AuthError): string {
    switch (error.message) {
      case 'Invalid login credentials':
        return 'Invalid email or password'
      case 'Email not confirmed':
        return 'Please check your email and click the verification link'
      case 'User already registered':
        return 'An account with this email already exists'
      case 'Password should be at least 6 characters':
        return 'Password must be at least 6 characters long'
      default:
        return error.message || 'An authentication error occurred'
    }
  }
}