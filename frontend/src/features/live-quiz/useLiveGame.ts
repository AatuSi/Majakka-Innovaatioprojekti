import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ClientMessage, GameSnapshot, GameTransport } from './types'

const noSubscription = () => () => {}
const noSnapshot = () => null
const ignore = (_message: ClientMessage) => {}

/**
 * Connects a screen to a game transport. The transport is only created in
 * the browser, after the page has hydrated: a game (or a WebSocket) cannot
 * run during server rendering, and creating it there would also give the
 * server and browser different PINs. It is disposed when the page is left,
 * which stops its timers or closes the connection.
 *
 * `snapshot` is null until the transport exists.
 */
export function useLiveGame(createTransport: () => GameTransport): {
  snapshot: GameSnapshot | null
  send: (message: ClientMessage) => void
} {
  const [transport, setTransport] = useState<GameTransport | null>(null)

  useEffect(() => {
    const created = createTransport()
    setTransport(created)
    return () => created.dispose()
  }, [createTransport])

  const snapshot = useSyncExternalStore(
    transport?.subscribe ?? noSubscription,
    transport?.getSnapshot ?? noSnapshot,
    noSnapshot,
  )

  return { snapshot, send: transport?.send ?? ignore }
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
