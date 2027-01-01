import { useState } from 'react'
import { team, useSummary } from '../lib/summary'

/** A player's headshot, usually in a ring of their team color, or their initials when there is no photo. */
export default function PlayerAvatar({
  src,
  name,
  teamAbbr,
  size = 40,
  ring = true,
}: {
  src: string
  name: string
  teamAbbr: string
  size?: number
  /** Draw the ring in the team's color. */
  ring?: boolean
}) {
  useSummary()
  const [failedSrc, setFailedSrc] = useState('')
  const failed = failedSrc === src
  const color = team(teamAbbr)?.color || 'var(--border)'
  const initials = name
    .replace(' D/ST', '')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')

  return (
    <span
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface-3"
      style={{ width: `${size}px`, height: `${size}px`, boxShadow: ring ? `0 0 0 2px ${color}` : undefined }}
    >
      {src && !failed ? (
        <img className="size-full object-cover" src={src} alt="" loading="lazy" onError={() => setFailedSrc(src)} />
      ) : (
        <span className="font-display text-[0.85em] font-bold text-muted">{initials}</span>
      )}
    </span>
  )
}
