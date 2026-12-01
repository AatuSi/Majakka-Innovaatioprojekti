import { useEffect } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faCircleInfo,
  faHashtag,
  faLightbulb,
  faStopwatch,
} from '@fortawesome/free-solid-svg-icons'
import { gridStyle } from '../profile/profileStyles'
import { LocalGameServer } from './localGameServer'
import { useLiveGame } from './useLiveGame'
import CountdownScreen from './screens/CountdownScreen'
import LeaderboardScreen from './screens/LeaderboardScreen'
import LobbyScreen from './screens/LobbyScreen'
import PodiumScreen from './screens/PodiumScreen'
import QuestionScreen from './screens/QuestionScreen'
import RevealScreen from './screens/RevealScreen'
import './liveQuiz.css'

// The only line that changes when the backend is ready: swap in the
// WebSocket transport, e.g. () => new WebSocketGameTransport(pin).
const createTransport = () => new LocalGameServer()

const steps = [
  {
    icon: faHashtag,
    title: 'Liity koodilla',
    text: 'Opettaja avaa pelin, pelaajat liittyvät PIN-koodilla.',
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

export default function LiveQuizPage() {
  const { snapshot, send } = useLiveGame(createTransport)
  const phase = snapshot?.phase

  // Each phase is a new screen, so start it from the top, not wherever the
  // (often taller) previous screen was scrolled to.
  useEffect(() => {
    if (phase) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [phase])

  return (
    <div
      className="flex flex-1 flex-col bg-[#182130] font-['Inter',sans-serif] text-[#E3E3E3]"
      style={gridStyle}
    >
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:py-14">
        {(!snapshot || snapshot.phase === 'lobby') && (
          <>
            <div className="mb-10 grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <span className="text-xs uppercase tracking-widest text-[#1D90F4]">
                  Livevisa
                </span>
                <h1 className="mt-3 text-4xl font-bold leading-tight text-white sm:text-5xl">
                  Tunnista merkit.
                  <br />
                  <span className="text-[#1D90F4]">Ehdi ensin.</span>
                </h1>
                <p className="mt-5 max-w-xl font-light leading-7 text-[#c3cddb]">
                  Koko ryhmä vastaa samaan kysymykseen yhtä aikaa. Oikea vastaus
                  tuo pisteitä, nopea vastaus vielä enemmän, ja jokaisen
                  kysymyksen jälkeen käydään läpi, miksi oikea vastaus on oikea.
                </p>
              </div>

              <ol className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
                {steps.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start gap-3 rounded-lg border border-[#2A3548] bg-[#1E2839]/80 px-4 py-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#1D90F4]/15 text-[#1D90F4]">
                      <FontAwesomeIcon icon={step.icon} />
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

              <p className="flex items-start gap-2 rounded-lg border border-[#1D90F4]/30 bg-[#1D90F4]/10 px-4 py-3 text-sm text-[#c3cddb] lg:col-span-12">
                <FontAwesomeIcon
                  icon={faCircleInfo}
                  className="mt-0.5 text-[#38bdf8]"
                />
                <span>
                  <span className="font-medium text-white">Demoversio.</span>{' '}
                  Vastustajat ovat simuloituja ja peli toimii kokonaan
                  selaimessa. Valmiissa versiossa luokkatoverit liittyvät omilla
                  laitteillaan PIN-koodilla.
                </span>
              </p>
            </div>
            {snapshot ? (
              <LobbyScreen snapshot={snapshot} send={send} />
            ) : (
              <p className="text-sm text-[#9fb0c7]">Ladataan peliä…</p>
            )}
          </>
        )}
        {snapshot?.phase === 'countdown' && (
          <CountdownScreen snapshot={snapshot} />
        )}
        {snapshot?.phase === 'question' && (
          <QuestionScreen snapshot={snapshot} send={send} />
        )}
        {snapshot?.phase === 'reveal' && (
          <RevealScreen snapshot={snapshot} send={send} />
        )}
        {snapshot?.phase === 'leaderboard' && (
          <LeaderboardScreen snapshot={snapshot} send={send} />
        )}
        {snapshot?.phase === 'podium' && (
          <PodiumScreen snapshot={snapshot} send={send} />
        )}
      </div>
    </div>
  )
}
