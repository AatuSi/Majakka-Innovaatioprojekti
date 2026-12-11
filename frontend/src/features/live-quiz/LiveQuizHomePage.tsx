import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faChalkboardUser,
  faHashtag,
  faLightbulb,
  faRobot,
  faStopwatch,
} from '@fortawesome/free-solid-svg-icons'
import { createLiveGame, getLiveGame } from '../../client'
import { getApiErrorMessage } from '../../api/errors'
import { openAuthModal } from '../../components/authModalStore'
import { useAuthUser } from '../../components/authUserStore'
import {
  card,
  eyebrow,
  gridStyle,
  iconBadge,
  input,
  label,
  primaryButton,
  secondaryButton,
} from '../profile/profileStyles'
import { PIN_LENGTH, formatPin, normalizePin, saveTokens } from './session'

const steps = [
  {
    icon: faHashtag,
    title: 'Liity koodilla',
    text: 'Vetäjä avaa pelin, pelaajat liittyvät PIN-koodilla omilla laitteillaan.',
  },
  {
    icon: faStopwatch,
    title: 'Vastaa ajassa',
    text: 'Jokaiseen kysymykseen on 20 sekuntia.',
  },
  {
    icon: faLightbulb,
    title: 'Opi perusteluista',
    text: 'Näet oikean vastauksen ja syyn heti kysymyksen jälkeen.',
  },
]

/** Front door of the live quiz: join with a PIN, host a game or practise. */
export default function LiveQuizHomePage() {
  return (
    <div
      className="flex flex-1 flex-col bg-[#182130] font-['Inter',sans-serif] text-[#E3E3E3]"
      style={gridStyle}
    >
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:py-14">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <span className={eyebrow}>Livevisa</span>
            <h1 className="mt-3 text-4xl font-bold leading-tight text-white sm:text-5xl">
              Tunnista merkit.
              <br />
              <span className="text-[#1D90F4]">Ehdi ensin.</span>
            </h1>
            <p className="mt-5 max-w-xl font-light leading-7 text-[#c3cddb]">
              Koko ryhmä vastaa samaan kysymykseen yhtä aikaa. Oikea vastaus tuo
              pisteitä, nopea vastaus vielä enemmän, ja jokaisen kysymyksen
              jälkeen käydään läpi, miksi oikea vastaus on oikea.
            </p>
          </div>

          <ol className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-3 rounded-lg border border-[#2A3548] bg-[#1E2839]/80 px-4 py-3"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#1D90F4]/15 text-[#1D90F4]">
                  <FontAwesomeIcon icon={step.icon} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-white">
                    <span className="text-[#1D90F4]">{index + 1}.</span>{' '}
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-xs font-light leading-relaxed text-[#9fb0c7]">
                    {step.text}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          <JoinCard />
          <div className="flex flex-col gap-6 lg:col-span-5">
            <HostCard />
            <PracticeCard />
          </div>
        </div>
      </div>
    </div>
  )
}

function JoinCard() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const complete = pin.length === PIN_LENGTH

  async function join(event: FormEvent) {
    event.preventDefault()
    if (!complete || checking) return

    // Asked first, so a mistyped code is caught here and not on a page that
    // can only say the game does not exist.
    setChecking(true)
    const result = await getLiveGame({ path: { pin } })
    setChecking(false)

    if (result.error) {
      setError(
        getApiErrorMessage(result, {
          byStatus: {
            404: 'Tällä PIN-koodilla ei löytynyt peliä. Tarkista koodi vetäjän näytöltä.',
            422: 'PIN-koodissa on kuusi numeroa.',
          },
        }),
      )
      return
    }

    void navigate({ to: '/live-quiz/$pin', params: { pin } })
  }

  return (
    <form
      onSubmit={join}
      noValidate
      className={`${card} self-start p-6 sm:p-8 lg:col-span-7`}
    >
      <span className={eyebrow}>Pelaaja</span>
      <h2 className="mt-2 text-2xl font-light text-white">Liity peliin</h2>
      <p className="mt-2 text-sm font-light leading-relaxed text-[#9fb0c7]">
        Anna vetäjän näytöllä näkyvä kuusinumeroinen PIN-koodi. Tunnusta et
        tarvitse, nimimerkki riittää.
      </p>

      <label className="mt-6 block">
        <span className={label}>PIN-koodi</span>
        <input
          className={`${input} mt-2 py-4 text-center font-mono text-3xl font-semibold tracking-[0.2em] placeholder:font-normal placeholder:tracking-[0.2em] sm:text-4xl`}
          value={formatPin(pin)}
          onChange={(event) => {
            setPin(normalizePin(event.target.value))
            setError(null)
          }}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="go"
          placeholder="000 000"
          aria-invalid={error !== null}
          aria-describedby={error ? 'live-pin-error' : undefined}
        />
      </label>
      <p
        id="live-pin-error"
        role="alert"
        className="mt-2 min-h-5 text-sm text-[#fca5a5]"
      >
        {error}
      </p>

      <button
        type="submit"
        className={`${primaryButton} mt-2 w-full sm:w-auto`}
        disabled={!complete || checking}
      >
        {checking ? 'Tarkistetaan…' : 'Liity'}
      </button>
    </form>
  )
}

function HostCard() {
  const navigate = useNavigate()
  const authUser = useAuthUser()
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  async function host() {
    if (creating) return

    setCreating(true)
    setError(null)
    const result = await createLiveGame()
    setCreating(false)

    if (!result.data) {
      setError(
        getApiErrorMessage(result, {
          byStatus: {
            409: 'Yhdessäkään tietovisassa ei ole kysymyksiä, joilla voisi pelata.',
            503: 'Pelejä on käynnissä liian monta. Yritä hetken kuluttua uudelleen.',
          },
        }),
      )
      return
    }

    const { pin, host_token: hostToken } = result.data
    // The token is what makes this tab the game's host when it connects.
    saveTokens(pin, { hostToken })
    void navigate({ to: '/live-quiz/$pin', params: { pin } })
  }

  return (
    <div className={`${card} p-6 sm:p-8`}>
      <div className="flex items-start gap-4">
        <span className={iconBadge}>
          <FontAwesomeIcon icon={faChalkboardUser} aria-hidden="true" />
        </span>
        <div>
          <span className={eyebrow}>Vetäjä</span>
          <h2 className="mt-1 text-xl font-light text-white">Luo oma peli</h2>
        </div>
      </div>
      <p className="mt-4 text-sm font-light leading-relaxed text-[#9fb0c7]">
        Avaa peli isolle näytölle, valitse aihe ja jaa PIN-koodi ryhmälle. Sinä
        päätät, milloin siirrytään eteenpäin.
      </p>

      {authUser ? (
        <button
          type="button"
          className={`${primaryButton} mt-6`}
          onClick={() => void host()}
          disabled={creating}
        >
          {creating ? 'Luodaan peliä…' : 'Luo peli'}
        </button>
      ) : (
        <>
          <button
            type="button"
            className={`${secondaryButton} mt-6`}
            onClick={() => openAuthModal('sign-in')}
          >
            Kirjaudu sisään luodaksesi pelin
          </button>
          <p className="mt-3 text-xs text-[#9fb0c7]">
            Pelin vetäminen vaatii tunnuksen. Pelaajat eivät tarvitse sitä.
          </p>
        </>
      )}
      <p role="alert" className="mt-3 min-h-5 text-sm text-[#fca5a5]">
        {error}
      </p>
    </div>
  )
}

function PracticeCard() {
  return (
    <div className={`${card} p-6 sm:p-8`}>
      <div className="flex items-start gap-4">
        <span className={iconBadge}>
          <FontAwesomeIcon icon={faRobot} aria-hidden="true" />
        </span>
        <div>
          <span className={eyebrow}>Yksin</span>
          <h2 className="mt-1 text-xl font-light text-white">
            Harjoittele bottien kanssa
          </h2>
        </div>
      </div>
      <p className="mt-4 text-sm font-light leading-relaxed text-[#9fb0c7]">
        Kokeile peliä neljää simuloitua vastustajaa vastaan. Ei PIN-koodia, ei
        odottelua.
      </p>
      <Link to="/live-quiz/practice" className={`${secondaryButton} mt-6`}>
        Aloita harjoitus
      </Link>
    </div>
  )
}
