import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { createTRPCClient, httpBatchLink, TRPCClientError } from '@trpc/client'
import type { AppRouter } from '@/server/trpc'
import { TRPCProvider } from '@/lib/trpc'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Signed out, not an admin, bad input or not found will not change
        // on a retry, so show it at once. Network errors, timeouts, rate
        // limits and server errors still get the usual three retries in the
        // browser; the server never retries, as TanStack Query's default.
        // Better Auth UI sets its own retry rules for its auth queries.
        retry: (failureCount, error) =>
          typeof window !== 'undefined' &&
          !isFinalAnswer(error) &&
          failureCount < 3
      }
    }
  })
  const trpcClient = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: '/api/trpc' })]
  })

  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
          {children}
        </TRPCProvider>
      </QueryClientProvider>
    )
  })
}

const FINAL_STATUSES = new Set([400, 401, 403, 404])

function isFinalAnswer(error: unknown) {
  if (!(error instanceof TRPCClientError)) return false
  const status = (error.data as { httpStatus?: number } | undefined)?.httpStatus
  return status !== undefined && FINAL_STATUSES.has(status)
}
