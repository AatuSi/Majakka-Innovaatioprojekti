// What this browser tab is in a game: its host, one of its players, or both.
//
// Kept in sessionStorage so that reloading the page, or a dropped connection,
// brings the tab back to the same place. sessionStorage is per tab on
// purpose: a second tab is a second player, which is also how the game is
// tried out on one computer.

export interface GameTokens {
  hostToken?: string
  playerToken?: string
}

const key = (pin: string) => `majakka.live-quiz.${pin}`

export function loadTokens(pin: string): GameTokens {
  try {
    const stored = window.sessionStorage.getItem(key(pin))
    return stored ? (JSON.parse(stored) as GameTokens) : {}
  } catch {
    // Storage can be blocked or hold junk; the tab is then a new player.
    return {}
  }
}

export function saveTokens(pin: string, tokens: GameTokens): void {
  try {
    window.sessionStorage.setItem(key(pin), JSON.stringify(tokens))
  } catch {
    // Without storage the game still works, only a reload loses the place.
  }
}

export function clearTokens(pin: string): void {
  try {
    window.sessionStorage.removeItem(key(pin))
  } catch {
    // Nothing to clear.
  }
}

/** PINs are six digits; people type them with spaces or paste them padded. */
export const PIN_LENGTH = 6

export function normalizePin(input: string): string {
  return input.replace(/\D/g, '').slice(0, PIN_LENGTH)
}

/** "123456" as "123 456", which is easier to read out and type. */
export function formatPin(pin: string): string {
  return pin.length > 3 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin
}
