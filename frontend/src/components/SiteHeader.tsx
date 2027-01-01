import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router'
import type { Scoring } from '../lib/api'
import { SCORING_LABELS } from '../lib/format'
import { useMarker } from '../lib/marker'
import { setScoring, setTheme, type Theme, useScoring, useTheme } from '../lib/store'
import GlassIsland from './GlassIsland'
import Segmented from './Segmented'

const lightSystem = window.matchMedia('(prefers-color-scheme: light)')

const SITE_NAME = 'Fantasy Football Score Predictor'
const FORMATS = Object.entries(SCORING_LABELS) as [Scoring, string][]
const THEMES: [Theme, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'Auto'],
]

/** The pages people move between. They always show in the bar. */
const PAGES = [
  { to: '/', label: 'Projections' },
  { to: '/start-sit', label: 'Start/Sit' },
  { to: '/trade', label: 'Trade' },
  { to: '/waivers', label: 'Waivers' },
]
/** Background reading. Without room for them in the bar, these move into the football's menu. */
const MORE_PAGES = [
  { to: '/accuracy', label: 'Scorecard' },
  { to: '/about', label: 'How it works' },
]

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="glass-icon" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  )
}

function Football() {
  return (
    <svg className="football" viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#ffd21f" d="M5 35C2 18 18 2 35 5C38 22 22 38 5 35Z" />
      <path
        fill="none"
        stroke="#06131f"
        strokeWidth="2.6"
        strokeLinecap="round"
        d="M13 27 27 13M15 20l5 5M20 15l5 5"
      />
    </svg>
  )
}

/** Like a phone app's tab bar: tapping the page you are on goes back to its top. */
function backToTop(e: MouseEvent<HTMLAnchorElement>) {
  if (e.currentTarget.getAttribute('aria-current') !== 'page') return
  e.preventDefault()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

interface Props {
  pathname: string
  /** Off on pages that only have PPR numbers. */
  showScoring: boolean
  onSearch: () => void
}

/**
 * One glass bar for everything: the football, the pages and the search. It scrolls away with the page and does
 * not follow the reader down. Without room for every label, the football opens a menu with the rest.
 */
export default function SiteHeader({ pathname, showScoring, onSearch }: Props) {
  const scoring = useScoring()
  const theme = useTheme()
  const isLight = theme === 'light' || (theme === 'system' && lightSystem.matches)
  const nav = useRef<HTMLElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const inMenu = MORE_PAGES.some((p) => p.to === pathname)
  useMarker(nav, marker, pathname)

  useEffect(() => setMenuOpen(false), [pathname])
  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node
      if (!menu.current?.contains(target) && !menuButton.current?.contains(target)) setMenuOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      menuButton.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const link = ({ to, label }: { to: string; label: string }, className?: string) => (
    <NavLink className={className} key={to} to={to} end={to === '/'} onClick={backToTop}>
      {label}
    </NavLink>
  )
  const scoringSwitch = (id: string) => (
    <Segmented id={id} label="Scoring format" options={FORMATS} value={scoring} onChange={setScoring} />
  )

  return (
    <header className="nav-dock">
      <GlassIsland className="nav-bar">
        <Link className="nav-brand max-wide:hidden" to="/" aria-label={`${SITE_NAME} home`}>
          <Football />
          {SITE_NAME}
        </Link>
        <button
          className="nav-brand wide:hidden"
          id="header-menu"
          type="button"
          aria-label="Menu: more pages, scoring and theme"
          aria-expanded={menuOpen}
          aria-controls="header-menu-panel"
          data-current={inMenu || undefined}
          ref={menuButton}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Football />
          <span className="max-nav:hidden">{SITE_NAME}</span>
          <svg className="nav-chevron" viewBox="0 0 12 12" aria-hidden="true">
            <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
          </svg>
        </button>
        <nav className="glass-links" aria-label="Main" ref={nav}>
          <span className="glass-marker" ref={marker} aria-hidden="true" />
          {PAGES.map((p) => link(p))}
          {MORE_PAGES.map((p) => link(p, 'max-wide:hidden'))}
        </nav>
        <div className="flex items-center justify-self-end">
          {showScoring ? <div className="mr-1 max-wide:hidden">{scoringSwitch('header-scoring-switch')}</div> : null}
          <button
            className="glass-btn"
            id="header-quick-jump"
            type="button"
            aria-label="Search players and pages"
            title="Quick jump (⌘K or /)"
            onClick={onSearch}
          >
            <Icon>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </Icon>
          </button>
          <button
            className="glass-btn max-wide:hidden"
            id="header-theme-toggle"
            type="button"
            aria-label={isLight ? 'Switch to the dark theme' : 'Switch to the light theme'}
            onClick={() => setTheme(isLight ? 'dark' : 'light')}
          >
            <Icon>
              {isLight ? (
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </>
              )}
            </Icon>
          </button>
        </div>
      </GlassIsland>
      {menuOpen ? (
        <div className="popover nav-menu wide:hidden" id="header-menu-panel" ref={menu}>
          <p className="px-3.5 pt-2 text-[15px] font-bold nav:hidden">{SITE_NAME}</p>
          {MORE_PAGES.map(({ to, label }) => (
            <NavLink className="menu-link" key={to} to={to} onClick={() => setMenuOpen(false)}>
              {label}
            </NavLink>
          ))}
          {showScoring ? (
            <div className="menu-setting">
              <span>Scoring</span>
              {scoringSwitch('menu-scoring-switch')}
            </div>
          ) : null}
          <div className="menu-setting">
            <span>Theme</span>
            <Segmented id="menu-theme-switch" label="Theme" options={THEMES} value={theme} onChange={setTheme} />
          </div>
        </div>
      ) : null}
    </header>
  )
}
