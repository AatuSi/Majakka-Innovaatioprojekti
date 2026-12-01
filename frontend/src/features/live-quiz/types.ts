// Messages between the live quiz UI and the game server.
//
// The UI only ever talks to a GameTransport. In the demo that is
// LocalGameServer, which runs the whole game in the browser with simulated
// opponents. The real version swaps in a WebSocket transport that sends the
// same messages to the backend, so none of the screens need to change.
// See docs/livevisa-suunnitelma.md for the full contract.

export type GamePhase =
  | 'lobby' // players join, host picks the quiz and scoring
  | 'countdown' // short "get ready" screen before each question
  | 'question' // answering, until the timer runs out or everyone answered
  | 'reveal' // correct answer, explanation and how everyone answered
  | 'leaderboard' // standings between questions
  | 'podium' // final results

/** Speed: faster correct answers score more, like Kahoot. Accuracy: every correct answer scores the same. */
export type ScoringMode = 'speed' | 'accuracy'

export type QuizSet = 'iala' | 'colreg' | 'mixed'

export interface GameSettings {
  quizSet: QuizSet
  mode: ScoringMode
}

export interface PlayerSummary {
  id: string
  nickname: string
  score: number
  /** Correct answers in a row; shown as a streak, does not add points. */
  streak: number
  /** 1-based place, ties share a place. */
  rank: number
  /** Place before the latest question, for the up/down arrows. */
  previousRank: number
}

export interface PublicOption {
  id: string
  label: string
}

/** A question as players see it: never includes the correct answer. */
export interface PublicQuestion {
  id: string
  prompt: string
  /** Topic shown above the prompt, e.g. "Kardinaalimerkit". */
  hint?: string
  options: PublicOption[]
  timeLimitMs: number
}

export interface RevealInfo {
  correctOptionId: string
  explanation?: string
  /** How many players picked each option. */
  answerCounts: Record<string, number>
  /** This player's result; null if they did not answer in time. */
  you: { optionId: string; correct: boolean; points: number } | null
}

export interface FinalStats {
  correctCount: number
  /** Average time to answer, over the questions this player answered. */
  averageAnswerMs: number | null
}

export interface GameSnapshot {
  /** Code players type to join. */
  pin: string
  phase: GamePhase
  /** Who this snapshot is for. playerId is null until they have joined. */
  you: { playerId: string | null; isHost: boolean }
  settings: GameSettings
  /** Sorted by place. */
  players: PlayerSummary[]
  /** 0-based index of the current (or next, in countdown) question. */
  questionIndex: number
  totalQuestions: number
  /** Shown in countdown (hint only) and question/reveal phases. */
  question: PublicQuestion | null
  /**
   * When the current countdown or question ends, as a server timestamp
   * (ms since epoch). Clients compute the remaining time from it instead of
   * running their own timers, so everyone runs out at the same moment.
   */
  phaseEndsAt: number | null
  answeredCount: number
  /** This player's locked-in answer for the current question. */
  yourAnswerId: string | null
  reveal: RevealInfo | null
  /** Filled in on the podium. */
  finalStats: FinalStats | null
}

export type ClientMessage =
  | { type: 'join'; nickname: string }
  | { type: 'configure'; settings: GameSettings } // host only, in lobby
  | { type: 'start' } // host only
  | { type: 'answer'; questionId: string; optionId: string }
  | { type: 'next' } // host only: reveal -> leaderboard -> next question
  | { type: 'playAgain' } // host only, from the podium

export interface GameTransport {
  subscribe: (listener: () => void) => () => void
  /** Must return the same object until something changes. */
  getSnapshot: () => GameSnapshot
  send: (message: ClientMessage) => void
  /** Stop timers / close the connection. */
  dispose: () => void
}
