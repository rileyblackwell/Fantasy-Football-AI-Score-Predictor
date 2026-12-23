import type { ReactNode } from 'react'

interface Props {
  /** One short line under the title, such as the week and scoring format. */
  eyebrow: string
  title: ReactNode
  children?: ReactNode
}

/** The banner at the top of most pages: a night sky under floodlights that settles into turf. */
export default function PageHero({ eyebrow, title, children }: Props) {
  return (
    <div className="hero-surface full-bleed px-5 pt-[calc(var(--header-h)+2rem)] pb-28 max-tab:px-4 max-tab:pt-[calc(var(--header-h)+1.25rem)] max-tab:pb-24">
      <div className="relative z-1 mx-auto max-w-[1120px]">
        <h1 className="hero-title">{title}</h1>
        <div className="mt-2 text-[15px] font-medium text-white/70">{eyebrow}</div>
        <div className="mt-3 max-w-[64ch] text-[17px] leading-[1.5] text-pretty text-hero-muted max-tab:text-[15.5px] [&_strong]:font-semibold [&_strong]:text-white">
          {children}
        </div>
      </div>
    </div>
  )
}
