import clsx from 'clsx'
import { Link, useLocation } from 'react-router'
import { useCompareList } from '../lib/store'
import Football from './Football'

/** The end of every page: a yard line with the ball on it, then the site's name and background reading. */
export default function SiteFooter() {
  const comparing = useCompareList().length > 0
  const { pathname } = useLocation()
  // The compare tray floats at the bottom of the screen, so leave room for it.
  const trayOpen = comparing && pathname !== '/start-sit'

  return (
    <footer className={clsx('site-footer', trayOpen && 'pb-28')}>
      <div className="footer-line">
        <Football className="relative size-[26px] rotate-45" />
      </div>
      <p className="text-[18px] font-bold text-fg">Fantasy Football Score Predictor</p>
      <nav className="footer-links" aria-label="Footer">
        <Link to="/accuracy">Scorecard</Link>
        <Link to="/about">How it works</Link>
        <a href="https://github.com/nflverse" target="_blank" rel="noopener">
          Data by nflverse
        </a>
      </nav>
      <p className="text-[13.5px] text-balance">
        ML projections trained on NFL data since 2016. For entertainment, not betting advice.
      </p>
    </footer>
  )
}
