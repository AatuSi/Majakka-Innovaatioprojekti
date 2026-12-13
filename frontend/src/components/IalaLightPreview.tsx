import { useId } from 'react'
import { lightPatternKeyframes, parseLightPattern } from './ialaLightPattern'

/**
 * One animated IALA light that flashes in the rhythm and colour of its code,
 * for example "Q(6)+LFl" or "Fl(2) R". Used by the light builder on the IALA
 * page and by the quizzes.
 */
export default function IalaLightPreview({
  code,
  size = 64,
  hideLabel = false,
}: {
  code: string
  /** Diameter of the light in pixels. */
  size?: number
  /**
   * Leave the light's type out of the screen reader label, for a question
   * that asks the user to recognise it.
   */
  hideLabel?: boolean
}) {
  // Each light needs its own keyframes, so several can be on one page.
  const animationName = `iala-light-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const pattern = parseLightPattern(code)

  const glow = (color: string) =>
    `0 0 ${size * 0.375}px ${size * 0.15625}px ${color}cc, 0 0 ${size * 1.25}px ${size * 0.46875}px ${color}55`

  if (!pattern) {
    return (
      <span
        role="img"
        aria-label="Valo ei vilku, koska rytmiä ei voitu tulkita"
        className="relative block rounded-full bg-white opacity-[0.04]"
        style={{ width: size, height: size }}
      />
    )
  }

  const label = hideLabel
    ? 'Tunnistettava valo'
    : pattern.steady
      ? `${pattern.colorLabel} kiinteä valo`
      : `${pattern.colorLabel} valo, ${pattern.name}, ${pattern.period} sekunnin jakso`

  if (pattern.steady) {
    return (
      <span
        role="img"
        aria-label={label}
        className="relative block rounded-full"
        style={{
          width: size,
          height: size,
          backgroundColor: pattern.color,
          boxShadow: glow(pattern.color),
        }}
      />
    )
  }

  return (
    <>
      <style>{`
        @keyframes ${animationName} {
          ${lightPatternKeyframes(pattern)}
          100% { opacity: 0.04; transform: scale(0.92); }
        }
      `}</style>
      <span
        // A new key restarts the animation when the code changes.
        key={`${pattern.notation}-${pattern.color}`}
        role="img"
        aria-label={label}
        className="relative block rounded-full"
        style={{
          width: size,
          height: size,
          animation: `${animationName} ${pattern.period}s linear infinite`,
          backgroundColor: pattern.color,
          boxShadow: glow(pattern.color),
        }}
      />
    </>
  )
}
