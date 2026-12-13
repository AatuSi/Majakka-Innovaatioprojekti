// Messages between the live quiz UI and the game server.
//
// The screens only ever talk to a GameTransport. In a real game that is
// SocketGameTransport, which exchanges these messages with the backend over
// Socket.IO (backend/live_quiz/). In the practice game it is LocalGameServer,
// which runs the same game in the browser against simulated opponents.
// Changing a type here means changing both, and the backend's messages.py
// and game.py with them.

export type GamePhase =
  | 'lobby' // players join, host picks the quiz and scoring
  | 'countdown' // short "get ready" screen before each question
  | 'question' // answering, until the timer runs out or everyone answered
  | 'reveal' // correct answer, explanation and how everyone answered
  | 'leaderboard' // standings between questions
  | 'podium' // final results

/** Speed: faster correct answers score more, like Kahoot. Accuracy: every correct answer scores the same. */
export type ScoringMode = 'speed' | 'accuracy'

export interface GameSettings {
  /** One of the snapshot's quizChoices, or null for a mix of them all. */
  quizId: string | null
  mode: ScoringMode
}

/** A quiz the host can pick the questions from. */
export interface QuizChoice {
  id: string
  name: string
  questionCount: number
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
  /** False while the player's device is offline; they keep their place. */
  connected: boolean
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
  hint?: string | null
  /** Empty during the countdown: the answers appear with the timer. */
  options: PublicOption[]
  timeLimitMs: number
}

export interface RevealInfo {
  correctOptionId: string
  explanation?: string | null
  /** Picture that goes with the explanation. */
  imageUrl?: string | null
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
  /** The server's clock when this was sent (ms since epoch). */
  serverNow: number
  /** Who this snapshot is for. playerId is null until they have joined. */
  you: { playerId: string | null; isHost: boolean }
  settings: GameSettings
  quizChoices: QuizChoice[]
  /** Sorted by place. */
  players: PlayerSummary[]
  /** 0-based index of the current (or next, in countdown) question. */
  questionIndex: number
  totalQuestions: number
  /** Shown in the countdown (without options), question and reveal phases. */
  question: PublicQuestion | null
  /**
   * When the current countdown or question ends (ms since epoch), so that
   * everyone runs out of time at the same moment. The transport converts
   * the server's time to this device's clock.
   */
  phaseEndsAt: number | null
  answeredCount: number
  /** This player's locked-in answer for the current question. */
  yourAnswerId: string | null
  reveal: RevealInfo | null
  /** Filled in on the podium, for players. */
  finalStats: FinalStats | null
}

export type ClientMessage =
  | { type: 'join'; nickname: string } // again to change the name, in the lobby
  | { type: 'leave' }
  | { type: 'answer'; questionId: string; optionId: string }
  // Host only:
  | { type: 'configure'; settings: GameSettings } // in the lobby
  | { type: 'start' }
  | { type: 'next' } // reveal -> leaderboard -> next question
  | { type: 'playAgain' } // from the podium, back to the lobby
  | { type: 'kick'; playerId: string }
  | { type: 'end' } // closes the game for everyone

/** The server's answer to a message. `error` is a code, see errorMessages.ts. */
export type Reply = { ok: true } | { ok: false; error: string }

export type Send = (message: ClientMessage) => Promise<Reply>

export interface LiveGameState {
  /** Null until the first snapshot arrives. */
  snapshot: GameSnapshot | null
  /**
   * connecting: no snapshot yet. online: up to date. reconnecting: the
   * connection dropped and is being restored. closed: over for good, see
   * closedReason.
   */
  connection: 'connecting' | 'online' | 'reconnecting' | 'closed'
  /** A code, see errorMessages.ts. */
  closedReason: string | null
  /** True after the host has removed this player from the game. */
  removed: boolean
}

export interface GameTransport {
  subscribe: (listener: () => void) => () => void
  /** Must return the same object until something changes. */
  getState: () => LiveGameState
  send: Send
  /** Stop timers / close the connection. */
  dispose: () => void
}
