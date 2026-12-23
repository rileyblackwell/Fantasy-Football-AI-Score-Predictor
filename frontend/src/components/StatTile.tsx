import type { ReactNode } from 'react'
import clsx from 'clsx'

interface Props {
  label: string
  value: string
  accent?: boolean
  valueClass?: string
  children?: ReactNode
}

/** A labeled number card, used in rows of stats on the player, scorecard and about pages. */
export default function StatTile({ label, value, accent = false, valueClass = '', children }: Props) {
  return (
    <div
      className={clsx(
        'card card-interactive flex flex-col px-5 py-[18px]',
        accent
          ? 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent-soft)_55%,var(--surface)),var(--surface)_72%)]! shadow-[inset_0_3px_0_var(--accent),var(--shadow)]!'
          : '',
      )}
    >
      <div className="text-[12px] font-bold tracking-[0.08em] text-muted uppercase">{label}</div>
      <div
        className={clsx(
          'mt-1.5 mb-1 font-display text-[38px] leading-[1.02] font-extrabold tracking-[-0.02em] tabular-nums',
          [accent ? 'text-accent' : '', valueClass],
        )}
      >
        {value}
      </div>
      <div className="mt-auto text-[13px] leading-[1.45] text-muted">{children}</div>
    </div>
  )
}
