import { eyebrow } from '../../profile/profileStyles'
import { useNow } from '../useLiveGame'
import type { GameSnapshot } from '../types'

/** "Get ready" screen: shows the topic and question before the answers appear. */
export default function CountdownScreen({
  snapshot,
}: {
  snapshot: GameSnapshot
}) {
  const now = useNow(true)
  const secondsLeft = Math.max(
    1,
    Math.ceil(((snapshot.phaseEndsAt ?? now) - now) / 1000),
  )

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center py-10 text-center">
      <span className={eyebrow}>
        Kysymys {snapshot.questionIndex + 1} / {snapshot.totalQuestions}
        {snapshot.question?.hint && ` · ${snapshot.question.hint}`}
      </span>
      <h2 className="mt-4 text-balance text-3xl font-light leading-snug text-white sm:text-4xl">
        {snapshot.question?.prompt}
      </h2>
      <div
        className="mt-12 flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#1D90F4] text-5xl font-semibold tabular-nums text-white shadow-[0_0_40px_rgba(29,144,244,0.35)]"
        role="timer"
        aria-label={`Vastausvaihtoehdot ${secondsLeft} sekunnin kuluttua`}
      >
        <span key={secondsLeft} className="live-pop-in">
          {secondsLeft}
        </span>
      </div>
      <p className="mt-6 text-sm font-light text-[#9fb0c7]">
        Valmistaudu – vaihtoehdot tulevat pian.
      </p>
    </div>
  )
}
