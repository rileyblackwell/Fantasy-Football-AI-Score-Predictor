import { lazy, Suspense, useEffect, useState } from 'react'
import clsx from 'clsx'
import { Link, matchPath, Navigate, Route, Routes, useLocation } from 'react-router'
import { setPageMeta } from './lib/meta'
import { useCompareList } from './lib/store'
import CompareTray from './components/CompareTray'
import QuickJump from './components/QuickJump'
import SiteHeader from './components/SiteHeader'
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
  /** The page only has PPR numbers, so the scoring switch is hidden. */
  pprOnly?: boolean
}

const PAGES: Page[] = [
  {
    path: '/',
    title: 'Weekly Projections',
    description:
      'Weekly AI fantasy football projections, floor-ceiling ranges, and rankings for every NFL QB, RB, WR, TE, and D/ST.',
  },
  {
    path: '/start-sit',
    title: 'Start/Sit',
    description:
      'Compare up to four NFL players side by side with weekly AI projections, floor-ceiling spreads, and recent form.',
  },
  {
    path: '/trade',
    title: 'Trade Analyzer',
    description:
      'Evaluate fantasy football trades with rest-of-season projections, week-by-week balance charts, and playoff schedules.',
  },
  {
    path: '/waivers',
    title: 'Waiver Wire',
    description:
      'Spot fantasy football waiver wire targets with rising snap share and target usage before box scores catch up.',
  },
  {
    path: '/accuracy',
    title: 'Scorecard',
    pprOnly: true,
    description:
      'Transparent week-by-week accuracy scorecard grading every fantasy football projection against real box scores.',
  },
  {
    path: '/about',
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

export default function App() {
  const compareList = useCompareList()
  const { pathname } = useLocation()
  const [quickJumpOpen, setQuickJumpOpen] = useState(false)
  const page = PAGES.find((p) => matchPath(p.path, pathname))

  // Each page opens at the top with its own title. The player page then adds the player's name.
  useEffect(() => {
    window.scrollTo(0, 0)
    const next = PAGES.find((p) => matchPath(p.path, pathname))
    if (next) setPageMeta(next.title, next.description)
  }, [pathname])

  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-accent focus:px-3.5 focus:py-2 focus:text-[13px] focus:font-bold focus:text-on-accent focus:shadow-card-hover"
        href="#main-content"
      >
        Skip to main content
      </a>
      <SiteHeader pathname={pathname} showScoring={!page?.pprOnly} onSearch={() => setQuickJumpOpen(true)} />
      <main
        className={clsx(
          'mx-auto w-full max-w-[1160px] flex-1 px-5 pt-[calc(var(--header-h)+1.75rem)] pb-14 outline-none max-tab:px-3.5 max-tab:pb-11',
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
      <footer className="border-t border-line bg-surface/50 px-5 py-6 text-[13px] leading-[1.6] text-muted max-nav:pb-[104px]">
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
