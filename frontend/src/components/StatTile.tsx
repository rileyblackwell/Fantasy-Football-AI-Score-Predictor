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
    <div className="card flex flex-col px-5 py-[18px] max-tab:px-4 max-tab:py-3.5">
      <div className="text-[14px] font-medium text-muted">{label}</div>
      <div
        className={clsx(
          'mt-1.5 mb-1 font-display text-[40px] leading-[1.02] font-bold max-tab:text-[34px] tabular-nums',
          [accent ? 'text-accent' : '', valueClass],
        )}
      >
        {value}
      </div>
      <div className="mt-auto text-[13px] leading-[1.45] text-muted">{children}</div>
    </div>
  )
}
