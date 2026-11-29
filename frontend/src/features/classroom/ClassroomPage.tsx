import { useCallback, useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCopy, faPen, faPlus, faRotate, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons'
import {
  createClassroom,
  deleteClassroom,
  getClassroomAnalytics,
  listClassrooms,
  regenerateJoinCode,
  removeMember,
  updateClassroom,
} from '../../client'
import type { ClassroomAnalyticsResponse, ClassroomResponse, ClassroomStudentStats } from '../../client'
import { getApiErrorMessage } from '../../api/errors'
import { useAuthUser } from '../../components/authUserStore'
import { showToast } from '../../components/toastStore'
import {
  card,
  eyebrow,
  input,
  label,
  primaryButton,
  secondaryButton,
  sectionIntro,
  sectionTitle,
} from '../profile/profileStyles'
import ClassroomAnalytics from './ClassroomAnalytics'
import { studentName } from './format'

const nameMessages = { byStatus: { 422: 'Anna luokalle nimi (enintään 255 merkkiä).' } }

/**
 * The teacher's "Luokka" tab: create classrooms, share the join code and follow
 * the students' progress. Admins see every teacher's classrooms here too.
 */
export default function ClassroomPage() {
  const authUser = useAuthUser()
  const isTeacher = authUser?.role === 'teacher'
  const canView = isTeacher || authUser?.role === 'admin'

  const [classrooms, setClassrooms] = useState<ClassroomResponse[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [analytics, setAnalytics] = useState<ClassroomAnalyticsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [busy, setBusy] = useState(false)

  const selected = classrooms?.find((c) => c.id === selectedId) ?? null

  useEffect(() => {
    if (!canView) return

    void listClassrooms().then((result) => {
      if (result.error) {
        setError(getApiErrorMessage(result))
        return
      }
      const list = result.data ?? []
      setClassrooms(list)
      setSelectedId((current) => current ?? (list.length > 0 ? list[0].id : null))
    })
  }, [canView])

  // The classroom being shown, so a slow answer for another one is dropped.
  const selectedRef = useRef(selectedId)

  const loadAnalytics = useCallback(async (classroomId: string) => {
    const result = await getClassroomAnalytics({ path: { classroom_id: classroomId } })
    if (selectedRef.current !== classroomId) return
    if (result.error) setError(getApiErrorMessage(result))
    else setAnalytics(result.data)
  }, [])

  useEffect(() => {
    selectedRef.current = selectedId
    setAnalytics(null)
    setRenaming(false)
    if (selectedId) void loadAnalytics(selectedId)
  }, [selectedId, loadAnalytics])

  const replaceClassroom = (updated: ClassroomResponse) =>
    setClassrooms((current) => (current ?? []).map((c) => (c.id === updated.id ? updated : c)))

  const handleCreate = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '')

    setError(null)
    setBusy(true)
    const result = await createClassroom({ body: { name } })
    setBusy(false)

    if (result.error) {
      setError(getApiErrorMessage(result, nameMessages))
      return
    }

    setClassrooms((current) => [...(current ?? []), result.data])
    setSelectedId(result.data.id)
    setShowCreate(false)
    showToast(`Luokka ${result.data.name} luotu`)
  }

  const handleRename = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const name = String(new FormData(event.currentTarget).get('name') ?? '')

    setError(null)
    setBusy(true)
    const result = await updateClassroom({ path: { classroom_id: selected.id }, body: { name } })
    setBusy(false)

    if (result.error) {
      setError(getApiErrorMessage(result, nameMessages))
      return
    }

    replaceClassroom(result.data)
    setRenaming(false)
  }

  const handleCopyCode = async () => {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(selected.join_code)
      showToast('Koodi kopioitu')
    } catch {
      // Clipboard access can be blocked; the code is on screen to copy by hand.
      showToast('Kopiointi ei onnistunut, kopioi koodi käsin')
    }
  }

  const handleNewCode = async () => {
    if (!selected) return
    if (!window.confirm('Luodaanko uusi koodi? Vanhalla koodilla ei voi enää liittyä. Nykyiset oppilaat pysyvät luokassa.')) return

    setError(null)
    const result = await regenerateJoinCode({ path: { classroom_id: selected.id } })

    if (result.error) {
      setError(getApiErrorMessage(result))
      return
    }

    replaceClassroom(result.data)
    showToast('Uusi koodi luotu')
  }

  const handleDelete = async () => {
    if (!selected) return
    if (!window.confirm(`Poistetaanko luokka ${selected.name}? Oppilaiden omat tulokset säilyvät.`)) return

    setError(null)
    const result = await deleteClassroom({ path: { classroom_id: selected.id } })

    if (result.error) {
      setError(getApiErrorMessage(result))
      return
    }

    const remaining = (classrooms ?? []).filter((c) => c.id !== selected.id)
    setClassrooms(remaining)
    setSelectedId(remaining[0]?.id ?? null)
    showToast('Luokka poistettu')
  }

  const handleRemoveStudent = async (student: ClassroomStudentStats) => {
    if (!selected) return
    if (!window.confirm(`Poistetaanko ${studentName(student)} luokasta? Oppilaan omat tulokset säilyvät.`)) return

    setError(null)
    const result = await removeMember({
      path: { classroom_id: selected.id, user_id: student.user_id },
    })

    if (result.error) {
      setError(getApiErrorMessage(result))
      return
    }

    replaceClassroom({ ...selected, student_count: selected.student_count - 1 })
    void loadAnalytics(selected.id)
  }

  if (!canView) {
    return <p className="text-[#9fb0c7]">Tämä sivu on vain opettajille.</p>
  }

  const createForm = (
    <form onSubmit={handleCreate} className={`${card} flex flex-col gap-4 p-6 sm:flex-row sm:items-end`}>
      <div className="flex-1 space-y-2">
        <label htmlFor="classroom-name" className={label}>
          Luokan nimi
        </label>
        <input id="classroom-name" name="name" type="text" maxLength={255} required placeholder="Esim. Merenkulku 7A" className={input} />
      </div>
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Luodaan...' : 'Luo luokka'}
      </button>
    </form>
  )

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className={eyebrow}>{isTeacher ? 'Opettaja' : 'Ylläpito'}</span>
          <h2 className={`mt-1 ${sectionTitle}`}>{isTeacher ? 'Luokkani' : 'Kaikki luokat'}</h2>
          <p className={sectionIntro}>Seuraa oppilaidesi tietovisatuloksia ja edistymistä.</p>
        </div>

        {classrooms && classrooms.length > 0 && (
          <div className="flex items-center gap-3">
            <label htmlFor="classroom-select" className="sr-only">
              Valitse luokka
            </label>
            <select
              id="classroom-select"
              value={selectedId ?? ''}
              onChange={(event) => setSelectedId(event.target.value)}
              className={`${input} w-auto min-w-48 cursor-pointer`}
            >
              {classrooms.map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name} ({classroom.student_count})
                </option>
              ))}
            </select>
            {isTeacher && (
              <button
                type="button"
                onClick={() => setShowCreate((open) => !open)}
                aria-expanded={showCreate}
                className={secondaryButton}
              >
                <FontAwesomeIcon icon={showCreate ? faXmark : faPlus} />
                {showCreate ? 'Peruuta' : 'Uusi luokka'}
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}

      {classrooms === null ? (
        !error && <p className="text-sm font-light text-[#9fb0c7]">Ladataan luokkia...</p>
      ) : classrooms.length === 0 ? (
        isTeacher ? (
          <div className="flex flex-col gap-4">
            <p className="font-light text-[#c3cddb]">
              Sinulla ei ole vielä luokkia. Luo luokka ja jaa sen koodi oppilaillesi, niin he voivat
              liittyä siihen profiilistaan.
            </p>
            {createForm}
          </div>
        ) : (
          <p className="font-light text-[#9fb0c7]">Kukaan opettaja ei ole vielä luonut luokkaa.</p>
        )
      ) : (
        <>
          {showCreate && createForm}

          {selected && (
            <section className={`${card} flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between`}>
              <div className="min-w-0">
                {renaming ? (
                  <form onSubmit={handleRename} className="flex flex-wrap items-center gap-3">
                    <label htmlFor="classroom-rename" className="sr-only">
                      Luokan nimi
                    </label>
                    <input
                      id="classroom-rename"
                      name="name"
                      type="text"
                      defaultValue={selected.name}
                      maxLength={255}
                      required
                      autoFocus
                      className={`${input} w-64`}
                    />
                    <button type="submit" disabled={busy} className={secondaryButton}>
                      Tallenna
                    </button>
                    <button type="button" onClick={() => setRenaming(false)} className="text-sm text-[#9fb0c7] hover:text-white cursor-pointer">
                      Peruuta
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-3">
                    <h3 className="truncate text-2xl font-light text-white">{selected.name}</h3>
                    <button
                      type="button"
                      onClick={() => setRenaming(true)}
                      aria-label="Nimeä luokka uudelleen"
                      title="Nimeä uudelleen"
                      className="rounded-lg p-2 text-[#718096] transition hover:bg-[#1D90F4]/10 hover:text-[#38bdf8] cursor-pointer"
                    >
                      <FontAwesomeIcon icon={faPen} className="text-sm" />
                    </button>
                  </div>
                )}
                <p className="mt-1 text-sm font-light text-[#9fb0c7]">
                  {selected.student_count} {selected.student_count === 1 ? 'oppilas' : 'oppilasta'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-[#1D90F4]/40 bg-[#0F1724] px-5 py-3 text-center">
                  <div className="text-[10px] uppercase tracking-widest text-[#718096]">Liittymiskoodi</div>
                  <div className="font-mono text-2xl tracking-[0.3em] text-white" aria-live="polite">
                    {selected.join_code}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => void handleCopyCode()} className={secondaryButton}>
                    <FontAwesomeIcon icon={faCopy} />
                    Kopioi
                  </button>
                  <button type="button" onClick={() => void handleNewCode()} className={secondaryButton}>
                    <FontAwesomeIcon icon={faRotate} />
                    Uusi koodi
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Poista luokka"
                  title="Poista luokka"
                  className="self-start rounded-lg p-2 text-[#718096] transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              </div>
            </section>
          )}

          {analytics ? (
            <ClassroomAnalytics analytics={analytics} onRemoveStudent={(s) => void handleRemoveStudent(s)} />
          ) : (
            !error && <p className="text-sm font-light text-[#9fb0c7]">Ladataan tilastoja...</p>
          )}
        </>
      )}
    </div>
  )
}
