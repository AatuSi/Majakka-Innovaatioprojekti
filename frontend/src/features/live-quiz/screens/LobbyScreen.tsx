import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faCheck,
  faCircleCheck,
  faLink,
} from '@fortawesome/free-solid-svg-icons'
import {
  card,
  eyebrow,
  insetPanel,
  label,
  primaryButton,
  secondaryButton,
} from '../../profile/profileStyles'
import { formatPin } from '../session'
import type { GameSettings, GameSnapshot, ScoringMode, Send } from '../types'
import JoinForm from './JoinForm'
import PlayerList from './PlayerList'

const modes: { value: ScoringMode; label: string; description: string }[] = [
  {
    value: 'speed',
    label: 'Nopeus',
    description:
      'Oikea vastaus tuo 500–1000 pistettä: mitä nopeammin vastaat, sitä enemmän.',
  },
  {
    value: 'accuracy',
    label: 'Tarkkuus',
    description:
      'Jokainen oikea vastaus on 1000 pistettä. Aikaa saa käyttää harkintaan.',
  },
]

const MIXED = 'Sekoitus'

export default function LobbyScreen({
  snapshot,
  send,
  practice,
}: {
  snapshot: GameSnapshot
  send: Send
  practice: boolean
}) {
  return snapshot.you.isHost ? (
    <HostLobby snapshot={snapshot} send={send} practice={practice} />
  ) : (
    <PlayerLobby snapshot={snapshot} send={send} />
  )
}

/** The big screen: the PIN to join with, the game's settings and who is in. */
function HostLobby({
  snapshot,
  send,
  practice,
}: {
  snapshot: GameSnapshot
  send: Send
  practice: boolean
}) {
  const { settings, quizChoices, players } = snapshot
  const joined = snapshot.you.playerId !== null

  function configure(change: Partial<GameSettings>) {
    void send({ type: 'configure', settings: { ...settings, ...change } })
  }

  const quizButtons: { id: string | null; name: string }[] = [
    { id: null, name: MIXED },
    ...quizChoices,
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className={`${card} p-6 sm:p-8 lg:col-span-7`}>
        {practice ? (
          <>
            <span className={eyebrow}>Harjoituspeli</span>
            <p className="mt-2 text-2xl font-light text-white">
              Sinä vastaan neljä merenkävijää
            </p>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#9fb0c7]">
              Vastustajat ovat simuloituja ja peli toimii kokonaan selaimessasi.
              Mitään ei tallenneta.
            </p>
          </>
        ) : (
          <JoinInstructions pin={snapshot.pin} />
        )}

        <fieldset className="mt-8">
          <legend className={label}>Aihe</legend>
          <div className="mt-2 flex flex-wrap gap-1 rounded-lg border border-[#2A3548] bg-[#0F1724] p-1 sm:inline-flex">
            {quizButtons.map((quiz) => {
              const selected = settings.quizId === quiz.id
              return (
                <button
                  key={quiz.id ?? 'mixed'}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => configure({ quizId: quiz.id })}
                  className={`cursor-pointer rounded-md px-4 py-2 text-sm font-medium transition ${
                    selected
                      ? 'bg-[#1D90F4] text-white'
                      : 'text-[#c3cddb] hover:text-white'
                  }`}
                >
                  {quiz.name}
                </button>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className={label}>Pisteytys</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {modes.map((mode) => {
              const selected = settings.mode === mode.value
              return (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => configure({ mode: mode.value })}
                  className={`cursor-pointer rounded-lg border p-4 text-left transition ${
                    selected
                      ? 'border-[#1D90F4] bg-[#1D90F4]/10'
                      : 'border-[#2A3548] bg-[#0F1724] hover:border-[#1D90F4]/60'
                  }`}
                >
                  <span className="block font-medium text-white">
                    {mode.label}
                  </span>
                  <span className="mt-1 block text-xs font-light leading-relaxed text-[#9fb0c7]">
                    {mode.description}
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            className={`${primaryButton} w-full sm:w-auto`}
            disabled={players.length === 0}
            onClick={() => void send({ type: 'start' })}
          >
            Aloita peli
          </button>
          {players.length === 0 && (
            <p className="text-xs text-[#9fb0c7]">
              {practice
                ? 'Liity ensin peliin nimimerkillä.'
                : 'Peli voi alkaa, kun ensimmäinen pelaaja on liittynyt.'}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:col-span-5">
        <div className={`${card} p-6 sm:p-8`}>
          <PlayerList snapshot={snapshot} send={send} />
        </div>

        <div className={`${card} p-6 sm:p-8`}>
          <span className={eyebrow}>
            {practice ? 'Nimimerkkisi' : 'Pelaa itse mukana'}
          </span>
          {!practice && !joined && (
            <p className="mt-2 text-sm font-light leading-relaxed text-[#9fb0c7]">
              Vapaaehtoista. Vetäjänä näet kysymykset tältä näytöltä, vaikka et
              itse pelaisi.
            </p>
          )}
          <div className="mt-4">
            <JoinForm
              snapshot={snapshot}
              send={send}
              joinLabel={practice ? 'Liity peliin' : 'Liity pelaajaksi'}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function JoinInstructions({ pin }: { pin: string }) {
  const [copied, setCopied] = useState(false)
  // Rendered in the browser only: there is no snapshot during server rendering.
  const { host, origin } = window.location

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${origin}/live-quiz/${pin}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard access (e.g. plain http): the address is on screen anyway.
    }
  }

  return (
    <>
      <span className={eyebrow}>Liity peliin</span>
      <p className="mt-2 text-sm font-light text-[#c3cddb]">
        Avaa <span className="font-medium text-white">{host}/live-quiz</span> ja
        anna PIN-koodi
      </p>
      <p
        className="mt-3 font-mono text-6xl font-semibold tracking-[0.12em] text-white sm:text-7xl"
        aria-label={`PIN-koodi ${pin.split('').join(' ')}`}
      >
        {formatPin(pin)}
      </p>
      <button
        type="button"
        onClick={() => void copyLink()}
        className={`${secondaryButton} mt-5`}
      >
        <FontAwesomeIcon icon={copied ? faCheck : faLink} aria-hidden="true" />
        <span aria-live="polite">
          {copied ? 'Linkki kopioitu' : 'Kopioi liittymislinkki'}
        </span>
      </button>
    </>
  )
}

/** A player's own device while waiting for the host to start. */
function PlayerLobby({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const { settings, quizChoices } = snapshot
  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)
  const quizName =
    quizChoices.find((quiz) => quiz.id === settings.quizId)?.name ?? MIXED
  const mode = modes.find((m) => m.value === settings.mode) ?? modes[0]

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className={`${card} p-6 text-center sm:p-10`} role="status">
        <FontAwesomeIcon
          icon={faCircleCheck}
          className="text-4xl text-[#22c55e]"
          aria-hidden="true"
        />
        <h2 className="mt-4 text-3xl font-light text-white">
          Olet mukana{you ? `, ${you.nickname}` : ''}!
        </h2>
        <p className="mt-3 font-light leading-relaxed text-[#c3cddb]">
          Näetkö nimesi vetäjän näytöllä? Peli alkaa, kun vetäjä käynnistää sen.
        </p>

        <dl className="mt-8 grid gap-3 text-left sm:grid-cols-2">
          <div className={`${insetPanel} p-4`}>
            <dt className={label}>Aihe</dt>
            <dd className="mt-1 font-medium text-white">{quizName}</dd>
          </div>
          <div className={`${insetPanel} p-4`}>
            <dt className={label}>Pisteytys</dt>
            <dd className="mt-1 font-medium text-white">{mode.label}</dd>
            <dd className="mt-1 text-xs font-light leading-relaxed text-[#9fb0c7]">
              {mode.description}
            </dd>
          </div>
        </dl>
      </div>

      <div className={`${card} p-6 sm:p-8`}>
        <PlayerList snapshot={snapshot} send={send} />
      </div>

      <div className={`${card} p-6 sm:p-8`}>
        <span className={eyebrow}>Vaihda nimimerkkiä</span>
        <div className="mt-4">
          <JoinForm snapshot={snapshot} send={send} />
        </div>
      </div>
    </div>
  )
}
