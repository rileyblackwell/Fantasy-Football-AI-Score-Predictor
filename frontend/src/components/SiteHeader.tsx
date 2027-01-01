import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router'
import type { Scoring } from '../lib/api'
import { SCORING_LABELS } from '../lib/format'
import { useMarker } from '../lib/marker'
import { setScoring, useScoring } from '../lib/store'
import Football from './Football'
import GlassIsland from './GlassIsland'
import Segmented from './Segmented'

const SITE_NAME = 'Fantasy Football Score Predictor'
const FORMATS = Object.entries(SCORING_LABELS) as [Scoring, string][]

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
          aria-label="More pages"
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
          {showScoring ? (
            <div className="mr-1 max-wide:hidden">
              <Segmented
                id="header-scoring-switch"
                label="Scoring format"
                options={FORMATS}
                value={scoring}
                onChange={setScoring}
              />
            </div>
          ) : null}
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
        </div>
      ) : null}
    </header>
  )
}
