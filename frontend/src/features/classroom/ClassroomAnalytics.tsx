import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBullseye,
  faClock,
  faHourglassHalf,
  faSort,
  faSortDown,
  faSortUp,
  faUserMinus,
  faUsers,
} from '@fortawesome/free-solid-svg-icons'
import type { ClassroomAnalyticsResponse, ClassroomStudentStats } from '../../client'
import { PASS_RATIO } from '../profile/attemptHistory'
import { card, iconBadge, insetPanel } from '../profile/profileStyles'
import { formatDay, formatPercent, formatSeconds, studentName } from './format'

type SortKey = 'name' | 'attempts' | 'accuracy' | 'time' | 'last'
type Sort = { key: SortKey; descending: boolean }

// Missing values (nobody answered yet) always sort last, in either direction.
const sortValue: Record<SortKey, (s: ClassroomStudentStats) => string | number | null> = {
  name: (s) => studentName(s).toLowerCase(),
  attempts: (s) => s.completed_attempts,
  accuracy: (s) => s.accuracy ?? null,
  time: (s) => s.total_time_seconds,
  last: (s) => s.last_completed_at ?? null,
}

function sortStudents(students: ClassroomStudentStats[], sort: Sort) {
  const value = sortValue[sort.key]

  return [...students].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === y) return 0
    if (x === null) return 1
    if (y === null) return -1
    const order = x < y ? -1 : 1
    return sort.descending ? -order : order
  })
}

function AccuracyBadge({ ratio }: { ratio?: number | null }) {
  if (ratio === null || ratio === undefined) {
    return <span className="text-[#718096]">–</span>
  }

  return (
    <span
      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        ratio >= PASS_RATIO
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      }`}
    >
      {formatPercent(ratio)}
    </span>
  )
}

export default function ClassroomAnalytics({
  analytics,
  onRemoveStudent,
}: {
  analytics: ClassroomAnalyticsResponse
  onRemoveStudent: (student: ClassroomStudentStats) => void
}) {
  const { summary, students, quizzes } = analytics
  const [sort, setSort] = useState<Sort>({ key: 'name', descending: false })
  const sorted = sortStudents(students, sort)

  const summaryCards = [
    {
      label: 'Aktiivisia oppilaita',
      value: `${summary.active_student_count}/${summary.student_count}`,
      hint: 'Suorittanut ainakin yhden tietovisan',
      icon: faUsers,
    },
    {
      label: 'Keskimääräinen osuvuus',
      value: formatPercent(summary.average_accuracy),
      hint: 'Oppilaiden osuvuuksien keskiarvo',
      icon: faBullseye,
    },
    {
      label: 'Aikaa / suoritus',
      value: formatSeconds(summary.average_time_seconds),
      hint: `${summary.completed_attempts} suoritusta yhteensä`,
      icon: faClock,
    },
    {
      label: 'Aikaa / oppilas',
      value: formatSeconds(summary.average_total_time_seconds),
      hint: 'Aktiivisten oppilaiden kokonaisaika',
      icon: faHourglassHalf,
    },
  ]

  const columns: { key: SortKey; label: string }[] = [
    { key: 'name', label: 'Oppilas' },
    { key: 'attempts', label: 'Suoritukset' },
    { key: 'accuracy', label: 'Osuvuus' },
    { key: 'time', label: 'Aika yhteensä' },
    { key: 'last', label: 'Viimeksi' },
  ]

  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, descending: !current.descending }
        : // Names read best A to Z, numbers best biggest first.
          { key, descending: key !== 'name' },
    )

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((item) => (
          <div key={item.label} className={`${card} flex items-center gap-4 p-5`}>
            <div className={iconBadge}>
              <FontAwesomeIcon icon={item.icon} fixedWidth />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-light text-white">{item.value}</div>
              <div className="text-xs text-[#c3cddb]">{item.label}</div>
              <div className="text-[11px] text-[#718096]">{item.hint}</div>
            </div>
          </div>
        ))}
      </div>

      <section className={`${card} p-6 sm:p-8`}>
        <h3 className="text-xl font-light text-white">Oppilaat</h3>
        <p className="mt-1 text-sm font-light text-[#9fb0c7]">
          Mukana vain luokkaan liittymisen jälkeen suoritetut tietovisat.
        </p>

        <div className={`${insetPanel} mt-6 overflow-x-auto`}>
          <table className="w-full text-left text-sm text-[#c3cddb]">
            <thead className="border-b border-[#2A3548] text-[11px] uppercase tracking-widest text-[#718096]">
              <tr>
                {columns.map((column) => {
                  const active = sort.key === column.key
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
                      className="px-5 py-3 font-normal"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        className={`inline-flex items-center gap-1.5 uppercase tracking-widest transition hover:text-white cursor-pointer ${active ? 'text-[#38bdf8]' : ''}`}
                      >
                        {column.label}
                        <FontAwesomeIcon
                          icon={active ? (sort.descending ? faSortDown : faSortUp) : faSort}
                          className="text-[10px]"
                        />
                      </button>
                    </th>
                  )
                })}
                <th scope="col" className="px-5 py-3 text-right font-normal">
                  <span className="sr-only">Toiminto</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A3548]/50">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center font-light text-[#9fb0c7]">
                    Luokassa ei ole vielä oppilaita. Jaa liittymiskoodi oppilaillesi.
                  </td>
                </tr>
              ) : (
                sorted.map((student) => {
                  const name = studentName(student)
                  return (
                    <tr key={student.user_id} className="transition-colors hover:bg-[#1D90F4]/5">
                      <td className="px-5 py-4">
                        <div className="font-medium text-white">{name}</div>
                        <div className="text-xs text-[#718096]">
                          {name !== student.username && `${student.username} · `}
                          liittyi {formatDay(student.joined_at)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        {student.completed_attempts}
                        <span className="text-xs text-[#718096]">
                          {' '}
                          ({student.quizzes_completed} {student.quizzes_completed === 1 ? 'visa' : 'visaa'})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <AccuracyBadge ratio={student.accuracy} />
                        {student.answer_count > 0 && (
                          <span className="ml-2 text-xs text-[#718096]">
                            {student.correct_count}/{student.answer_count}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-light">
                        {student.completed_attempts > 0 ? formatSeconds(student.total_time_seconds) : '–'}
                        {student.average_time_seconds != null && (
                          <div className="text-xs text-[#718096]">
                            {formatSeconds(student.average_time_seconds)} / suoritus
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-light">
                        {formatDay(student.last_completed_at)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveStudent(student)}
                          aria-label={`Poista ${name} luokasta`}
                          title="Poista luokasta"
                          className="rounded-lg p-2 text-[#718096] transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                        >
                          <FontAwesomeIcon icon={faUserMinus} />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${card} p-6 sm:p-8`}>
        <h3 className="text-xl font-light text-white">Tietovisat</h3>
        <p className="mt-1 text-sm font-light text-[#9fb0c7]">
          Osuvuus on oikeiden vastausten osuus kaikista luokan vastauksista.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {quizzes.map((quiz) => {
            const percent = Math.round((quiz.accuracy ?? 0) * 100)
            const tried = quiz.accuracy !== null && quiz.accuracy !== undefined

            return (
              <div key={quiz.quiz_id} className={`${insetPanel} flex flex-col gap-4 p-5`}>
                <h4 className="text-base font-medium text-white">{quiz.quiz_name ?? 'Nimetön tietovisa'}</h4>

                {tried ? (
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-3xl font-light text-white">{percent}%</span>
                      <span className="text-xs text-[#9fb0c7]">oikein</span>
                    </div>
                    <div
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0F1724]"
                      role="progressbar"
                      aria-label={`${quiz.quiz_name ?? 'Tietovisa'}: luokan osuvuus`}
                      aria-valuenow={percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full rounded-full ${(quiz.accuracy ?? 0) >= PASS_RATIO ? 'bg-emerald-400' : 'bg-rose-400'}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-light text-[#9fb0c7]">Kukaan ei ole vielä suorittanut tätä.</p>
                )}

                <dl className="space-y-1 text-xs text-[#9fb0c7]">
                  <div className="flex justify-between">
                    <dt>Suorittaneita oppilaita</dt>
                    <dd className="text-[#c3cddb]">
                      {quiz.student_count}/{summary.student_count}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Suorituksia</dt>
                    <dd className="text-[#c3cddb]">{quiz.completed_attempts}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Keskimääräinen kesto</dt>
                    <dd className="text-[#c3cddb]">{formatSeconds(quiz.average_time_seconds)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Kysymyksiä</dt>
                    <dd className="text-[#c3cddb]">{quiz.question_count}</dd>
                  </div>
                </dl>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
