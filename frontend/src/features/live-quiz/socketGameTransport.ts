import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import { clearTokens, loadTokens, saveTokens } from './session'
import type {
  ClientMessage,
  GameSnapshot,
  GameTransport,
  LiveGameState,
  Reply,
} from './types'

const REPLY_TIMEOUT_MS = 8_000

/** Refusals after which trying again cannot help, see server.py. */
const FINAL_REFUSALS = ['game-not-found', 'invalid-token', 'invalid-auth']

/**
 * Plays a game that runs on the backend, over Socket.IO.
 *
 * The server sends the whole game as a snapshot after every change, so this
 * class holds no game logic: it keeps the latest snapshot, passes the
 * player's moves on and reports how the connection is doing. Socket.IO
 * reconnects by itself, and the stored token puts the player back in their
 * place when it does.
 */
export class SocketGameTransport implements GameTransport {
  private listeners = new Set<() => void>()
  private socket: Socket
  private state: LiveGameState = {
    snapshot: null,
    connection: 'connecting',
    closedReason: null,
    removed: false,
  }
  /** Server clock minus this device's clock, from the quickest snapshot. */
  private clockOffsetMs: number | null = null

  constructor(
    apiUrl: string,
    private pin: string,
  ) {
    this.socket = io(apiUrl, {
      // Read on every attempt, so a reconnect carries the latest token.
      auth: (send) => send({ pin, ...loadTokens(pin) }),
    })

    this.socket.on('snapshot', (snapshot: GameSnapshot) => {
      this.setState({
        snapshot: this.toLocalClock(snapshot),
        connection: 'online',
        // Back in the game: the "you were removed" note has done its job.
        removed: this.state.removed && snapshot.you.playerId === null,
      })
    })

    this.socket.on('ended', ({ reason }: { reason: string }) => {
      this.close(reason)
    })

    this.socket.on('removed', () => {
      const { hostToken } = loadTokens(pin)
      saveTokens(pin, { hostToken })
      this.setState({ removed: true })
    })

    this.socket.on('connect_error', (error) => {
      if (FINAL_REFUSALS.includes(error.message)) {
        this.close(error.message)
      } else if (this.state.connection !== 'closed') {
        // The server cannot be reached right now; Socket.IO keeps trying.
        this.setState({
          connection: this.state.snapshot ? 'reconnecting' : 'connecting',
        })
      }
    })

    this.socket.on('disconnect', (reason) => {
      if (this.state.connection === 'closed') return

      if (reason === 'io server disconnect') {
        // The server closed the connection without saying why.
        this.close('disconnected')
      } else {
        this.setState({ connection: 'reconnecting' })
      }
    })
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState = () => this.state

  send = async (message: ClientMessage): Promise<Reply> => {
    let reply: Reply & { playerToken?: string }

    try {
      reply = await this.socket
        .timeout(REPLY_TIMEOUT_MS)
        .emitWithAck('message', message)
    } catch {
      return { ok: false, error: 'timeout' }
    }

    if (reply.ok && reply.playerToken) {
      saveTokens(this.pin, {
        ...loadTokens(this.pin),
        playerToken: reply.playerToken,
      })
    }
    if (reply.ok && message.type === 'leave') {
      const { hostToken } = loadTokens(this.pin)
      saveTokens(this.pin, { hostToken })
    }

    return reply.ok ? { ok: true } : { ok: false, error: reply.error }
  }

  dispose = () => {
    this.listeners.clear()
    this.socket.disconnect()
  }

  private close(reason: string) {
    // Nothing to come back to, so the tokens would only be clutter.
    clearTokens(this.pin)
    this.socket.disconnect()
    this.setState({ connection: 'closed', closedReason: reason })
  }

  private setState(change: Partial<LiveGameState>) {
    this.state = { ...this.state, ...change }
    this.listeners.forEach((listener) => listener())
  }

  /**
   * Moves the phase deadline from the server's clock to this device's, so
   * the screens can compare it with Date.now() even when the device's clock
   * is off. The snapshot that arrived with the least delay gives the best
   * estimate of the difference, and that is the largest one seen.
   */
  private toLocalClock(snapshot: GameSnapshot): GameSnapshot {
    const offset = snapshot.serverNow - Date.now()
    this.clockOffsetMs = Math.max(this.clockOffsetMs ?? offset, offset)

    return snapshot.phaseEndsAt === null
      ? snapshot
      : { ...snapshot, phaseEndsAt: snapshot.phaseEndsAt - this.clockOffsetMs }
  }
}
