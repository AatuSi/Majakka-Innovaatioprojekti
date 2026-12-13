import { useEffect, useState, useSyncExternalStore } from 'react'
import type { GameTransport, LiveGameState, Reply, Send } from './types'

const notStarted: LiveGameState = {
  snapshot: null,
  connection: 'connecting',
  closedReason: null,
  removed: false,
}

const noSubscription = () => () => {}
const getNotStarted = () => notStarted
const notConnected: Send = () =>
  Promise.resolve<Reply>({ ok: false, error: 'timeout' })

/**
 * Connects a page to a game transport. The transport is only created in the
 * browser, after the page has hydrated: a game (or a socket) cannot run
 * during server rendering. It is disposed when the page is left, which stops
 * its timers or closes the connection.
 *
 * Pass a stable `createTransport` (a module-level function or useCallback):
 * a new function means a new game.
 */
export function useLiveGame(createTransport: () => GameTransport): {
  state: LiveGameState
  send: Send
} {
  const [transport, setTransport] = useState<GameTransport | null>(null)

  useEffect(() => {
    const created = createTransport()
    setTransport(created)
    return () => {
      created.dispose()
      setTransport(null)
    }
  }, [createTransport])

  const state = useSyncExternalStore(
    transport?.subscribe ?? noSubscription,
    transport?.getState ?? getNotStarted,
    getNotStarted,
  )

  return { state, send: transport?.send ?? notConnected }
}

/** Current time, refreshed several times a second while `active` is true. */
export function useNow(active: boolean, intervalMs = 100): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [active, intervalMs])

  return now
}
