import { createRootRoute } from '@tanstack/react-router'
import styles from '@/styles.css?url'
import { RootComponent, RootDocument } from '@/components/RootLayout'
import { NotFoundPage } from '@/components/NotFoundPage'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'UTF-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1.0' },
      { name: 'theme-color', content: '#312e81' },
      { title: 'Suggestions' },
      { property: 'og:image', content: '/og-preview.png' }
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'stylesheet', href: styles }
    ]
  }),
  component: RootComponent,
  notFoundComponent: NotFoundPage,
  shellComponent: RootDocument
})
