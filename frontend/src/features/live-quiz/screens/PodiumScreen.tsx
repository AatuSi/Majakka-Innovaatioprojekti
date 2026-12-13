import { Link } from '@tanstack/react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCrown } from '@fortawesome/free-solid-svg-icons'
import {
  card,
  eyebrow,
  insetPanel,
  primaryButton,
  secondaryButton,
} from '../../profile/profileStyles'
import type { GameSnapshot, PlayerSummary, Send } from '../types'

// Second place on the left, winner in the middle, third on the right.
const podiumOrder = [1, 0, 2]
const podiumHeights = ['h-40', 'h-28', 'h-20']
const podiumLights = ['#f8fafc', '#f59e0b', '#ef4444']

export default function PodiumScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)
  const stats = snapshot.finalStats

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10">
      <div className="text-center">
        <span className={eyebrow}>Peli päättyi</span>
        <h2 className="mt-2 text-3xl font-light text-white sm:text-4xl">
          Lopputulokset
        </h2>
      </div>

      <ol className="flex items-end justify-center gap-3 sm:gap-6">
        {podiumOrder.map((place, column) => {
          const player = snapshot.players[place] as PlayerSummary | undefined
          if (!player) return <li key={place} className="w-28 sm:w-40" />
          return (
            <PodiumColumn
              key={player.id}
              player={player}
              place={place}
              isYou={player.id === snapshot.you.playerId}
              delayMs={[300, 900, 0][column]}
            />
          )
        })}
      </ol>

      {you && stats && (
        <div className={`${card} grid gap-4 p-6 sm:grid-cols-3 sm:p-8`}>
          <Stat
            label="Sijoituksesi"
            value={`${you.rank}. / ${snapshot.players.length}`}
          />
          <Stat
            label="Oikeita vastauksia"
            value={`${stats.correctCount} / ${snapshot.totalQuestions}`}
          />
          <Stat
            label="Vastausaika keskimäärin"
            value={
              stats.averageAnswerMs === null
                ? '–'
                : `${(stats.averageAnswerMs / 1000).toFixed(1)} s`
            }
          />
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-4">
        {snapshot.you.isHost && (
          <button
            type="button"
            className={primaryButton}
            onClick={() => void send({ type: 'playAgain' })}
            autoFocus
          >
            Pelaa uudelleen
          </button>
        )}
        <Link to="/quizzes" className={secondaryButton}>
          Muut tietovisat
        </Link>
      </div>
      {!snapshot.you.isHost && (
        <p className="-mt-4 text-center text-sm text-[#9fb0c7]">
          Pysy mukana: vetäjä voi aloittaa uuden pelin.
        </p>
      )}
    </div>
  )
}

function PodiumColumn({
  player,
  place,
  isYou,
  delayMs,
}: {
  player: PlayerSummary
  place: number
  isYou: boolean
  delayMs: number
}) {
  const light = podiumLights[place]

  return (
    <li
      className="live-rise flex w-28 flex-col items-center sm:w-40"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {place === 0 && (
        <FontAwesomeIcon
          icon={faCrown}
          className="mb-2 text-2xl text-[#f59e0b]"
          aria-hidden="true"
        />
      )}
      <span
        className={`max-w-full truncate text-center text-base font-medium sm:text-lg ${
          isYou ? 'text-[#1D90F4]' : 'text-white'
        }`}
      >
        {player.nickname}
      </span>
      <span className="font-mono text-sm text-[#9fb0c7]">{player.score}</span>
      <div
        className={`${podiumHeights[place]} mt-3 flex w-full items-start justify-center rounded-t-lg border border-b-0 border-[#2A3548] bg-[#1E2839] pt-4`}
      >
        <span
          className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-semibold text-[#182130]"
          style={{
            backgroundColor: light,
            boxShadow: `0 0 20px 4px ${light}66`,
          }}
          aria-label={`${place + 1}. sija`}
        >
          {place + 1}
        </span>
      </div>
    </li>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${insetPanel} p-4 text-center`}>
      <p className="text-xs uppercase tracking-wider text-[#9fb0c7]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  )
}
