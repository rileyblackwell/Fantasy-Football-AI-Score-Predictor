import type { ReactNode } from 'react'

interface Props {
  /** One short line under the title, such as the week and scoring format. */
  eyebrow: string
  title: ReactNode
  /** Sits to the right on desktop (stat tiles). */
  aside?: ReactNode
  children?: ReactNode
}

/** The banner at the top of most pages: a night sky under floodlights, over a strip of turf. */
export default function PageHero({ eyebrow, title, aside, children }: Props) {
  return (
    <div className="hero-surface full-bleed px-5 pt-[calc(var(--header-h)+2.5rem)] pb-24 max-tab:px-3.5 max-tab:pt-[calc(var(--header-h)+1.5rem)] max-tab:pb-20">
      <div className="relative z-1 mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-x-10 gap-y-6">
        <div className="max-w-[620px] min-w-0 flex-[1_1_440px]">
          <h1 className="hero-title">{title}</h1>
          <div className="mt-1.5 text-[15px] font-semibold text-highlight">{eyebrow}</div>
          <div className="mt-3 text-[17px] leading-[1.55] text-pretty text-hero-muted [&_strong]:font-semibold [&_strong]:text-white">
            {children}
          </div>
        </div>
        {aside}
      </div>
    </div>
  )
}
