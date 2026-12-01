import { useEffect } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLock, faUsers } from '@fortawesome/free-solid-svg-icons'
import { card, eyebrow } from '../../profile/profileStyles'
import { ShapeIcon, answerStyle } from '../answerStyles'
import { useNow } from '../useLiveGame'
import type { ClientMessage, GameSnapshot } from '../types'

export default function QuestionScreen({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: (message: ClientMessage) => void
}) {
  const question = snapshot.question
  const answered = snapshot.yourAnswerId !== null
  const now = useNow(true)

  const timeLimit = question?.timeLimitMs ?? 1
  const remainingMs = Math.max(0, (snapshot.phaseEndsAt ?? now) - now)
  const secondsLeft = Math.ceil(remainingMs / 1000)
  const urgent = secondsLeft <= 5

  function choose(optionId: string) {
    if (!question || answered) return
    send({ type: 'answer', questionId: question.id, optionId })
  }

  // Keys 1–4 pick the matching tile, so the game works without a mouse.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!question || answered || event.repeat) return
      if (event.target instanceof HTMLInputElement) return
      const index = ['1', '2', '3', '4'].indexOf(event.key)
      const option = index === -1 ? undefined : question.options.at(index)
      if (option)
        send({ type: 'answer', questionId: question.id, optionId: option.id })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [question, answered, send])

  if (!question) return null

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className={eyebrow}>
          Kysymys {snapshot.questionIndex + 1} / {snapshot.totalQuestions}
          {question.hint && ` · ${question.hint}`}
        </span>
        <span className="flex items-center gap-2 text-[#9fb0c7]">
          <FontAwesomeIcon icon={faUsers} />
          {snapshot.answeredCount} / {snapshot.players.length} vastannut
        </span>
      </div>

      <div className={`${card} p-6 sm:p-8`}>
        <h2 className="text-2xl font-light leading-snug text-white sm:text-3xl">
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
              style={{ width: `${(remainingMs / timeLimit) * 100}%` }}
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
              onClick={() => choose(option.id)}
              disabled={answered}
              aria-pressed={chosen}
              aria-label={`Vastaus ${index + 1}, ${style.shapeName}: ${option.label}`}
              className={`${style.tile} group flex min-h-24 cursor-pointer items-center gap-4 rounded-xl p-5 text-left text-lg font-semibold shadow-lg transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default ${
                answered && !chosen ? 'opacity-30' : ''
              } ${chosen ? 'ring-4 ring-white' : ''}`}
            >
              <ShapeIcon shape={style.shape} className="h-8 w-8 shrink-0" />
              <span className="flex-1">{option.label}</span>
              <kbd className="hidden rounded border border-current/30 px-2 py-0.5 font-mono text-xs opacity-70 sm:inline">
                {index + 1}
              </kbd>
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
            <FontAwesomeIcon icon={faLock} className="mr-2" />
            Vastaus lukittu. Odotetaan muita pelaajia…
          </>
        )}
      </p>
    </div>
  )
}
