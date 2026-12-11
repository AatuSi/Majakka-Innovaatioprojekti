import type { ScoringMode } from './types'

export const MAX_POINTS = 1000

/** Answers faster than this always get full points, so a fast tap is not luck. */
const INSTANT_ANSWER_MS = 500

/**
 * Points for one answer, following Kahoot's published formula: the share of
 * the time limit used is halved and taken off the maximum, so a correct
 * answer at the last moment still earns half the points.
 * In accuracy mode speed does not matter.
 */
export function pointsForAnswer({
  correct,
  elapsedMs,
  timeLimitMs,
  mode,
}: {
  correct: boolean
  elapsedMs: number
  timeLimitMs: number
  mode: ScoringMode
}): number {
  if (!correct) return 0
  if (mode === 'accuracy' || elapsedMs < INSTANT_ANSWER_MS) return MAX_POINTS

  const share = Math.min(1, Math.max(0, elapsedMs / timeLimitMs))
  return Math.round(MAX_POINTS * (1 - share / 2))
}

/** 1-based places by score, highest first. Equal scores share a place. */
export function rankByScore<T extends { id: string; score: number }>(
  players: T[],
): Map<string, number> {
  const sorted = [...players].sort((a, b) => b.score - a.score)
  const ranks = new Map<string, number>()
  sorted.forEach((player, index) => {
    const previous = index > 0 ? sorted[index - 1] : null
    const rank =
      previous?.score === player.score
        ? (ranks.get(previous.id) ?? index + 1)
        : index + 1
    ranks.set(player.id, rank)
  })
  return ranks
}
