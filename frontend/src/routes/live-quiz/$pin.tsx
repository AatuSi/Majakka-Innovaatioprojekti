import { createFileRoute } from '@tanstack/react-router'
import { LiveGamePage } from '../../features/live-quiz'

export const Route = createFileRoute('/live-quiz/$pin')({
  component: LiveGameRoute,
  head: () => ({
    meta: [{ title: 'Livevisa – Majakka' }],
  }),
})

function LiveGameRoute() {
  const { pin } = Route.useParams()
  // Keyed by PIN: another game is another connection, never a reused one.
  return <LiveGamePage key={pin} pin={pin} />
}
