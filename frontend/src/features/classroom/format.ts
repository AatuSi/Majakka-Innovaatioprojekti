// Formatting shared by the classroom pages.

/** 0.756 → "76 %", null → "–" (nothing answered yet). */
export function formatPercent(ratio?: number | null) {
  if (ratio === null || ratio === undefined) return '–'
  return `${Math.round(ratio * 100)} %`
}

/** Seconds as "45 s", "3 min 20 s" or "1 h 5 min". Averages may be fractional. */
export function formatSeconds(seconds?: number | null) {
  if (seconds === null || seconds === undefined) return '–'

  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60

  if (hours > 0) return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`
  if (mins > 0) return secs > 0 ? `${mins} min ${secs} s` : `${mins} min`
  return `${secs} s`
}

export function formatDay(iso?: string | null) {
  return iso ? new Date(iso).toLocaleDateString('fi-FI') : '–'
}

/** The name the student filled in, otherwise the username. */
export function studentName(student: {
  username: string
  first_name?: string | null
  last_name?: string | null
}) {
  return [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username
}
