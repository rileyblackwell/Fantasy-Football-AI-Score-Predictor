import { type KeyboardEvent, useId, useState } from 'react'
import clsx from 'clsx'
import { points } from '../lib/format'
import { useRoster } from '../lib/store'
import { type RosPlayer, searchPool } from '../lib/trade'
import PlayerAvatar from './PlayerAvatar'
import PosChip from './PosChip'

interface Props {
  pool: RosPlayer[]
  exclude?: string[]
  placeholder?: string
  onPick: (player: RosPlayer) => void
}

/** Search box for the Trade Analyzer: suggests players by name or team with their rest-of-season points. */
export default function TradePicker({ pool, exclude = [], placeholder = 'Search for a player', onPick }: Props) {
  const roster = useRoster()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()

  const searching = query.trim().length > 0
  const results = searchPool(pool, query, exclude)
  const starred = new Set(roster)
  const rosterMatches = searching
    ? []
    : pool
        .filter((p) => starred.has(p.player_id) && !exclude.includes(p.player_id))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6)
  const showingRoster = rosterMatches.length > 0
  const displayed = showingRoster ? rosterMatches : results
  const expanded = open && (searching || showingRoster)

  function choose(player: RosPlayer | undefined) {
    if (!player) return
    onPick(player)
    setQuery('')
    setActive(0)
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const n = displayed.length
      if (n) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
    } else if (e.key === 'Enter') {
      if (expanded && displayed.length) {
        e.preventDefault()
        choose(displayed[active])
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        className="control control-search w-full"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        type="search"
        role="combobox"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={placeholder}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && displayed.length ? `${listId}-${active}` : undefined}
        onFocus={() => {
          setOpen(true)
          setActive(0)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeydown}
      />
      <ul
        className="card absolute inset-x-0 top-[calc(100%+6px)] z-30 m-0 max-h-[340px] list-none overflow-y-auto p-1.5"
        hidden={!expanded}
        id={listId}
        role="listbox"
      >
        {showingRoster ? (
          <li
            className="flex items-center gap-1.5 px-2.5 pt-1 pb-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase"
            role="presentation"
          >
            <svg className="size-3 text-accent" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z" />
            </svg>{' '}
            My team
          </li>
        ) : null}
        {displayed.map((p, i) => (
          <li
            className={clsx(
              'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2',
              i === active ? 'bg-surface-3' : '',
            )}
            key={p.player_id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => {
              e.preventDefault()
              choose(p)
            }}
          >
            <PlayerAvatar src={p.headshot_url} name={p.name} teamAbbr={p.team} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-bold">{p.name}</span>
              <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <PosChip pos={p.position} /> {p.team || 'FA'} · {p.games_left} game
                {p.games_left === 1 ? '' : 's'} left
              </span>
            </span>
            <span className="text-right">
              <span className="block font-display text-[18px] leading-none font-bold tabular-nums">
                {points(p.total)}
              </span>
              <span className="text-[11px] text-muted">rest of season</span>
            </span>
          </li>
        ))}
        {query.trim() && !results.length ? (
          <li className="px-2.5 py-3 text-[14px] text-muted" role="presentation">
            No players match "{query.trim()}"
          </li>
        ) : null}
      </ul>
    </div>
  )
}
