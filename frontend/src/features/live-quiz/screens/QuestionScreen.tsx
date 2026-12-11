import { useEffect } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLock, faUsers } from '@fortawesome/free-solid-svg-icons'
import { card, eyebrow } from '../../profile/profileStyles'
import { ShapeIcon, answerStyle } from '../answerStyles'
import { useNow } from '../useLiveGame'
import type { GameSnapshot, Send } from '../types'

export default function QuestionScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const question = snapshot.question
  // A host who is not playing shows the question on the big screen.
  const playing = snapshot.you.playerId !== null
  const answered = snapshot.yourAnswerId !== null
  const canAnswer = playing && !answered
  const now = useNow(true)

  const timeLimit = question?.timeLimitMs ?? 1
  const remainingMs = Math.max(0, (snapshot.phaseEndsAt ?? now) - now)
  const secondsLeft = Math.ceil(remainingMs / 1000)
  const urgent = secondsLeft <= 5

  // Keys 1–4 pick the matching tile, so the game works without a mouse.
  useEffect(() => {
    if (!question || !canAnswer) return
    const { id, options } = question

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLInputElement) return
      const index = ['1', '2', '3', '4'].indexOf(event.key)
      const option = index === -1 ? undefined : options.at(index)
      if (option) {
        void send({ type: 'answer', questionId: id, optionId: option.id })
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [question, canAnswer, send])

  if (!question) return null
  const questionId = question.id

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className={eyebrow}>
          Kysymys {snapshot.questionIndex + 1} / {snapshot.totalQuestions}
          {question.hint && ` · ${question.hint}`}
        </span>
        <span className="flex items-center gap-2 tabular-nums text-[#9fb0c7]">
          <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
          {snapshot.answeredCount} / {snapshot.players.length} vastannut
        </span>
      </div>

      <div className={`${card} p-6 sm:p-8`}>
        <h2 className="text-balance text-2xl font-light leading-snug text-white sm:text-3xl">
          {question.prompt}
        </h2>

        <div className="mt-6 flex items-center gap-4">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-[#0F1724]"
            aria-hidden="true"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
                urgent ? 'bg-[#ef4444]' : 'bg-[#1D90F4]'
              }`}
              style={{
                width: `${Math.min(100, (remainingMs / timeLimit) * 100)}%`,
              }}
            />
          </div>
          <span
            role="timer"
            aria-label={`${secondsLeft} sekuntia jäljellä`}
            className={`w-10 text-right font-mono text-xl font-semibold tabular-nums ${
              urgent ? 'text-[#ef4444]' : 'text-white'
            }`}
          >
            {secondsLeft}
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {question.options.map((option, index) => {
          const style = answerStyle(index)
          const chosen = snapshot.yourAnswerId === option.id
          return (
            <button
              key={option.id}
              type="button"
              onClick={() =>
                void send({
                  type: 'answer',
                  questionId,
                  optionId: option.id,
                })
              }
              disabled={!canAnswer}
              aria-pressed={playing ? chosen : undefined}
              aria-label={`Vastaus ${index + 1}, ${style.shapeName}: ${option.label}`}
              className={`${style.tile} flex min-h-24 items-center gap-4 rounded-xl p-5 text-left text-lg font-semibold shadow-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                canAnswer ? 'cursor-pointer active:scale-[0.98]' : ''
              } ${answered && !chosen ? 'opacity-30' : ''} ${
                chosen ? 'ring-4 ring-white' : ''
              }`}
            >
              <ShapeIcon shape={style.shape} className="h-8 w-8 shrink-0" />
              <span className="flex-1">{option.label}</span>
              {playing && (
                <kbd className="hidden rounded border border-current/30 px-2 py-0.5 font-mono text-xs opacity-70 sm:inline">
                  {index + 1}
                </kbd>
              )}
            </button>
          )
        })}
      </div>

      <p
        className="min-h-6 text-center text-sm text-[#9fb0c7]"
        aria-live="polite"
      >
        {answered && (
          <>
            <FontAwesomeIcon
              icon={faLock}
              className="mr-2"
              aria-hidden="true"
            />
            Vastaus lukittu. Odotetaan muita pelaajia…
          </>
        )}
        {!playing && 'Pelaajat vastaavat omilla laitteillaan.'}
      </p>
    </div>
  )
}
