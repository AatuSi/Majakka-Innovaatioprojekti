import { createFileRoute } from '@tanstack/react-router'
import { PracticeGamePage } from '../../features/live-quiz'

export const Route = createFileRoute('/live-quiz/practice')({
  component: PracticeGamePage,
  head: () => ({
    meta: [{ title: 'Harjoituspeli – Livevisa – Majakka' }],
  }),
})
