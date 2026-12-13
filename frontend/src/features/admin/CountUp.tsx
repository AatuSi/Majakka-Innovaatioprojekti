import { useEffect, useRef, useState } from 'react'

const easeOutQuad = (progress: number) => 1 - (1 - progress) ** 2

interface CountUpOptions {
  /** Animation length in milliseconds. */
  duration?: number
  /** Where the first animation starts, as a fraction of the target. */
  startFraction?: number
}

/**
 * Animates a number for the admin stat cards. The first value counts up from
 * startFraction of itself; later changes (a refresh, a deleted row) continue
 * from the number on screen, so 50 → 49 does not drop back to 15 first.
 */
export function useCountUp(
  endValue: number,
  { duration = 700, startFraction = 0.3 }: CountUpOptions = {},
): number {
  const [count, setCount] = useState(endValue * startFraction)
  const shownRef = useRef(count)

  useEffect(() => {
    // Nothing shown yet (still loading): start from startFraction of the target.
    const startValue = shownRef.current === 0 ? endValue * startFraction : shownRef.current
    let startTime: number | null = null
    let frame: number

    const step = (timestamp: number) => {
      startTime ??= timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const value = startValue + (endValue - startValue) * easeOutQuad(progress)
      shownRef.current = value
      setCount(value)
      if (progress < 1) frame = requestAnimationFrame(step)
    }

    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [endValue, duration, startFraction])

  return count
}
