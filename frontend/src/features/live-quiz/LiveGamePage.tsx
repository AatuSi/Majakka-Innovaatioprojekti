import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { apiBaseUrl } from '../../api/config'
import GameView from './GameView'
import { SocketGameTransport } from './socketGameTransport'
import { useLiveGame } from './useLiveGame'

/**
 * A game on the server, for the host and the players alike: the tokens this
 * tab holds for the PIN decide which one it is (see session.ts).
 */
export default function LiveGamePage({ pin }: { pin: string }) {
  const navigate = useNavigate()
  const createTransport = useCallback(
    () => new SocketGameTransport(apiBaseUrl, pin),
    [pin],
  )
  const { state, send } = useLiveGame(createTransport)

  return (
    <GameView
      state={state}
      send={send}
      onExit={() => void navigate({ to: '/live-quiz' })}
    />
  )
}
