import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getDisplayName, useAuthUser } from '../../../components/authUserStore'
import {
  input,
  label,
  primaryButton,
  secondaryButton,
} from '../../profile/profileStyles'
import { errorMessage } from '../errorMessages'
import type { GameSnapshot, Send } from '../types'

export const MAX_NICKNAME_LENGTH = 20

/**
 * Nickname field for joining the game, or for changing the name once in.
 * A logged-in user's name is offered as the nickname, but anything goes.
 */
export default function JoinForm({
  snapshot,
  send,
  joinLabel = 'Liity peliin',
  autoFocus = false,
}: {
  snapshot: GameSnapshot
  send: Send
  joinLabel?: string
  autoFocus?: boolean
}) {
  const authUser = useAuthUser()
  const you = snapshot.players.find((p) => p.id === snapshot.you.playerId)
  const [nickname, setNickname] = useState(
    () => you?.nickname ?? suggestedNickname(getDisplayName(authUser)),
  )
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  // The logged-in user is only known after hydration, so fill the name in
  // then, unless the player has already typed one.
  const suggestion = suggestedNickname(getDisplayName(authUser))
  useEffect(() => {
    if (suggestion) setNickname((current) => current || suggestion)
  }, [suggestion])

  const trimmed = nickname.trim()
  const unchanged = trimmed === you?.nickname

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!trimmed || unchanged || sending) return

    setSending(true)
    const reply = await send({ type: 'join', nickname: trimmed })
    setSending(false)
    setError(reply.ok ? null : errorMessage(reply.error))
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1">
          <span className={label}>Nimimerkki</span>
          <input
            className={`${input} mt-2`}
            value={nickname}
            maxLength={MAX_NICKNAME_LENGTH}
            onChange={(event) => {
              setNickname(event.target.value)
              setError(null)
            }}
            placeholder="Esim. Kapteeni"
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="go"
            autoFocus={autoFocus}
            aria-invalid={error !== null}
            aria-describedby={error ? 'live-nickname-error' : undefined}
          />
        </label>
        <button
          type="submit"
          className={you ? secondaryButton : primaryButton}
          disabled={!trimmed || unchanged || sending}
        >
          {you ? 'Vaihda nimi' : joinLabel}
        </button>
      </div>
      <p
        id="live-nickname-error"
        role="alert"
        className="mt-2 min-h-5 text-sm text-[#fca5a5]"
      >
        {error}
      </p>
    </form>
  )
}

function suggestedNickname(displayName: string): string {
  return displayName.slice(0, MAX_NICKNAME_LENGTH)
}
