import { useCallback, useEffect, useRef, useState } from 'react'
import { listAttempts, listIalaLights, listQuizzes, listUsers } from '../../client'
import type {
  IalaLightResponse,
  QuizAttemptResponse,
  QuizResponse,
  UserSummary,
} from '../../client'
import { getApiErrorMessage } from '../../api/errors'

export interface AdminData {
  users: UserSummary[]
  quizzes: QuizResponse[]
  attempts: QuizAttemptResponse[]
  ialaLights: IalaLightResponse[]
}

interface UseAdminDataOptions {
  /** Skip the user list on pages that do not show users. */
  includeUsers?: boolean
  /** Also load the IALA light catalog (only the database page shows it). */
  includeIalaLights?: boolean
  /** Called with a Finnish message when a request fails. */
  onError: (message: string) => void
}

/**
 * Loads the data the admin dashboard pages share. GET /quizzes already nests
 * questions and options, and GET /quiz-attempts nests responses, so three
 * requests are enough. A failed request keeps the previously loaded list.
 *
 * updateData lets a page apply its own saves to the lists without reloading.
 */
export function useAdminData({
  includeUsers = true,
  includeIalaLights = false,
  onError,
}: UseAdminDataOptions) {
  const [data, setData] = useState<AdminData>({
    users: [],
    quizzes: [],
    attempts: [],
    ialaLights: [],
  })
  const [isInitialLoading, setIsInitialLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const isMounted = useRef(false)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  const load = useCallback(
    async (manual: boolean) => {
      if (manual) setIsRefreshing(true)

      const [usersResult, quizzesResult, attemptsResult, lightsResult] = await Promise.all([
        includeUsers ? listUsers() : null,
        listQuizzes(),
        listAttempts(),
        includeIalaLights ? listIalaLights() : null,
      ])

      if (!isMounted.current) return

      const failed = [usersResult, quizzesResult, attemptsResult, lightsResult].find(
        (result) => result?.error !== undefined,
      )
      if (failed) onErrorRef.current(getApiErrorMessage(failed))

      setData((previous) => ({
        users: usersResult?.data ?? previous.users,
        quizzes: quizzesResult.data ?? previous.quizzes,
        attempts: attemptsResult.data ?? previous.attempts,
        ialaLights: lightsResult?.data ?? previous.ialaLights,
      }))
      setIsInitialLoading(false)
      setIsRefreshing(false)
    },
    [includeUsers, includeIalaLights],
  )

  useEffect(() => {
    isMounted.current = true
    void load(false)
    return () => {
      isMounted.current = false
    }
  }, [load])

  const refresh = useCallback(() => load(true), [load])

  return { ...data, isInitialLoading, isRefreshing, refresh, updateData: setData }
}

export function questionCount(quiz: QuizResponse | undefined): number {
  return quiz?.questions?.length ?? 0
}

export function correctCount(attempt: QuizAttemptResponse): number {
  return (attempt.responses ?? []).filter((response) => response.is_correct).length
}

/**
 * Share of the quiz answered correctly, 0–100. Uses the correctness stored
 * with each answer, so later edits to a question do not change past results.
 * Null when there is nothing to divide by.
 */
export function attemptAccuracy(
  attempt: QuizAttemptResponse,
  quizQuestionCount: number,
): number | null {
  const answered = attempt.responses?.length ?? 0
  const total = quizQuestionCount > 0 ? quizQuestionCount : answered
  if (total <= 0) return null
  return (correctCount(attempt) / total) * 100
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
