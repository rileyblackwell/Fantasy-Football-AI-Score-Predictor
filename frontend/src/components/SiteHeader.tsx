import { type ReactNode, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link, NavLink } from 'react-router'
import type { Scoring } from '../lib/api'
import { SCORING_LABELS } from '../lib/format'
import { useMarker } from '../lib/marker'
import { cycleTheme, setScoring, type Theme, useScoring, useTheme } from '../lib/store'
import GlassIsland from './GlassIsland'

const formats = Object.entries(SCORING_LABELS) as [Scoring, string][]
const THEME_LABELS: Record<Theme, string> = {
  system: 'System theme',
  light: 'Light theme',
  dark: 'Dark theme',
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="glass-icon" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  )
}

const THEME_ICONS: Record<Theme, ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  ),
  dark: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  system: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
}

const LINKS = [
  { to: '/', label: 'Projections' },
  { to: '/start-sit', label: 'Start/Sit' },
  { to: '/trade', label: 'Trade' },
  { to: '/waivers', label: 'Waivers' },
  { to: '/accuracy', label: 'Scorecard' },
  { to: '/about', label: 'How it works' },
]

interface Props {
  pathname: string
  /** Off on pages that only have PPR numbers. */
  showScoring: boolean
  onSearch: () => void
}

/** Three pieces of glass over the page: the logo, the pages and the tools. On phones the pages get a row of their own. */
export default function SiteHeader({ pathname, showScoring, onSearch }: Props) {
  const scoring = useScoring()
  const theme = useTheme()
  const nav = useRef<HTMLElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  useMarker(nav, marker, pathname)

  // On phones the logo and tools step aside while you scroll down, and come back when you scroll up.
  const [scrolled, setScrolled] = useState(false)
  const [reading, setReading] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const update = () => {
      const y = window.scrollY
      setScrolled(y > 60)
      if (y <= 60) setReading(false)
      else if (Math.abs(y - last) < 8) return
      else setReading(y > last)
      last = y
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  const themeLabel = `${THEME_LABELS[theme]} (click to switch)`
  const nextFormat = formats[(formats.findIndex(([value]) => value === scoring) + 1) % formats.length]

  return (
    <header className={clsx('site-header', scrolled && 'scrolled', reading && 'reading')}>
      <GlassIsland className="island-logo">
        <Link className="logo-link" to="/" aria-label="Fantasy Football Score Predictor home">
          <svg className="size-8 shrink-0" viewBox="0 0 40 40" aria-hidden="true">
            <path fill="#ffd21f" d="M5 35C2 18 18 2 35 5C38 22 22 38 5 35Z" />
            <path
              fill="none"
              stroke="#06182a"
              strokeWidth="2.6"
              strokeLinecap="round"
              d="M13 27 27 13M15 20l5 5M20 15l5 5"
            />
          </svg>
          <span className="logo-name">
            Fantasy Football
            <br />
            Score Predictor
          </span>
        </Link>
      </GlassIsland>
      <GlassIsland className="island-nav">
        <nav className="glass-links" aria-label="Main" ref={nav}>
          <span className="glass-marker" ref={marker} aria-hidden="true" />
          {LINKS.map(({ to, label }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              {label}
            </NavLink>
          ))}
        </nav>
      </GlassIsland>
      <GlassIsland className="island-tools">
        {showScoring ? (
          <>
            <div className="glass-switch max-wide:hidden" id="header-scoring-switch" role="radiogroup" aria-label="Scoring format">
              {formats.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={scoring === value} onClick={() => setScoring(value)}>
                  {label}
                </button>
              ))}
            </div>
            {/* In narrow windows one button steps through the formats. */}
            <button
              className="glass-btn px-2 text-[15px] font-bold wide:hidden"
              id="header-scoring-step"
              type="button"
              aria-label={`Scoring: ${SCORING_LABELS[scoring]}. Switch to ${nextFormat[1]}`}
              onClick={() => setScoring(nextFormat[0])}
            >
              {SCORING_LABELS[scoring]}
            </button>
          </>
        ) : null}
        <button
          className="glass-btn"
          id="header-quick-jump"
          type="button"
          aria-label="Quick jump to a player or page"
          title="Quick jump (⌘K or /)"
          onClick={onSearch}
        >
          <Icon>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </Icon>
        </button>
        <button
          className="glass-btn"
          id="header-theme-toggle"
          type="button"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={cycleTheme}
        >
          <Icon>{THEME_ICONS[theme]}</Icon>
        </button>
      </GlassIsland>
    </header>
  )
}
