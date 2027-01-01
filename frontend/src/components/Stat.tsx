import type { ReactNode } from 'react'
import clsx from 'clsx'

interface Props {
  label: string
  /** Explains the number, on hover. */
  title?: string
  accent?: boolean
  children: ReactNode
}

/** One number in the strip under a page's stadium. */
export default function Stat({ label, title, accent = false, children }: Props) {
  return (
    <div className="min-w-0" title={title}>
      <div className="text-[13px] font-medium whitespace-nowrap text-muted max-tab:text-[12.5px] max-[22rem]:text-[11px]">
        {label}
      </div>
      <div
        className={clsx(
          'font-display text-[32px] leading-[1.1] font-bold max-tab:text-[25px] max-[22rem]:text-[21px]',
          accent ? 'text-accent' : 'text-fg',
        )}
      >
        {children}
      </div>
    </div>
  )
}

/** Stands in for the numbers while they load. */
export function StatsLoading({ labels }: { labels: string[] }) {
  return labels.map((label) => (
    <Stat label={label} key={label}>
      <span className="skeleton inline-block! h-[26px] w-14" />
    </Stat>
  ))
}
