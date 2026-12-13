import { useNavigate } from '@tanstack/react-router'
import GameView from './GameView'
import { LocalGameServer } from './localGameServer'
import { useLiveGame } from './useLiveGame'

const createTransport = () => new LocalGameServer()

/** The same game against bots, run in the browser: no server, no PIN. */
export default function PracticeGamePage() {
  const navigate = useNavigate()
  const { state, send } = useLiveGame(createTransport)

  return (
    <GameView
      state={state}
      send={send}
      practice
      onExit={() => void navigate({ to: '/live-quiz' })}
    />
  )
}
