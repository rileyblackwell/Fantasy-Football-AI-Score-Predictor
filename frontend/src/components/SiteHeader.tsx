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

/** The pages in the nav. Icons only show in the phone tab bar. */
const LINKS: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/', label: 'Projections', icon: <path d="M4 20v-9M9.3 20V5M14.7 20v-7M20 20V8" /> },
  { to: '/start-sit', label: 'Start/Sit', icon: <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" /> },
  { to: '/trade', label: 'Trade', icon: <path d="M3 8h17M16 4l4 4-4 4M21 16H4M8 12l-4 4 4 4" /> },
  {
    to: '/waivers',
    label: 'Waivers',
    icon: (
      <>
        <circle cx="9" cy="8" r="4" />
        <path d="M2 20c0-4 3-6 7-6s7 2 7 6M19 6v6M16 9h6" />
      </>
    ),
  },
  { to: '/accuracy', label: 'Scorecard', icon: <path d="M4 4h16v16H4zM8 12l3 3 5-6" /> },
  {
    to: '/about',
    label: 'How it works',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.2 1-1.2 1.9M12 16.9v.1" />
      </>
    ),
  },
]

interface Props {
  pathname: string
  /** Off on pages that only have PPR numbers. */
  showScoring: boolean
  onSearch: () => void
}

/** Three pieces of glass over the page: the logo, the pages and the tools. On phones the pages become a bottom tab bar. */
export default function SiteHeader({ pathname, showScoring, onSearch }: Props) {
  const scoring = useScoring()
  const theme = useTheme()
  const nav = useRef<HTMLElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  useMarker(nav, marker, pathname)

  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 60)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  const themeLabel = `${THEME_LABELS[theme]} (click to switch)`
  const nextFormat = formats[(formats.findIndex(([value]) => value === scoring) + 1) % formats.length]

  return (
    <header className={clsx('site-header', scrolled && 'scrolled')}>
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
          {LINKS.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon>{icon}</Icon>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </GlassIsland>
      <GlassIsland className="island-tools">
        {showScoring ? (
          <>
            <div className="glass-switch max-nav:hidden" id="header-scoring-switch" role="radiogroup" aria-label="Scoring format">
              {formats.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={scoring === value} onClick={() => setScoring(value)}>
                  {label}
                </button>
              ))}
            </div>
            {/* On phones one button steps through the formats. */}
            <button
              className="glass-btn px-2 text-[15px] font-bold nav:hidden"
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
