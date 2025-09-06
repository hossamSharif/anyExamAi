'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { httpBatchLink } from '@trpc/client'
import { useState } from 'react'
import superjson from 'superjson'
import { createBrowserClient } from '@supabase/ssr'
import { config } from '@/lib/config'
import { trpc } from './client'

function getBaseUrl() {
  if (typeof window !== 'undefined') return ''
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return `http://localhost:${process.env.PORT ?? 3000}`
}

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000, // 5 minutes
        retry: (failureCount, error: any) => {
          // Don't retry on 4xx errors (client errors)
          if (error?.data?.code >= 400 && error?.data?.code < 500) {
            return false
          }
          return failureCount < 3
        },
      },
      mutations: {
        retry: (failureCount, error: any) => {
          // Don't retry mutations on client errors
          if (error?.data?.code >= 400 && error?.data?.code < 500) {
            return false
          }
          return failureCount < 1
        },
      },
    },
  }))

  const [trpcClient] = useState(() => {
    const supabase = createBrowserClient(
      config.supabase.url,
      config.supabase.anonKey
    )

    return trpc.createClient({
      links: [
        httpBatchLink({
          url: `${getBaseUrl()}/api/trpc`,
          transformer: superjson,
          async headers() {
            const { data: { session } } = await supabase.auth.getSession()
            
            return {
              authorization: session?.access_token ? `Bearer ${session.access_token}` : '',
            }
          },
        }),
      ],
    })
  })

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  )
}