// The live quiz's scoring and the practice game's rules, run without a
// browser or a backend.
//
//   npm test
//
// The scoring cases are the same as in backend/tests/test_live_game.py: the
// practice game and the real server must give the same points.

import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'

import {
  COUNTDOWN_MS,
  LocalGameServer,
  QUESTION_TIME_MS,
} from '../src/features/live-quiz/localGameServer'
import { QUESTIONS_PER_GAME } from '../src/features/live-quiz/demoQuestions'
import {
  pointsForAnswer,
  rankByScore,
} from '../src/features/live-quiz/scoring'
import {
  formatPin,
  normalizePin,
} from '../src/features/live-quiz/session'

describe('scoring', () => {
  const cases: Array<[number, number]> = [
    [0, 1000],
    [499, 1000],
    [500, 988],
    [10_000, 750],
    [20_000, 500],
    [25_000, 500],
  ]

  for (const [elapsedMs, expected] of cases) {
    test(`a correct answer after ${elapsedMs} ms scores ${expected}`, () => {
      const points = pointsForAnswer({
        correct: true,
        elapsedMs,
        timeLimitMs: 20_000,
        mode: 'speed',
      })

      assert.equal(points, expected)
    })
  }

  test('accuracy mode ignores speed', () => {
    const points = pointsForAnswer({
      correct: true,
      elapsedMs: 19_000,
      timeLimitMs: 20_000,
      mode: 'accuracy',
    })

    assert.equal(points, 1000)
  })

  test('a wrong answer scores nothing', () => {
    for (const mode of ['speed', 'accuracy'] as const) {
      const points = pointsForAnswer({
        correct: false,
        elapsedMs: 0,
        timeLimitMs: 20_000,
        mode,
      })

      assert.equal(points, 0)
    }
  })

  test('equal scores share a place', () => {
    const ranks = rankByScore([
      { id: 'a', score: 500 },
      { id: 'b', score: 900 },
      { id: 'c', score: 500 },
      { id: 'd', score: 100 },
    ])

    assert.deepEqual(Object.fromEntries(ranks), { b: 1, a: 2, c: 2, d: 4 })
  })
})

describe('PIN input', () => {
  test('keeps six digits whatever else is typed or pasted', () => {
    assert.equal(normalizePin(' 123 456 '), '123456')
    assert.equal(normalizePin('12-34-56-78'), '123456')
    assert.equal(normalizePin('abc'), '')
  })

  test('is shown in two groups', () => {
    assert.equal(formatPin('123456'), '123 456')
    assert.equal(formatPin('1234'), '123 4')
    assert.equal(formatPin('12'), '12')
  })
})

describe('practice game', () => {
  let game: LocalGameServer

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'] })
    game = new LocalGameServer()
  })

  afterEach(() => {
    game.dispose()
    mock.timers.reset()
  })

  const snapshot = () => {
    const current = game.getState().snapshot
    assert.ok(current)
    return current
  }

  /** Joins, lets the bots in and runs the first countdown out. */
  async function startGame() {
    await game.send({ type: 'join', nickname: 'Kippari' })
    mock.timers.tick(5_000)
    await game.send({ type: 'start' })
    mock.timers.tick(COUNTDOWN_MS)
  }

  test('starts in the lobby as host, with the quizzes to choose from', () => {
    assert.equal(snapshot().phase, 'lobby')
    assert.deepEqual(snapshot().you, { playerId: null, isHost: true })
    assert.deepEqual(
      snapshot().quizChoices.map((quiz) => quiz.id),
      ['iala', 'colreg'],
    )
    assert.equal(game.getState().connection, 'online')
  })

  test('cannot start before the player has joined', async () => {
    await game.send({ type: 'start' })

    assert.equal(snapshot().phase, 'lobby')
  })

  test('bots trickle in after the player', async () => {
    await game.send({ type: 'join', nickname: '  Kippari  ' })
    assert.deepEqual(
      snapshot().players.map((player) => player.nickname),
      ['Kippari'],
    )

    mock.timers.tick(5_000)

    assert.equal(snapshot().players.length, 5)
    assert.ok(snapshot().players.every((player) => player.connected))
  })

  test('the host can remove a bot but not themselves', async () => {
    await game.send({ type: 'join', nickname: 'Kippari' })
    mock.timers.tick(5_000)

    await game.send({ type: 'kick', playerId: 'bot-0' })
    await game.send({ type: 'kick', playerId: 'you' })

    assert.equal(snapshot().players.length, 4)
    assert.ok(snapshot().players.some((player) => player.id === 'you'))
  })

  test('the chosen quiz supplies the questions', async () => {
    await game.send({
      type: 'configure',
      settings: { quizId: 'colreg', mode: 'accuracy' },
    })
    await startGame()

    assert.equal(snapshot().totalQuestions, QUESTIONS_PER_GAME)
    assert.match(snapshot().question?.id ?? '', /^colreg-/)
  })

  test('the countdown shows the question without its options', async () => {
    await game.send({ type: 'join', nickname: 'Kippari' })
    await game.send({ type: 'start' })

    assert.equal(snapshot().phase, 'countdown')
    assert.ok(snapshot().question?.prompt)
    assert.deepEqual(snapshot().question?.options, [])
    assert.equal(snapshot().reveal, null)
  })

  test('an answer is locked in and the question ends when time is up', async () => {
    await startGame()
    const question = snapshot().question
    assert.ok(question)
    assert.equal(snapshot().phase, 'question')

    const [first, second] = question.options
    await game.send({
      type: 'answer',
      questionId: question.id,
      optionId: first.id,
    })
    await game.send({
      type: 'answer',
      questionId: question.id,
      optionId: second.id,
    })
    assert.equal(snapshot().yourAnswerId, first.id)

    mock.timers.tick(QUESTION_TIME_MS)

    assert.equal(snapshot().phase, 'reveal')
    assert.equal(snapshot().reveal?.you?.optionId, first.id)
    assert.ok(snapshot().reveal?.correctOptionId)
  })

  test('a whole game runs from the lobby to the podium and back', async () => {
    await startGame()

    for (let index = 0; index < QUESTIONS_PER_GAME; index++) {
      assert.equal(snapshot().phase, 'question')
      assert.equal(snapshot().questionIndex, index)
      mock.timers.tick(QUESTION_TIME_MS)
      assert.equal(snapshot().phase, 'reveal')

      await game.send({ type: 'next' })
      if (index < QUESTIONS_PER_GAME - 1) {
        assert.equal(snapshot().phase, 'leaderboard')
        await game.send({ type: 'next' })
        mock.timers.tick(COUNTDOWN_MS)
      }
    }

    assert.equal(snapshot().phase, 'podium')
    assert.deepEqual(snapshot().finalStats, {
      correctCount: 0,
      averageAnswerMs: null,
    })
    assert.deepEqual(
      snapshot().players.map((player) => player.rank),
      [...snapshot().players.map((player) => player.rank)].sort(),
    )

    await game.send({ type: 'playAgain' })

    assert.equal(snapshot().phase, 'lobby')
    assert.ok(snapshot().players.every((player) => player.score === 0))
  })
})
