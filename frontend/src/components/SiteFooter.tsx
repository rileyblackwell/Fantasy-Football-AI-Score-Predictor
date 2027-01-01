import clsx from 'clsx'
import { Link, useLocation } from 'react-router'
import { setTheme, type Theme, useCompareList, useTheme } from '../lib/store'
import Football from './Football'
import Segmented from './Segmented'

const THEMES: [Theme, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'System'],
]

const LINKS = [
  {
    title: 'Projections',
    pages: [
      ['/', 'This week'],
      ['/accuracy', 'Scorecard'],
      ['/about', 'How it works'],
    ],
  },
  {
    title: 'Tools',
    pages: [
      ['/start-sit', 'Start/Sit'],
      ['/trade', 'Trade'],
      ['/waivers', 'Waivers'],
    ],
  },
]

/** The end of every page: the site and its pages, then a slim bar with the fine print and the theme. */
export default function SiteFooter() {
  const comparing = useCompareList().length > 0
  const { pathname } = useLocation()
  const theme = useTheme()
  // The compare tray floats at the bottom of the screen, so leave room for it.
  const trayOpen = comparing && pathname !== '/start-sit'

  return (
    <footer className={clsx('site-footer', trayOpen && 'pb-28')}>
      <div className="footer-top">
        <div className="footer-about">
          <Link className="footer-brand" to="/">
            <Football className="size-[26px] shrink-0" />
            Fantasy Football Score Predictor
          </Link>
          <p>ML projections trained on NFL data since 2016.</p>
        </div>
        {LINKS.map(({ title, pages }) => (
          <nav key={title} aria-label={`${title} pages`}>
            <h2>{title}</h2>
            {pages.map(([to, label]) => (
              <Link key={to} to={to}>
                {label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="footer-bottom">
        <p>
          <span>
            Data by{' '}
            <a href="https://github.com/nflverse" target="_blank" rel="noopener">
              nflverse
            </a>
            .
          </span>{' '}
          <span>For entertainment, not betting advice.</span>
        </p>
        <Segmented
          className="footer-theme"
          id="footer-theme-switch"
          label="Theme"
          options={THEMES}
          value={theme}
          onChange={setTheme}
        />
      </div>
    </footer>
  )
}
