import { createFileRoute } from '@tanstack/react-router'
import { LiveQuizHomePage } from '../../features/live-quiz'

export const Route = createFileRoute('/live-quiz/')({
  component: LiveQuizHomePage,
  head: () => ({
    meta: [{ title: 'Livevisa – Majakka' }],
  }),
})
