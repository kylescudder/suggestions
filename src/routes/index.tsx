import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '@/components/HomePage'

export const Route = createFileRoute('/')({
  // `?view=admin` opens the dashboard; sign-in returns here with it.
  validateSearch: (search: Record<string, unknown>): { view?: 'admin' } =>
    search.view === 'admin' ? { view: 'admin' } : {},
  component: HomePage
})
