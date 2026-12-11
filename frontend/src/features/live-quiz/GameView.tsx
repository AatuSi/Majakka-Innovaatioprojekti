import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowRightFromBracket,
  faTriangleExclamation,
  faUsers,
} from '@fortawesome/free-solid-svg-icons'
import { showToast } from '../../components/toastStore'
import {
  card,
  eyebrow,
  gridStyle,
  primaryButton,
  secondaryButton,
} from '../profile/profileStyles'
import { closedReasonMessage, errorMessage } from './errorMessages'
import { formatPin } from './session'
import CountdownScreen from './screens/CountdownScreen'
import JoinForm from './screens/JoinForm'
import LeaderboardScreen from './screens/LeaderboardScreen'
import LobbyScreen from './screens/LobbyScreen'
import PodiumScreen from './screens/PodiumScreen'
import QuestionScreen from './screens/QuestionScreen'
import RevealScreen from './screens/RevealScreen'
import type { GameSnapshot, LiveGameState, Send } from './types'
import './liveQuiz.css'

/** Errors the join form shows next to its field instead of in a toast. */
const JOIN_FORM_ERRORS = ['nickname-invalid', 'nickname-taken', 'game-full']

/**
 * A game from the lobby to the podium, whichever transport runs it.
 * `onExit` is called when the player has left or the host has ended the game.
 */
export default function GameView({
  state,
  send,
  practice = false,
  onExit,
}: {
  state: LiveGameState
  send: Send
  practice?: boolean
  onExit: () => void
}) {
  const { snapshot, connection } = state
  const phase = snapshot?.phase

  // Each phase is a new screen, so start it from the top, not wherever the
  // (often taller) previous screen was scrolled to.
  useEffect(() => {
    if (phase) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [phase])

  // A move the server refuses is told to the player, whichever button sent it.
  const sendAndReport: Send = useCallback(
    async (message) => {
      const reply = await send(message)
      if (
        !reply.ok &&
        !(message.type === 'join' && JOIN_FORM_ERRORS.includes(reply.error))
      ) {
        showToast(errorMessage(reply.error))
      }
      return reply
    },
    [send],
  )

  return (
    <div
      className="flex flex-1 flex-col bg-[#182130] font-['Inter',sans-serif] text-[#E3E3E3]"
      style={gridStyle}
    >
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 sm:py-10">
        {connection === 'closed' ? (
          <ClosedNotice reason={state.closedReason} />
        ) : !snapshot ? (
          <p className="py-20 text-center text-sm text-[#9fb0c7]" role="status">
            Yhdistetään peliin…
          </p>
        ) : (
          <>
            {connection === 'reconnecting' && <ReconnectingBanner />}
            <GameBar
              snapshot={snapshot}
              send={sendAndReport}
              practice={practice}
              onExit={onExit}
            />
            <Screen
              snapshot={snapshot}
              send={sendAndReport}
              practice={practice}
              removed={state.removed}
            />
          </>
        )}
      </div>
    </div>
  )
}

function Screen({
  snapshot,
  send,
  practice,
  removed,
}: {
  snapshot: GameSnapshot
  send: Send
  practice: boolean
  removed: boolean
}) {
  // A player's device shows nothing of the game until it has a nickname,
  // also when it arrives in the middle of one.
  if (!snapshot.you.isHost && snapshot.you.playerId === null) {
    return <JoinPanel snapshot={snapshot} send={send} removed={removed} />
  }

  switch (snapshot.phase) {
    case 'lobby':
      return <LobbyScreen snapshot={snapshot} send={send} practice={practice} />
    case 'countdown':
      return <CountdownScreen snapshot={snapshot} />
    case 'question':
      return <QuestionScreen snapshot={snapshot} send={send} />
    case 'reveal':
      return <RevealScreen snapshot={snapshot} send={send} />
    case 'leaderboard':
      return <LeaderboardScreen snapshot={snapshot} send={send} />
    case 'podium':
      return <PodiumScreen snapshot={snapshot} send={send} />
  }
}

/** Slim strip above every screen: which game this is, and the way out. */
function GameBar({
  snapshot,
  send,
  practice,
  onExit,
}: {
  snapshot: GameSnapshot
  send: Send
  practice: boolean
  onExit: () => void
}) {
  const { isHost, playerId } = snapshot.you

  async function exit() {
    if (practice) return onExit()

    const reply = await send({ type: isHost ? 'end' : 'leave' })
    if (reply.ok) onExit()
  }

  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[#9fb0c7]">
        <span className={eyebrow}>
          {practice ? 'Harjoituspeli' : 'Livevisa'}
        </span>
        {!practice && (
          <span>
            PIN{' '}
            <span className="font-mono font-semibold tracking-wider text-white">
              {formatPin(snapshot.pin)}
            </span>
          </span>
        )}
        <span className="flex items-center gap-2 tabular-nums">
          <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
          <span className="sr-only">Pelaajia</span>
          {snapshot.players.length}
        </span>
      </div>

      {practice || (!isHost && playerId === null) ? (
        <button type="button" className={secondaryButton} onClick={onExit}>
          <FontAwesomeIcon icon={faArrowRightFromBracket} aria-hidden="true" />
          Poistu
        </button>
      ) : (
        <ConfirmButton
          label={isHost ? 'Lopeta peli' : 'Poistu pelistä'}
          confirmLabel={isHost ? 'Lopeta kaikilta?' : 'Poistu varmasti?'}
          onConfirm={() => void exit()}
        />
      )}
    </div>
  )
}

const CONFIRM_MS = 4000

/** Asks once more on the button itself, so a stray tap does not end a game. */
function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
}: {
  label: string
  confirmLabel: string
  onConfirm: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  function click() {
    clearTimeout(timer.current)

    if (confirming) {
      setConfirming(false)
      onConfirm()
    } else {
      setConfirming(true)
      timer.current = setTimeout(() => setConfirming(false), CONFIRM_MS)
    }
  }

  return (
    <button
      type="button"
      onClick={click}
      className={`${secondaryButton} ${
        confirming
          ? 'border-[#ef4444]/70 text-[#fca5a5] hover:border-[#ef4444] hover:text-[#fecaca]'
          : ''
      }`}
    >
      <FontAwesomeIcon icon={faArrowRightFromBracket} aria-hidden="true" />
      <span aria-live="polite">{confirming ? confirmLabel : label}</span>
    </button>
  )
}

function JoinPanel({
  snapshot,
  send,
  removed,
}: {
  snapshot: GameSnapshot
  send: Send
  removed: boolean
}) {
  const running = snapshot.phase !== 'lobby'

  return (
    <div className={`${card} mx-auto max-w-xl p-6 sm:p-10`}>
      <span className={eyebrow}>Liity peliin</span>
      <h1 className="mt-2 text-3xl font-light text-white">
        Millä nimellä pelaat?
      </h1>
      <p className="mt-3 text-sm font-light leading-relaxed text-[#9fb0c7]">
        {running
          ? 'Peli on jo käynnissä. Pääset mukaan heti ja aloitat nollasta pisteestä.'
          : 'Nimimerkki näkyy vetäjän näytöllä ja tulostaululla.'}
      </p>
      {removed && (
        <p
          role="alert"
          className="mt-5 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-4 py-3 text-sm text-[#fcd34d]"
        >
          Vetäjä poisti sinut pelistä. Voit liittyä uudelleen toisella
          nimimerkillä.
        </p>
      )}
      <div className="mt-6">
        <JoinForm snapshot={snapshot} send={send} autoFocus />
      </div>
    </div>
  )
}

function ReconnectingBanner() {
  return (
    <p
      role="status"
      className="mb-6 flex items-center gap-3 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-4 py-3 text-sm text-[#fcd34d]"
    >
      <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
      Yhteys katkesi. Yhdistetään uudelleen – paikkasi pelissä säilyy.
    </p>
  )
}

function ClosedNotice({ reason }: { reason: string | null }) {
  const { title, text } = closedReasonMessage(reason)

  return (
    <div className={`${card} mx-auto mt-10 max-w-xl p-8 text-center sm:p-10`}>
      <h1 className="text-3xl font-light text-white">{title}</h1>
      <p className="mt-3 font-light leading-relaxed text-[#c3cddb]">{text}</p>
      <Link to="/live-quiz" className={`${primaryButton} mt-8`}>
        Takaisin livevisaan
      </Link>
    </div>
  )
}
