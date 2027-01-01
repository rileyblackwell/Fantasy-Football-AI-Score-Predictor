import clsx from 'clsx'
import { Link, useLocation } from 'react-router'
import { setTheme, type Theme, useCompareList, useTheme } from '../lib/store'
import Football from './Football'
import Segmented from './Segmented'

const THEMES: [Theme, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'Auto'],
]

/** The end of every page: a yard line with the ball on it, then the site's name, background reading and the theme. */
export default function SiteFooter() {
  const comparing = useCompareList().length > 0
  const { pathname } = useLocation()
  const theme = useTheme()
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
      <Segmented
        className="my-2 w-[264px]"
        id="footer-theme-switch"
        label="Theme"
        options={THEMES}
        value={theme}
        onChange={setTheme}
      />
      <p className="text-[13.5px] text-balance">
        ML projections trained on NFL data since 2016. For entertainment, not betting advice.
      </p>
    </footer>
  )
}
