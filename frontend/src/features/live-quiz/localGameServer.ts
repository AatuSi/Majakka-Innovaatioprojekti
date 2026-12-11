import { pickQuestions, practiceQuizChoices } from './demoQuestions'
import type { ServerQuestion } from './demoQuestions'
import { pointsForAnswer, rankByScore } from './scoring'
import type {
  ClientMessage,
  GamePhase,
  GameSettings,
  GameSnapshot,
  GameTransport,
  LiveGameState,
  PlayerSummary,
  Reply,
  RevealInfo,
} from './types'

export const QUESTION_TIME_MS = 20_000
export const COUNTDOWN_MS = 3_000
const BOT_JOIN_INTERVAL_MS = 700

const HUMAN_ID = 'you'

/**
 * Simulated opponents. accuracy is the chance of a correct answer, and
 * answers come in somewhere between minMs and maxMs.
 */
const BOTS = [
  { nickname: 'Merikarhu', accuracy: 0.85, minMs: 4_000, maxMs: 12_000 },
  { nickname: 'Majakanvartija', accuracy: 0.75, minMs: 3_000, maxMs: 9_000 },
  { nickname: 'Perämies', accuracy: 0.6, minMs: 2_000, maxMs: 7_000 },
  { nickname: 'Kansipoika', accuracy: 0.45, minMs: 1_500, maxMs: 15_000 },
]

interface InternalPlayer {
  id: string
  nickname: string
  score: number
  streak: number
  previousRank: number
  correctCount: number
  answeredCount: number
  totalAnswerMs: number
  bot?: (typeof BOTS)[number]
}

interface PendingAnswer {
  optionId: string
  elapsedMs: number
}

/**
 * Runs a whole live quiz in the browser for the practice game: it owns the
 * timers, checks and scores answers, and plays the bot opponents. It follows
 * the same rules as the real server (backend/live_quiz/game.py) and speaks
 * the same messages, so the screens cannot tell the two apart. The one
 * player is also the host.
 */
export class LocalGameServer implements GameTransport {
  private listeners = new Set<() => void>()
  private timers = new Set<ReturnType<typeof setTimeout>>()

  private pin = String(100000 + Math.floor(Math.random() * 900000))
  private phase: GamePhase = 'lobby'
  private settings: GameSettings = { quizId: null, mode: 'speed' }
  private players: InternalPlayer[] = []
  private questions: ServerQuestion[] = []
  private questionIndex = 0
  private questionStartedAt = 0
  private phaseEndsAt: number | null = null
  private phaseTimer: ReturnType<typeof setTimeout> | null = null
  private answers = new Map<string, PendingAnswer>()
  private reveal: RevealInfo | null = null

  private state: LiveGameState = {
    snapshot: this.buildSnapshot(),
    connection: 'online',
    closedReason: null,
    removed: false,
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState = () => this.state

  send = (message: ClientMessage): Promise<Reply> => {
    this.handle(message)
    // The practice game has nobody to refuse a move: what is not allowed
    // right now is simply ignored.
    return Promise.resolve({ ok: true })
  }

  private handle(message: ClientMessage) {
    switch (message.type) {
      case 'join':
        return this.join(message.nickname)
      case 'configure':
        if (this.phase === 'lobby') {
          this.settings = message.settings
          this.emit()
        }
        return
      case 'start':
        return this.start()
      case 'answer':
        return this.answer(HUMAN_ID, message.questionId, message.optionId)
      case 'next':
        return this.next()
      case 'playAgain':
        return this.playAgain()
      case 'kick':
        return this.kick(message.playerId)
      case 'leave':
      case 'end':
        // Leaving the page ends a practice game; see dispose.
        return
    }
  }

  dispose = () => {
    this.timers.forEach(clearTimeout)
    this.timers.clear()
  }

  // --- Game flow -----------------------------------------------------------

  private join(nickname: string) {
    const name = nickname.trim()
    if (this.phase !== 'lobby' || !name) return

    const human = this.players.find((player) => player.id === HUMAN_ID)
    if (human) {
      human.nickname = name
      this.emit()
      return
    }

    this.players.push(newPlayer(HUMAN_ID, name))
    this.emit()

    // Opponents trickle in, the way classmates join a real lobby.
    BOTS.forEach((bot, index) => {
      this.later(BOT_JOIN_INTERVAL_MS * (index + 1), () => {
        if (this.phase !== 'lobby') return
        this.players.push({ ...newPlayer(`bot-${index}`, bot.nickname), bot })
        this.emit()
      })
    })
  }

  private start() {
    if (this.phase !== 'lobby' || !this.isHumanJoined()) return
    this.questions = pickQuestions(this.settings.quizId)
    this.players.forEach(resetPlayer)
    this.showCountdown(0)
  }

  private showCountdown(index: number) {
    this.questionIndex = index
    this.answers.clear()
    this.reveal = null
    this.setPhase('countdown', COUNTDOWN_MS, () => this.showQuestion())
  }

  private showQuestion() {
    this.questionStartedAt = Date.now()
    this.setPhase('question', QUESTION_TIME_MS, () => this.endQuestion())

    const question = this.questions[this.questionIndex]
    for (const player of this.players) {
      if (player.bot) this.scheduleBotAnswer(player, question)
    }
  }

  private answer(playerId: string, questionId: string, optionId: string) {
    const question = this.questions[this.questionIndex]
    if (
      this.phase !== 'question' ||
      question.id !== questionId ||
      this.answers.has(playerId) ||
      !question.options.some((option) => option.id === optionId)
    ) {
      return
    }

    this.answers.set(playerId, {
      optionId,
      elapsedMs: Date.now() - this.questionStartedAt,
    })

    if (this.answers.size === this.players.length) {
      this.endQuestion()
    } else {
      this.emit()
    }
  }

  private endQuestion() {
    if (this.phase !== 'question') return
    const question = this.questions[this.questionIndex]

    const ranksBefore = rankByScore(this.players)
    const answerCounts: Record<string, number> = {}
    for (const option of question.options) answerCounts[option.id] = 0

    let you: RevealInfo['you'] = null
    for (const player of this.players) {
      player.previousRank = ranksBefore.get(player.id) ?? 1
      const answer = this.answers.get(player.id)
      if (!answer) {
        player.streak = 0
        continue
      }

      const correct = answer.optionId === question.correctOptionId
      const points = pointsForAnswer({
        correct,
        elapsedMs: answer.elapsedMs,
        timeLimitMs: QUESTION_TIME_MS,
        mode: this.settings.mode,
      })

      answerCounts[answer.optionId] += 1
      player.score += points
      player.streak = correct ? player.streak + 1 : 0
      player.answeredCount += 1
      player.totalAnswerMs += answer.elapsedMs
      if (correct) player.correctCount += 1
      if (player.id === HUMAN_ID) {
        you = { optionId: answer.optionId, correct, points }
      }
    }

    // Before the first question everyone is tied, so there is no earlier
    // place to compare with: no up/down arrows after question one.
    if (this.questionIndex === 0) {
      const ranksNow = rankByScore(this.players)
      for (const player of this.players) {
        player.previousRank = ranksNow.get(player.id) ?? 1
      }
    }

    this.reveal = {
      correctOptionId: question.correctOptionId,
      explanation: question.explanation,
      answerCounts,
      you,
    }
    // The host moves on when everyone has read the explanation.
    this.setPhase('reveal')
  }

  private next() {
    const isLast = this.questionIndex === this.questions.length - 1
    if (this.phase === 'reveal') {
      this.setPhase(isLast ? 'podium' : 'leaderboard')
    } else if (this.phase === 'leaderboard') {
      this.showCountdown(this.questionIndex + 1)
    }
  }

  private kick(playerId: string) {
    if (playerId === HUMAN_ID) return
    this.players = this.players.filter((player) => player.id !== playerId)
    this.answers.delete(playerId)

    if (
      this.phase === 'question' &&
      this.answers.size === this.players.length
    ) {
      this.endQuestion()
    } else {
      this.emit()
    }
  }

  private playAgain() {
    if (this.phase !== 'podium') return
    this.players.forEach(resetPlayer)
    this.questions = []
    this.questionIndex = 0
    this.reveal = null
    this.setPhase('lobby')
  }

  // --- Bots ----------------------------------------------------------------

  private scheduleBotAnswer(player: InternalPlayer, question: ServerQuestion) {
    const bot = player.bot
    if (!bot) return

    // Now and then a bot runs out of time, like real players do.
    if (Math.random() < 0.05) return

    const delay = bot.minMs + Math.random() * (bot.maxMs - bot.minMs)
    const wrongOptions = question.options.filter(
      (option) => option.id !== question.correctOptionId,
    )
    const optionId =
      Math.random() < bot.accuracy
        ? question.correctOptionId
        : wrongOptions[Math.floor(Math.random() * wrongOptions.length)].id

    this.later(Math.min(delay, QUESTION_TIME_MS - 250), () =>
      this.answer(player.id, question.id, optionId),
    )
  }

  // --- Helpers -------------------------------------------------------------

  private setPhase(phase: GamePhase, durationMs?: number, onEnd?: () => void) {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer)
      this.timers.delete(this.phaseTimer)
      this.phaseTimer = null
    }

    this.phase = phase
    this.phaseEndsAt = durationMs ? Date.now() + durationMs : null
    if (durationMs && onEnd) this.phaseTimer = this.later(durationMs, onEnd)
    this.emit()
  }

  private later(ms: number, callback: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      callback()
    }, ms)
    this.timers.add(timer)
    return timer
  }

  private isHumanJoined() {
    return this.players.some((player) => player.id === HUMAN_ID)
  }

  private emit() {
    this.state = { ...this.state, snapshot: this.buildSnapshot() }
    this.listeners.forEach((listener) => listener())
  }

  private buildSnapshot(): GameSnapshot {
    const ranks = rankByScore(this.players)
    const players: PlayerSummary[] = this.players
      .map((player) => ({
        id: player.id,
        nickname: player.nickname,
        score: player.score,
        streak: player.streak,
        rank: ranks.get(player.id) ?? 1,
        previousRank: player.previousRank,
        connected: true,
      }))
      .sort((a, b) => a.rank - b.rank)

    const question = this.questions[this.questionIndex] as
      ServerQuestion | undefined
    const showQuestion =
      question &&
      (this.phase === 'countdown' ||
        this.phase === 'question' ||
        this.phase === 'reveal')

    const human = this.players.find((player) => player.id === HUMAN_ID)

    return {
      pin: this.pin,
      phase: this.phase,
      serverNow: Date.now(),
      you: { playerId: human ? HUMAN_ID : null, isHost: true },
      settings: this.settings,
      quizChoices: practiceQuizChoices,
      players,
      questionIndex: this.questionIndex,
      totalQuestions: this.questions.length,
      question: showQuestion
        ? {
            id: question.id,
            prompt: question.prompt,
            hint: question.hint,
            // The countdown only teases the topic; answers appear with the timer.
            options: this.phase === 'countdown' ? [] : question.options,
            timeLimitMs: QUESTION_TIME_MS,
          }
        : null,
      phaseEndsAt: this.phaseEndsAt,
      answeredCount: this.answers.size,
      yourAnswerId: this.answers.get(HUMAN_ID)?.optionId ?? null,
      reveal: this.reveal,
      finalStats:
        this.phase === 'podium' && human
          ? {
              correctCount: human.correctCount,
              averageAnswerMs: human.answeredCount
                ? human.totalAnswerMs / human.answeredCount
                : null,
            }
          : null,
    }
  }
}

function newPlayer(id: string, nickname: string): InternalPlayer {
  return {
    id,
    nickname,
    score: 0,
    streak: 0,
    previousRank: 1,
    correctCount: 0,
    answeredCount: 0,
    totalAnswerMs: 0,
  }
}

function resetPlayer(player: InternalPlayer) {
  player.score = 0
  player.streak = 0
  player.previousRank = 1
  player.correctCount = 0
  player.answeredCount = 0
  player.totalAnswerMs = 0
}
