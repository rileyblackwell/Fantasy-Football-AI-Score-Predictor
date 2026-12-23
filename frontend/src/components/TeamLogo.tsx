import { useState } from 'react'
import { team, useSummary } from '../lib/summary'

/** A team's logo, or its abbreviation on the team color when the image doesn't load. */
export default function TeamLogo({ abbr, size = 22 }: { abbr: string; size?: number }) {
  useSummary()
  const [failed, setFailed] = useState('')
  const info = team(abbr)

  return (
    <>
      {info?.logo_url && failed !== abbr ? (
        <img
          className="inline-block shrink-0 object-contain align-middle"
          src={info.logo_url}
          alt={info.name}
          title={info.name}
          width={size}
          height={size}
          style={{ width: `${size}px`, height: `${size}px` }}
          loading="lazy"
          onError={() => setFailed(abbr)}
        />
      ) : (
        <span
          className="inline-grid shrink-0 place-items-center rounded-full align-middle text-[8px] font-extrabold tracking-[-0.02em] text-white"
          style={{ width: `${size}px`, height: `${size}px`, background: info?.color || 'var(--surface-3)' }}
          title={info?.name ?? abbr}
        >
          {abbr}
        </span>
      )}
    </>
  )
}
