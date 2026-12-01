import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUsers } from '@fortawesome/free-solid-svg-icons'
import { getDisplayName, useAuthUser } from '../../../components/authUserStore'
import {
  card,
  eyebrow,
  input,
  insetPanel,
  label,
  primaryButton,
  secondaryButton,
} from '../../profile/profileStyles'
import type {
  ClientMessage,
  GameSettings,
  GameSnapshot,
  QuizSet,
  ScoringMode,
} from '../types'

const quizSets: { value: QuizSet; label: string }[] = [
  { value: 'mixed', label: 'Sekoitus' },
  { value: 'iala', label: 'IALA' },
  { value: 'colreg', label: 'COLREG' },
]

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

export default function LobbyScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: (message: ClientMessage) => void
}) {
  const authUser = useAuthUser()
  // Back from a finished game the player keeps the name they played with.
  const [nickname, setNickname] = useState(
    () =>
      snapshot.players.find((p) => p.id === snapshot.you.playerId)?.nickname ??
      getDisplayName(authUser),
  )

  // The logged-in user is only known after hydration, so fill the name in
  // then, unless the player has already typed one.
  const displayName = getDisplayName(authUser)
  useEffect(() => {
    if (displayName) setNickname((current) => current || displayName)
  }, [displayName])
  const joined = snapshot.you.playerId !== null
  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)

  function join(event: FormEvent) {
    event.preventDefault()
    send({ type: 'join', nickname })
  }

  function configure(change: Partial<GameSettings>) {
    send({ type: 'configure', settings: { ...snapshot.settings, ...change } })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className={`${card} p-6 sm:p-8 lg:col-span-7`}>
        <span className={eyebrow}>Pelin PIN-koodi</span>
        <p
          className="mt-2 font-mono text-5xl font-semibold tracking-[0.15em] text-white sm:text-6xl"
          aria-label={`PIN-koodi ${snapshot.pin.split('').join(' ')}`}
        >
          {snapshot.pin.slice(0, 3)} {snapshot.pin.slice(3)}
        </p>
        <p className="mt-2 text-sm font-light text-[#9fb0c7]">
          Oikeassa pelissä luokkatoverit liittyvät tällä koodilla omilla
          laitteillaan.
        </p>

        <form
          onSubmit={join}
          className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <label className="flex-1">
            <span className={label}>Nimimerkki</span>
            <input
              className={`${input} mt-2`}
              value={nickname}
              maxLength={20}
              onChange={(event) => setNickname(event.target.value)}
              placeholder="Esim. Kapteeni"
              required
            />
          </label>
          <button
            type="submit"
            className={joined ? secondaryButton : primaryButton}
            disabled={!nickname.trim() || nickname.trim() === you?.nickname}
          >
            {joined ? 'Vaihda nimi' : 'Liity peliin'}
          </button>
        </form>

        <fieldset className="mt-8">
          <legend className={label}>Aihe</legend>
          <div className="mt-2 inline-flex rounded-lg border border-[#2A3548] bg-[#0F1724] p-1">
            {quizSets.map((set) => (
              <button
                key={set.value}
                type="button"
                aria-pressed={snapshot.settings.quizSet === set.value}
                onClick={() => configure({ quizSet: set.value })}
                className={`cursor-pointer rounded-md px-4 py-2 text-sm font-medium transition ${
                  snapshot.settings.quizSet === set.value
                    ? 'bg-[#1D90F4] text-white'
                    : 'text-[#c3cddb] hover:text-white'
                }`}
              >
                {set.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className={label}>Pisteytys</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {modes.map((mode) => {
              const selected = snapshot.settings.mode === mode.value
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

        <button
          type="button"
          className={`${primaryButton} mt-8 w-full sm:w-auto`}
          disabled={!joined}
          onClick={() => send({ type: 'start' })}
        >
          Aloita peli
        </button>
        {!joined && (
          <p className="mt-3 text-xs text-[#9fb0c7]">
            Liity ensin peliin nimimerkillä.
          </p>
        )}
      </div>

      <div className={`${card} p-6 sm:p-8 lg:col-span-5`}>
        <div className="flex items-center justify-between">
          <span className={eyebrow}>Pelaajat</span>
          <span className="flex items-center gap-2 text-sm text-[#9fb0c7]">
            <FontAwesomeIcon icon={faUsers} />
            {snapshot.players.length}
          </span>
        </div>

        {snapshot.players.length === 0 ? (
          <p className="mt-6 text-sm font-light text-[#9fb0c7]">
            Odotetaan pelaajia…
          </p>
        ) : (
          <ul className="mt-6 flex flex-wrap gap-2" aria-live="polite">
            {snapshot.players.map((player) => (
              <li
                key={player.id}
                className={`${insetPanel} live-pop-in px-3 py-2 text-sm ${
                  player.id === snapshot.you.playerId
                    ? 'border-[#1D90F4]/70 text-white'
                    : 'text-[#c3cddb]'
                }`}
              >
                {player.nickname}
                {player.id === snapshot.you.playerId && (
                  <span className="ml-1 text-[#1D90F4]">(sinä)</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
