import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUsers, faXmark } from '@fortawesome/free-solid-svg-icons'
import { eyebrow, insetPanel } from '../../profile/profileStyles'
import type { GameSnapshot, Send } from '../types'

/** Everyone in the lobby. The host can remove a player, e.g. for a rude name. */
export default function PlayerList({
  snapshot,
  send,
}: {
  snapshot: GameSnapshot
  send: Send
}) {
  const { players, you } = snapshot

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className={eyebrow}>Pelaajat</span>
        <span className="flex items-center gap-2 text-sm text-[#9fb0c7]">
          <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
          <span className="sr-only">Pelaajia</span>
          {players.length}
        </span>
      </div>

      {players.length === 0 ? (
        <p className="mt-6 text-sm font-light text-[#9fb0c7]">
          Odotetaan pelaajia…
        </p>
      ) : (
        <ul className="mt-6 flex flex-wrap gap-2" aria-live="polite">
          {players.map((player) => {
            const isYou = player.id === you.playerId
            return (
              <li
                key={player.id}
                className={`${insetPanel} live-pop-in flex items-center gap-2 py-2 pl-3 text-sm ${
                  isYou ? 'border-[#1D90F4]/70 text-white' : 'text-[#c3cddb]'
                } ${player.connected ? '' : 'opacity-50'} ${
                  you.isHost && !isYou ? 'pr-1.5' : 'pr-3'
                }`}
              >
                <span className="max-w-40 truncate">{player.nickname}</span>
                {isYou && <span className="text-[#1D90F4]">(sinä)</span>}
                {!player.connected && (
                  <span className="text-xs text-[#9fb0c7]">ei yhteyttä</span>
                )}
                {you.isHost && !isYou && (
                  <button
                    type="button"
                    onClick={() =>
                      void send({ type: 'kick', playerId: player.id })
                    }
                    aria-label={`Poista ${player.nickname} pelistä`}
                    title="Poista pelistä"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9fb0c7] transition hover:bg-[#ef4444]/15 hover:text-[#fca5a5]"
                  >
                    <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
