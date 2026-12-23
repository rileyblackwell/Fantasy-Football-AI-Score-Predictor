import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link, matchPath, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import type { Scoring } from './lib/api'
import { SCORING_LABELS } from './lib/format'
import { setPageMeta } from './lib/meta'
import { cycleTheme, setScoring, type Theme, useCompareList, useScoring, useTheme } from './lib/store'
import CompareTray from './components/CompareTray'
import QuickJump from './components/QuickJump'
import RankingsView from './views/RankingsView'

const PlayerView = lazy(() => import('./views/PlayerView'))
const StartSitView = lazy(() => import('./views/StartSitView'))
const TradeView = lazy(() => import('./views/TradeView'))
const WaiverWireView = lazy(() => import('./views/WaiverWireView'))
const AccuracyView = lazy(() => import('./views/AccuracyView'))
const AboutView = lazy(() => import('./views/AboutView'))

interface Page {
  path: string
  title: string
  description: string
  /** The page's name in the top bar, for the pages listed there. */
  nav?: string
  /** The page only has PPR numbers, so the scoring switch is hidden. */
  pprOnly?: boolean
}

const PAGES: Page[] = [
  {
    path: '/',
    nav: 'Projections',
    title: 'Weekly Projections',
    description:
      'Weekly AI fantasy football projections, floor-ceiling ranges, and rankings for every NFL QB, RB, WR, TE, and D/ST.',
  },
  {
    path: '/start-sit',
    nav: 'Start/Sit',
    title: 'Start/Sit',
    description:
      'Compare up to four NFL players side by side with weekly AI projections, floor-ceiling spreads, and recent form.',
  },
  {
    path: '/trade',
    nav: 'Trade',
    title: 'Trade Analyzer',
    description:
      'Evaluate fantasy football trades with rest-of-season projections, week-by-week balance charts, and playoff schedules.',
  },
  {
    path: '/waivers',
    nav: 'Waivers',
    title: 'Waiver Wire',
    description:
      'Spot fantasy football waiver wire targets with rising snap share and target usage before box scores catch up.',
  },
  {
    path: '/accuracy',
    nav: 'Scorecard',
    title: 'Scorecard',
    pprOnly: true,
    description:
      'Transparent week-by-week accuracy scorecard grading every fantasy football projection against real box scores.',
  },
  {
    path: '/about',
    nav: 'How it works',
    title: 'How It Works',
    pprOnly: true,
    description:
      'Learn how our LightGBM fantasy football model uses box scores, usage trends, Vegas lines, and matchups.',
  },
  {
    path: '/players/:id',
    title: 'Player',
    description: 'Weekly fantasy football projection, 80% floor-ceiling range, interactive score chart, and game log.',
  },
]

const formats = Object.entries(SCORING_LABELS) as [Scoring, string][]
const navLink =
  'whitespace-nowrap px-2.5 max-tab:px-2 max-tab:text-[14px] py-[7px] text-[15px] font-medium text-muted no-underline transition-colors duration-150 hover:text-fg'
const navActive = 'font-bold! text-fg! shadow-[inset_0_-3px_0_var(--accent)]'
const THEME_LABELS: Record<Theme, string> = {
  system: 'System theme',
  light: 'Light theme',
  dark: 'Dark theme',
}

export default function App() {
  const scoring = useScoring()
  const theme = useTheme()
  const compareList = useCompareList()
  const { pathname } = useLocation()
  const [quickJumpOpen, setQuickJumpOpen] = useState(false)
  const themeLabel = `${THEME_LABELS[theme]} (click to switch)`
  const page = PAGES.find((p) => matchPath(p.path, pathname))

  // Each page opens at the top with its own title. The player page then adds the player's name.
  useEffect(() => {
    window.scrollTo(0, 0)
    const next = PAGES.find((p) => matchPath(p.path, pathname))
    if (next) setPageMeta(next.title, next.description)
  }, [pathname])

  // Publish the top bar's height so sticky toolbars can sit right under it, even when it wraps on phones.
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!header.current) return
    const observer = new ResizeObserver(([entry]) => {
      const height = Math.round(entry.target.getBoundingClientRect().height)
      document.documentElement.style.setProperty('--header-h', `${height}px`)
    })
    observer.observe(header.current)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-accent focus:px-3.5 focus:py-2 focus:text-[13px] focus:font-bold focus:text-on-accent focus:shadow-card-hover"
        href="#main-content"
      >
        Skip to main content
      </a>
      <header
        className="sticky top-0 z-20 border-b border-line bg-surface/82 backdrop-blur-md backdrop-saturate-[160%]"
        ref={header}
      >
        <div className="mx-auto flex min-h-[60px] max-w-[1160px] flex-wrap items-center gap-3 px-5 py-2.5 max-tab:justify-between max-tab:gap-x-3 max-tab:gap-y-2 max-tab:px-4 max-tab:pt-2.5 max-tab:pb-2">
          <Link
            className="flex items-center gap-2.5 text-fg no-underline"
            to="/"
            aria-label="Fantasy Football Score Predictor home"
          >
            <img className="size-[34px] shrink-0" src="/favicon.svg" alt="" />
            <span className="text-[17px] leading-none font-bold tracking-[-0.01em] max-tab:text-[16px]">
              Fantasy Football Score Predictor
            </span>
          </Link>
          <nav
            className="flex flex-1 gap-0.5 max-tab:order-3 max-tab:-mx-1.5 max-tab:basis-full max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
            aria-label="Main"
          >
            {PAGES.map((p) =>
              p.nav ? (
                <NavLink
                  className={({ isActive }) => clsx(navLink, isActive && navActive)}
                  key={p.path}
                  to={p.path}
                  end={p.path === '/'}
                >
                  {p.nav}
                </NavLink>
              ) : null,
            )}
          </nav>
          <div className="flex items-center gap-1.5">
            <button
              className="grid size-9 place-items-center rounded-control border border-line bg-surface-2 text-muted transition-[color,border-color,transform] duration-150 hover:border-fg/25 hover:text-fg active:scale-95"
              id="header-quick-jump"
              type="button"
              aria-label="Quick jump to a player or page"
              title="Quick jump (⌘K or /)"
              onClick={() => setQuickJumpOpen(true)}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
            <button
              className="grid size-9 place-items-center rounded-control border border-line bg-surface-2 text-muted transition-[color,border-color,transform] duration-150 hover:border-fg/25 hover:text-fg active:scale-95"
              id="header-theme-toggle"
              type="button"
              aria-label={themeLabel}
              title={themeLabel}
              onClick={cycleTheme}
            >
              {/* Sun icon for light */}
              {theme === 'light' ? (
                <svg
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : theme === 'dark' ? (
                <svg
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
                <svg
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <path d="M8 21h8M12 17v4" />
                </svg>
              )}
            </button>
            {/* The scorecard and model pages only use PPR, so the scoring switch is hidden there. */}
            {!page?.pprOnly ? (
              <div
                className="inline-flex rounded-control border border-line bg-surface-2 p-[3px]"
                id="header-scoring-switch"
                role="radiogroup"
                aria-label="Scoring format"
              >
                {formats.map(([value, label]) => (
                  <button
                    className={clsx(
                      'rounded-[7px] px-3 py-[5px] text-[13px] font-bold transition-[color,background-color,box-shadow] duration-150 max-tab:px-2',
                      scoring === value
                        ? 'bg-accent text-on-accent shadow-[0_1px_3px_color-mix(in_srgb,var(--accent)_40%,transparent)]'
                        : 'text-muted hover:text-fg',
                    )}
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={scoring === value}
                    onClick={() => setScoring(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <main
        className={clsx(
          'mx-auto w-full max-w-[1160px] flex-1 px-5 pt-7 pb-14 outline-none max-tab:px-3.5 max-tab:pt-5 max-tab:pb-11',
          compareList.length && pathname !== '/start-sit' ? 'pb-24 max-tab:pb-24' : '',
        )}
        id="main-content"
        tabIndex={-1}
      >
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<RankingsView />} />
            <Route path="/players/:id" element={<PlayerView />} />
            <Route path="/start-sit" element={<StartSitView />} />
            <Route path="/trade" element={<TradeView />} />
            <Route path="/waivers" element={<WaiverWireView />} />
            <Route path="/accuracy" element={<AccuracyView />} />
            <Route path="/about" element={<AboutView />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="border-t border-line bg-surface/50 px-5 py-6 text-[13px] leading-[1.6] text-muted">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-x-6 gap-y-2 max-tab:justify-center max-tab:text-center">
          <span className="text-balance">
            ML projections trained on NFL data since 2016. For entertainment, not betting advice.
          </span>
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
            <Link className="text-muted no-underline transition-colors hover:text-accent" to="/accuracy">
              Scorecard
            </Link>
            <Link className="text-muted no-underline transition-colors hover:text-accent" to="/about">
              How it works
            </Link>
            <a
              className="text-muted no-underline transition-colors hover:text-accent"
              href="https://github.com/nflverse"
              target="_blank"
              rel="noopener"
            >
              Data by nflverse ↗
            </a>
          </span>
        </div>
      </footer>
      <CompareTray />
      <QuickJump open={quickJumpOpen} onOpenChange={setQuickJumpOpen} />
    </>
  )
}
