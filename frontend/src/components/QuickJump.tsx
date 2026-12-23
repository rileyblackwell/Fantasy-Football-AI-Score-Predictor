import { Fragment, type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import clsx from 'clsx'
import { api, type PredictionRow, type Scoring } from '../lib/api'
import { injuryClass, injuryShort, points } from '../lib/format'
import { searchPlayers } from '../lib/startSit'
import { useScoring } from '../lib/store'
import { team } from '../lib/summary'
import PlayerAvatar from './PlayerAvatar'
import PosChip from './PosChip'

interface PageItem {
  kind: 'page'
  id: string
  label: string
  hint: string
  to: string
  keywords: string
}

interface PlayerItem {
  kind: 'player'
  id: string
  row: PredictionRow
  to: string
}

type JumpItem = PageItem | PlayerItem

const PAGES: PageItem[] = [
  {
    kind: 'page',
    id: 'page-rankings',
    label: 'Projections',
    hint: 'Weekly player rankings',
    to: '/',
    keywords: 'projections rankings weekly',
  },
  {
    kind: 'page',
    id: 'page-start-sit',
    label: 'Start / Sit',
    hint: 'Compare up to 4 players',
    to: '/start-sit',
    keywords: 'start sit compare matchup',
  },
  {
    kind: 'page',
    id: 'page-trade',
    label: 'Trade Analyzer',
    hint: 'Rest-of-season trade value',
    to: '/trade',
    keywords: 'trade analyzer ros rest of season',
  },
  {
    kind: 'page',
    id: 'page-waivers',
    label: 'Waiver Wire',
    hint: 'Rising snap & target usage',
    to: '/waivers',
    keywords: 'waivers wire rising usage pickups',
  },
  {
    kind: 'page',
    id: 'page-accuracy',
    label: 'Scorecard',
    hint: 'Model accuracy week by week',
    to: '/accuracy',
    keywords: 'scorecard accuracy grades mae',
  },
  {
    kind: 'page',
    id: 'page-about',
    label: 'How it works',
    hint: 'Model & pipeline details',
    to: '/about',
    keywords: 'about model pipeline features',
  },
]

function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable
}

function matchPages(query: string): PageItem[] {
  const q = query.toLowerCase()
  if (!q) return PAGES
  return PAGES.filter(
    (p) => p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q) || p.keywords.includes(q),
  )
}

function matchPlayers(rows: PredictionRow[], query: string): PlayerItem[] {
  let found = rows.slice(0, 6)
  if (query) {
    found = searchPlayers(rows, query, [], 8)
    // Also match team nicknames (e.g. "lions", "chiefs") if not already in results.
    const seen = new Set(found.map((r) => r.player_id))
    const q = query.toLowerCase()
    const byNickname = rows.filter(
      (r) => !seen.has(r.player_id) && (team(r.team)?.nickname ?? '').toLowerCase().includes(q),
    )
    found = [...found, ...byNickname].slice(0, 8)
  }
  return found.map((row) => ({ kind: 'player', id: `player-${row.player_id}`, row, to: `/players/${row.player_id}` }))
}

/** The jump dialog and its shortcuts (Cmd/Ctrl+K and /), for getting to any player or page by typing. */
export default function QuickJump({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  useEffect(() => {
    function onKeydown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      } else if (e.key === '/' && !open && !e.metaKey && !e.ctrlKey && !e.altKey && !isEditable(e.target)) {
        e.preventDefault()
        onOpenChange(true)
      } else if (e.key === 'Escape' && open) {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [open, onOpenChange])

  return open ? <Dialog close={() => onOpenChange(false)} /> : null
}

function Dialog({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const scoring = useScoring()
  const inputEl = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [loaded, setLoaded] = useState<{ scoring: Scoring; rows: PredictionRow[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const rows = loaded?.rows ?? []

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    inputEl.current?.focus()
    return () => previousFocus?.focus?.()
  }, [])

  useEffect(() => {
    let live = true
    setLoading(true)
    api
      .predictions({ scoring })
      .then((res) => live && setLoaded({ scoring, rows: res.results }))
      .catch(() => {
        /* keep existing rows if any */
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [scoring])

  // When searching, show players first; when empty, show quick pages then top players.
  const q = query.trim()
  const pages = matchPages(q)
  const players = matchPlayers(rows, q)
  const items: JumpItem[] = q ? [...players, ...pages] : [...pages, ...players]

  function select(item: JumpItem | undefined) {
    if (!item) return
    close()
    navigate(item.to)
  }

  function onInputKeydown(e: ReactKeyboardEvent) {
    const n = items.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (n) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
    } else if (e.key === 'Enter' && n) {
      e.preventDefault()
      select(items[active])
    }
  }

  return createPortal(
    <>
      <div
        className="animate-modal fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-xs max-tab:pt-6"
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <div className="card w-full max-w-[540px] overflow-hidden shadow-card-hover">
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <svg
              className="size-[18px] shrink-0 text-muted"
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
            <input
              className="w-full border-0 bg-transparent text-[15px] text-fg outline-none placeholder:text-muted"
              id="quick-jump-input"
              ref={inputEl}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              type="search"
              placeholder="Jump to a player, team, or page…"
              aria-label="Jump to a player, team, or page"
              autoComplete="off"
              onKeyDown={onInputKeydown}
            />
            <button
              className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-bold text-muted hover:text-fg"
              id="quick-jump-close"
              type="button"
              onClick={close}
            >
              ESC
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {loading && !rows.length && query.trim() ? (
              <div className="space-y-1.5 p-2" aria-busy="true">
                {Array.from({ length: 4 }, (_, k) => k + 1).map((n) => (
                  <div className="flex items-center gap-3 px-2 py-1.5" key={n}>
                    <span className="skeleton size-8 shrink-0 rounded-full!" />
                    <span className="grid flex-1 gap-1.5">
                      <span className="skeleton h-3 w-36" />
                      <span className="skeleton h-2.5 w-20" />
                    </span>
                    <span className="skeleton h-4 w-10" />
                  </div>
                ))}
              </div>
            ) : !items.length ? (
              <div className="px-3 py-8 text-center text-[14px] text-muted">
                No players or pages match "{query.trim()}"
              </div>
            ) : (
              <ul className="m-0 list-none p-0" role="listbox">
                {items.map((item, i) => (
                  <Fragment key={item.id}>
                    {i === 0 || items[i - 1].kind !== item.kind ? (
                      <li
                        className="px-2.5 pt-2 pb-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase first:pt-1"
                        role="presentation"
                      >
                        {item.kind === 'player' ? (query.trim() ? 'Players' : 'Top projected this week') : 'Pages'}
                      </li>
                    ) : null}
                    <li
                      className={clsx(
                        'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-100',
                        i === active ? 'bg-surface-3' : 'hover:bg-surface-2',
                      )}
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        select(item)
                      }}
                    >
                      {item.kind === 'player' ? (
                        <Fragment>
                          <PlayerAvatar
                            src={item.row.headshot_url}
                            name={item.row.name}
                            teamAbbr={item.row.team}
                            size={32}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[14px] font-bold text-fg">{item.row.name}</span>
                              {item.row.injury_status ? (
                                <span
                                  className={clsx(
                                    'rounded-sm px-[5px] py-px text-[10px] font-extrabold tracking-[0.03em]',
                                    injuryClass(item.row.injury_status),
                                  )}
                                >
                                  {injuryShort(item.row.injury_status)}
                                </span>
                              ) : null}
                            </span>
                            <span className="flex items-center gap-1.5 text-[12px] text-muted">
                              <PosChip pos={item.row.position} /> {item.row.team} · {item.row.is_home ? 'vs' : '@'}{' '}
                              {item.row.opponent}
                            </span>
                          </span>
                          <span className="font-display text-[19px] font-bold tabular-nums">
                            {points(item.row.projected)}
                          </span>
                        </Fragment>
                      ) : (
                        <Fragment>
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-[13px] font-bold text-accent">
                            →
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-bold text-fg">{item.label}</span>
                            <span className="block text-[12px] text-muted">{item.hint}</span>
                          </span>
                        </Fragment>
                      )}
                    </li>
                  </Fragment>
                ))}
              </ul>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-2 text-[12px] text-muted max-tab:hidden">
            <span>
              <kbd className="font-sans font-bold text-fg">↑↓</kbd> navigate ·{' '}
              <kbd className="font-sans font-bold text-fg">↵</kbd> open
            </span>
            <span>
              <kbd className="font-sans font-bold text-fg">⌘K</kbd> or{' '}
              <kbd className="font-sans font-bold text-fg">/</kbd> anytime
            </span>
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
