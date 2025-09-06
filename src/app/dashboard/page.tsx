'use client'

import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useRouter } from 'next/navigation'
import { trpc } from '@/lib/trpc/client'

export default function DashboardPage() {
  const { user, supabaseUser, session, logout, isLoading } = useAuth()
  const router = useRouter()
  const updateLastActive = trpc.user.updateLastActive.useMutation()

  const handleLogout = async () => {
    try {
      await logout()
      router.push('/login')
    } catch (error) {
      console.error('Logout error:', error)
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900 mx-auto"></div>
          <p className="mt-4">Loading...</p>
        </div>
      </div>
    )
  }

  if (!supabaseUser || !session) {
    router.push('/login')
    return null
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <Button onClick={handleLogout} variant="outline">
            Logout
          </Button>
        </div>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Welcome!</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <p className="text-gray-600">
                  You are successfully logged in as: <strong>{user?.email || supabaseUser.email}</strong>
                </p>
                {user?.name && (
                  <p className="text-gray-600">
                    Name: <strong>{user.name}</strong>
                  </p>
                )}
                <p className="text-sm text-gray-500">
                  Email verified: {supabaseUser.email_confirmed_at ? 'Yes' : 'No'}
                </p>
                <p className="text-sm text-gray-500">
                  Subscription: <strong className="capitalize">{user?.subscription_tier || 'Free'}</strong>
                </p>
                {user?.last_active && (
                  <p className="text-sm text-gray-500">
                    Last active: {new Date(user.last_active).toLocaleString()}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Session Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <p><strong>User ID:</strong> {supabaseUser.id}</p>
                <p><strong>Session expires:</strong> {session.expires_at ? new Date(session.expires_at * 1000).toLocaleString() : 'Unknown'}</p>
                <p><strong>Provider:</strong> {supabaseUser.app_metadata?.provider || 'email'}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}