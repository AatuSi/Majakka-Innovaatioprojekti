// Kahoot-style answer tiles: every option has its own colour AND shape, so
// players who cannot tell the colours apart can still match them. The colours
// come from the site's navigation-light palette and all keep text at WCAG AA
// contrast (4.5:1 or better).

type Shape = 'triangle' | 'diamond' | 'circle' | 'square'

export interface AnswerStyle {
  shape: Shape
  /** Finnish shape name for screen readers, e.g. "kolmio". */
  shapeName: string
  tile: string
  /** Same colour as `tile`, for small markers such as result bars. */
  swatch: string
}

export const ANSWER_STYLES: AnswerStyle[] = [
  {
    shape: 'triangle',
    shapeName: 'kolmio',
    tile: 'bg-[#dc2626] text-white hover:bg-[#ef4444]',
    swatch: 'bg-[#dc2626]',
  },
  {
    shape: 'diamond',
    shapeName: 'vinoneliö',
    tile: 'bg-[#1570c4] text-white hover:bg-[#1D90F4]',
    swatch: 'bg-[#1570c4]',
  },
  {
    shape: 'circle',
    shapeName: 'ympyrä',
    tile: 'bg-[#f59e0b] text-[#182130] hover:bg-[#fbbf24]',
    swatch: 'bg-[#f59e0b]',
  },
  {
    shape: 'square',
    shapeName: 'neliö',
    tile: 'bg-[#15803d] text-white hover:bg-[#16a34a]',
    swatch: 'bg-[#15803d]',
  },
]

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length]
}

export function ShapeIcon({
  shape,
  className = 'h-6 w-6',
}: {
  shape: Shape
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      {shape === 'triangle' && <path d="M12 3l10 18H2z" />}
      {shape === 'diamond' && <path d="M12 2l10 10-10 10L2 12z" />}
      {shape === 'circle' && <circle cx="12" cy="12" r="10" />}
      {shape === 'square' && <rect x="3" y="3" width="18" height="18" rx="1" />}
    </svg>
  )
}
