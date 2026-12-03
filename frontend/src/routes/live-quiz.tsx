import { createFileRoute } from '@tanstack/react-router'
import { LiveQuizPage } from '../features/live-quiz'

export const Route = createFileRoute('/live-quiz')({
  component: LiveQuizPage,
  head: () => ({
    meta: [{ title: 'Livevisa – Majakka' }],
  }),
})
