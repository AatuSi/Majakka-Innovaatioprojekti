import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowDown,
  faArrowUp,
  faFire,
} from '@fortawesome/free-solid-svg-icons'
import { card, eyebrow, primaryButton } from '../../profile/profileStyles'
import type { GameSnapshot, PlayerSummary, Send } from '../types'

const SHOWN = 5

export default function LeaderboardScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const top = snapshot.players.slice(0, SHOWN)
  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)
  const youOutsideTop = you && !top.some((p) => p.id === you.id)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="text-center">
        <span className={eyebrow}>
          Tilanne {snapshot.questionIndex + 1} / {snapshot.totalQuestions}{' '}
          kysymyksen jälkeen
        </span>
        <h2 className="mt-2 text-3xl font-light text-white sm:text-4xl">
          Tulostaulu
        </h2>
      </div>

      <ol className={`${card} divide-y divide-[#2A3548] overflow-hidden`}>
        {top.map((player, index) => (
          <LeaderboardRow
            key={player.id}
            player={player}
            isYou={player.id === snapshot.you.playerId}
            delayMs={index * 80}
          />
        ))}
        {youOutsideTop && (
          <LeaderboardRow player={you} isYou delayMs={SHOWN * 80} />
        )}
      </ol>

      {snapshot.you.isHost ? (
        <button
          type="button"
          className={`${primaryButton} self-center`}
          onClick={() => void send({ type: 'next' })}
          autoFocus
        >
          Seuraava kysymys
        </button>
      ) : (
        <p className="text-center text-sm text-[#9fb0c7]">
          Vetäjä aloittaa seuraavan kysymyksen pian.
        </p>
      )}
    </div>
  )
}

function LeaderboardRow({
  player,
  isYou,
  delayMs,
}: {
  player: PlayerSummary
  isYou: boolean
  delayMs: number
}) {
  const change = player.previousRank - player.rank

  return (
    <li
      className={`live-slide-in flex items-center gap-4 px-5 py-4 ${
        isYou ? 'bg-[#1D90F4]/10' : ''
      }`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <span className="w-6 text-center font-mono text-lg font-semibold text-[#9fb0c7]">
        {player.rank}
      </span>
      <span className="w-4 text-xs" aria-hidden="true">
        {change > 0 && (
          <FontAwesomeIcon icon={faArrowUp} className="text-[#22c55e]" />
        )}
        {change < 0 && (
          <FontAwesomeIcon icon={faArrowDown} className="text-[#ef4444]" />
        )}
      </span>
      <span
        className={`flex-1 truncate text-lg ${isYou ? 'font-medium text-white' : 'text-[#c3cddb]'}`}
      >
        {player.nickname}
        {isYou && <span className="ml-2 text-sm text-[#1D90F4]">(sinä)</span>}
      </span>
      {player.streak >= 2 && (
        <span
          className="flex items-center gap-1 text-sm text-[#fbbf24]"
          title={`${player.streak} oikein putkeen`}
        >
          <FontAwesomeIcon icon={faFire} aria-hidden="true" />
          {player.streak}
        </span>
      )}
      <span className="font-mono text-lg font-semibold tabular-nums text-white">
        {player.score}
      </span>
      {change !== 0 && (
        <span className="sr-only">
          {change > 0 ? `Nousi ${change} sijaa` : `Laski ${-change} sijaa`}
        </span>
      )}
    </li>
  )
}
