import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faCheck,
  faClock,
  faFire,
  faUsers,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import {
  card,
  eyebrow,
  insetPanel,
  primaryButton,
} from '../../profile/profileStyles'
import { ShapeIcon, answerStyle } from '../answerStyles'
import type { GameSnapshot, RevealInfo, Send } from '../types'

/** Correct answer, how everyone answered, and why — the part that teaches. */
export default function RevealScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const { question, reveal } = snapshot
  if (!question || !reveal) return null

  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)
  const totalAnswers = Object.values(reveal.answerCounts).reduce(
    (sum, count) => sum + count,
    0,
  )
  const isLast = snapshot.questionIndex === snapshot.totalQuestions - 1

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      {you ? (
        <ResultBanner result={reveal.you} streak={you.streak} />
      ) : (
        <GroupBanner
          correct={reveal.answerCounts[reveal.correctOptionId] ?? 0}
          players={snapshot.players.length}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className={`${card} p-6 sm:p-8 lg:col-span-7`}>
          <span className={eyebrow}>
            Kysymys {snapshot.questionIndex + 1} / {snapshot.totalQuestions}
          </span>
          <h2 className="mt-2 text-xl font-light leading-snug text-white">
            {question.prompt}
          </h2>

          <ul className="mt-6 space-y-3">
            {question.options.map((option, index) => {
              const style = answerStyle(index)
              const count = reveal.answerCounts[option.id] ?? 0
              const correct = option.id === reveal.correctOptionId
              const yours = option.id === reveal.you?.optionId
              const share = totalAnswers ? count / totalAnswers : 0

              return (
                <li
                  key={option.id}
                  className={`${insetPanel} relative overflow-hidden p-4 ${
                    correct ? 'border-[#22c55e]/70' : 'opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`${style.swatch} flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                        style.shape === 'circle'
                          ? 'text-[#182130]'
                          : 'text-white'
                      }`}
                    >
                      <ShapeIcon shape={style.shape} className="h-4 w-4" />
                    </span>
                    <span className="flex-1 text-sm text-white">
                      {option.label}
                      {yours && (
                        <span className="ml-2 text-xs text-[#1D90F4]">
                          (sinun vastauksesi)
                        </span>
                      )}
                    </span>
                    <span
                      className="text-sm tabular-nums text-[#9fb0c7]"
                      aria-label={`${count} vastausta`}
                    >
                      {count}
                    </span>
                    {correct && (
                      <FontAwesomeIcon
                        icon={faCheck}
                        className="text-[#22c55e]"
                        aria-label="Oikea vastaus"
                      />
                    )}
                  </div>
                  <div
                    className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#0F1724]"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-full rounded-full ${style.swatch} transition-[width] duration-700`}
                      style={{ width: `${share * 100}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className={`${card} flex flex-col p-6 sm:p-8 lg:col-span-5`}>
          <span className={eyebrow}>Miksi?</span>
          <div className="mt-3 flex-1">
            <p className="font-light leading-7 text-[#c3cddb]">
              {reveal.explanation ?? 'Tälle kysymykselle ei ole perustelua.'}
            </p>
            {reveal.imageUrl && (
              <img
                src={reveal.imageUrl}
                alt=""
                // The picture is an extra: one that fails to load is left out.
                onError={(event) => {
                  event.currentTarget.hidden = true
                }}
                className="mt-5 max-h-64 w-full rounded-lg object-contain"
              />
            )}
          </div>
          {snapshot.you.isHost ? (
            <button
              type="button"
              className={`${primaryButton} mt-8`}
              onClick={() => void send({ type: 'next' })}
              autoFocus
            >
              {isLast ? 'Katso lopputulokset' : 'Jatka'}
            </button>
          ) : (
            <p className="mt-8 text-sm text-[#9fb0c7]">
              Vetäjä jatkaa, kun perustelu on luettu.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** For a player: how their own answer went. */
function ResultBanner({
  result,
  streak,
}: {
  result: RevealInfo['you']
  streak: number
}) {
  if (!result) {
    return (
      <div
        role="status"
        className="live-pop-in flex items-center gap-4 rounded-xl border border-[#2A3548] bg-[#1E2839]/80 p-5"
      >
        <FontAwesomeIcon
          icon={faClock}
          className="text-2xl text-[#9fb0c7]"
          aria-hidden="true"
        />
        <p className="text-lg font-medium text-white">
          Aika loppui – ei vastausta.
        </p>
      </div>
    )
  }

  return (
    <div
      role="status"
      className={`live-pop-in flex flex-wrap items-center gap-4 rounded-xl border p-5 ${
        result.correct
          ? 'border-[#22c55e]/60 bg-[#22c55e]/10'
          : 'border-[#ef4444]/60 bg-[#ef4444]/10'
      }`}
    >
      <FontAwesomeIcon
        icon={result.correct ? faCheck : faXmark}
        className={`text-2xl ${result.correct ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}
        aria-hidden="true"
      />
      <p className="flex-1 text-lg font-medium text-white">
        {result.correct ? 'Oikein!' : 'Väärin'}
        {result.correct && (
          <span className="ml-3 font-mono text-[#22c55e]">
            +{result.points}
          </span>
        )}
      </p>
      {streak >= 2 && (
        <span className="flex items-center gap-2 rounded-full bg-[#f59e0b]/15 px-3 py-1 text-sm font-medium text-[#fbbf24]">
          <FontAwesomeIcon icon={faFire} aria-hidden="true" />
          {streak} oikein putkeen
        </span>
      )}
    </div>
  )
}

/** For the host's screen: how the whole group did. */
function GroupBanner({
  correct,
  players,
}: {
  correct: number
  players: number
}) {
  return (
    <div
      role="status"
      className="live-pop-in flex items-center gap-4 rounded-xl border border-[#1D90F4]/40 bg-[#1D90F4]/10 p-5"
    >
      <FontAwesomeIcon
        icon={faUsers}
        className="text-2xl text-[#38bdf8]"
        aria-hidden="true"
      />
      <p className="text-lg font-medium text-white">
        <span className="font-mono tabular-nums">
          {correct} / {players}
        </span>{' '}
        vastasi oikein
      </p>
    </div>
  )
}
