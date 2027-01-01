import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useMarker } from '../lib/marker'
import Football from './Football'

const SITE_NAME = 'Fantasy Football Score Predictor'

/** The pages that help run a team. They share one dropdown, so every page fits in the bar on a phone. */
const TOOLS = [
  { to: '/start-sit', label: 'Start/Sit', about: 'Choose between your players' },
  { to: '/trade', label: 'Trade', about: 'Weigh both sides of a deal' },
  { to: '/waivers', label: 'Waivers', about: 'Find players on the rise' },
]

/** Tapping the page you are on goes back to its top. */
function backToTop(e: MouseEvent<HTMLAnchorElement>) {
  if (e.currentTarget.getAttribute('aria-current') !== 'page') return
  e.preventDefault()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

/**
 * The bar across the top of every page: the football, then the pages, with a gold line under the current one.
 * It scrolls away with the page and does not follow the reader down.
 */
export default function SiteHeader({ pathname }: { pathname: string }) {
  const nav = useRef<HTMLElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const toolsButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useMarker(nav, marker, pathname)

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!tools.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      toolsButton.current?.focus()
    }
    function onFocusIn(e: FocusEvent) {
      if (!tools.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [open])

  const link = (to: string, label: string) => (
    <NavLink className="nav-item" to={to} end={to === '/'} onClick={backToTop}>
      {label}
    </NavLink>
  )

  return (
    <header className="site-nav">
      <div className="site-nav-row">
        <Link className="nav-brand" to="/" aria-label={`${SITE_NAME} home`}>
          <Football />
          <span className="max-nav:hidden">{SITE_NAME}</span>
        </Link>
        <nav className="nav-links" aria-label="Main" ref={nav}>
          {link('/', 'Projections')}
          <div className="flex max-nav:grow" ref={tools}>
            <button
              className="nav-item"
              id="header-tools"
              type="button"
              aria-expanded={open}
              aria-controls="header-tools-menu"
              data-on={TOOLS.some((t) => t.to === pathname) || undefined}
              ref={toolsButton}
              onClick={() => setOpen(!open)}
            >
              Tools
              <svg className="nav-chevron" viewBox="0 0 12 12" aria-hidden="true">
                <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
              </svg>
            </button>
            {open ? (
              <div className="nav-menu" id="header-tools-menu">
                {TOOLS.map(({ to, label, about }) => (
                  <NavLink key={to} to={to} onClick={() => setOpen(false)}>
                    <b>{label}</b>
                    <span>{about}</span>
                  </NavLink>
                ))}
              </div>
            ) : null}
          </div>
          {link('/accuracy', 'Scorecard')}
          {link('/about', 'How it works')}
          <span className="nav-marker" ref={marker} aria-hidden="true" />
        </nav>
      </div>
    </header>
  )
}
