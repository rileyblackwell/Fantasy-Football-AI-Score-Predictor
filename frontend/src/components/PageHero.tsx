import type { CSSProperties, ReactNode } from 'react'

interface Props {
  title: ReactNode
  /** One short line under the title, such as the week and scoring format. */
  eyebrow?: ReactNode
  /** Sits above the title, such as a player's photo. */
  top?: ReactNode
  /** A team color that washes over the stands. */
  tint?: string
  children?: ReactNode
}

/** The banner at the top of most pages: a still of the homepage's stadium, with the title over the stands. */
export default function PageHero({ title, eyebrow, top, tint, children }: Props) {
  return (
    <div className="page-hero full-bleed" style={tint ? ({ '--tint': tint } as CSSProperties) : undefined}>
      <div className="stadium-heading px-5 pt-[calc(var(--header-h)+1.25rem)] pb-10 text-center max-tab:px-3.5">
        {top}
        <h1 className="hero-title">{title}</h1>
        <div className="mx-auto mt-2 max-w-[64ch] text-[17px] leading-[1.45] text-pretty text-white/85 [text-shadow:0_1px_14px_rgb(3_16_28/0.9)] max-tab:text-[15px] [&_strong]:font-bold [&_strong]:text-white">
          {eyebrow ? <div className="mb-2 text-[15px] font-medium text-white/75">{eyebrow}</div> : null}
          {children}
        </div>
      </div>
    </div>
  )
}
