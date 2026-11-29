import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChalkboardUser, faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { joinClassroom, leaveClassroom, listJoinedClassrooms } from '../../client'
import type { JoinedClassroomResponse } from '../../client'
import { getApiErrorMessage } from '../../api/errors'
import { showToast } from '../../components/toastStore'
import { card, eyebrow, iconBadge, input, insetPanel, primaryButton, sectionIntro, sectionTitle } from '../profile/profileStyles'
import { formatDay } from './format'

const joinMessages = {
  byDetail: {
    'Classroom not found': 'Luokkaa ei löytynyt. Tarkista koodi opettajaltasi.',
    'Already joined this classroom': 'Olet jo tässä luokassa.',
    'You teach this classroom': 'Et voi liittyä omaan luokkaasi.',
  },
  byStatus: { 422: 'Kirjoita opettajalta saamasi koodi.' },
}

/** On a student's profile: join a classroom with the teacher's code, or leave one. */
export default function JoinClassroomCard() {
  const [classrooms, setClassrooms] = useState<JoinedClassroomResponse[]>([])
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void listJoinedClassrooms().then((result) => {
      if (result.error) setError(getApiErrorMessage(result))
      else setClassrooms(result.data ?? [])
    })
  }, [])

  const handleJoin = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (joining) return

    setError(null)
    setJoining(true)
    const result = await joinClassroom({ body: { code } })
    setJoining(false)

    if (result.error) {
      setError(getApiErrorMessage(result, joinMessages))
      return
    }

    setCode('')
    setClassrooms((current) => [result.data, ...current])
    showToast(`Liityit luokkaan ${result.data.name}`)
  }

  const handleLeave = async (classroom: JoinedClassroomResponse) => {
    if (!window.confirm(`Poistutaanko luokasta ${classroom.name}? Opettaja ei enää näe tuloksiasi.`)) return

    setError(null)
    const result = await leaveClassroom({ path: { classroom_id: classroom.id } })

    if (result.error) {
      setError(getApiErrorMessage(result))
      return
    }

    setClassrooms((current) => current.filter((c) => c.id !== classroom.id))
  }

  return (
    <section className={`${card} p-6 sm:p-8`}>
      <span className={eyebrow}>Luokka</span>
      <h3 className={`mt-1 ${sectionTitle}`}>Liity luokkaan</h3>
      <p className={sectionIntro}>
        Kirjoita opettajalta saamasi koodi. Opettaja näkee niiden tietovisojen tulokset, jotka
        suoritat liittymisen jälkeen.
      </p>

      <form onSubmit={handleJoin} className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="classroom-code" className="sr-only">
          Luokan koodi
        </label>
        <input
          id="classroom-code"
          type="text"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Esim. K7M2QX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          required
          className={`${input} font-mono uppercase tracking-[0.3em] sm:max-w-xs`}
        />
        <button type="submit" disabled={joining || !code.trim()} className={primaryButton}>
          {joining ? 'Liitytään...' : 'Liity'}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm text-rose-300">
          {error}
        </p>
      )}

      {classrooms.length > 0 && (
        <ul className="mt-6 space-y-3">
          {classrooms.map((classroom) => (
            <li key={classroom.id} className={`${insetPanel} flex items-center gap-4 p-4`}>
              <div className={iconBadge}>
                <FontAwesomeIcon icon={faChalkboardUser} fixedWidth />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">{classroom.name}</p>
                <p className="text-xs text-[#9fb0c7]">
                  {classroom.teacher_name} · liityit {formatDay(classroom.joined_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleLeave(classroom)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/10 cursor-pointer"
              >
                <FontAwesomeIcon icon={faRightFromBracket} />
                Poistu
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
