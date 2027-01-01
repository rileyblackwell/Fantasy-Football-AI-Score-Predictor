import { type CSSProperties, type ReactNode, useState } from 'react'
import clsx from 'clsx'
import ScoringSelect from './ScoringSelect'
import Segmented from './Segmented'

interface Props {
  /** Starts the ids of the controls, which keeps them unique per page. */
  name: string
  positions: string[]
  position: string
  onPosition: (position: string) => void
  search: string
  onSearch: (search: string) => void
  /** How many of the other filters are away from their usual setting. */
  changed: number
  /** Sort and week menus. */
  selects: ReactNode
  /** On/off switches. */
  toggles: ReactNode
  /** How many players the filters leave, such as "116 of 517 players". */
  count?: string
}

const NAMES: Record<string, string> = { ALL: 'All', FLEX: 'Flex', DST: 'D/ST' }

/** The line under a position's tab has the same color as its badge in the list. */
const TAB_COLORS: Record<string, string> = {
  QB: 'var(--pos-qb)',
  RB: 'var(--pos-rb)',
  WR: 'var(--pos-wr)',
  TE: 'var(--pos-te)',
  DST: 'var(--pos-dst)',
}

/**
 * The controls above a player list: a row of position tabs, then one field that holds the search, the scoring and,
 * on phones, the button for the rest of the filters.
 */
export default function FilterBar(props: Props) {
  const { name, positions, position, onPosition, search, onSearch, changed, selects, toggles, count } = props
  const [open, setOpen] = useState(false)

  return (
    <div className="filter-bar" style={{ '--tab': TAB_COLORS[position] ?? 'var(--accent)' } as CSSProperties}>
      <Segmented
        className="filter-positions"
        label="Position"
        options={positions.map((p) => [p, NAMES[p] ?? p] as const)}
        value={position}
        onChange={onPosition}
      />
      <div className="filter-search">
        <input
          className="control control-search min-w-0 flex-1"
          id={`${name}-search`}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          type="search"
          placeholder="Player or team"
          aria-label="Search players or teams"
        />
        <ScoringSelect id={`${name}-scoring`} />
        <button
          className={clsx('control filter-toggle', open && 'text-accent')}
          id={`${name}-filters-toggle`}
          type="button"
          aria-label={changed ? `Filters, ${changed} changed` : 'Filters'}
          aria-expanded={open}
          aria-controls={`${name}-more-filters`}
          onClick={() => setOpen(!open)}
        >
          <svg
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M7 12h10M10 17h4" />
          </svg>
          {changed ? <span className="filter-count">{changed}</span> : null}
        </button>
      </div>
      <div className={clsx('filter-more', !open && 'max-tab:hidden')} id={`${name}-more-filters`}>
        <div className="filter-selects">{selects}</div>
        <div className="filter-toggles">{toggles}</div>
      </div>
      {count ? (
        <div className="filter-players" aria-live="polite">
          {count}
        </div>
      ) : null}
    </div>
  )
}

/** One on/off filter. */
export function Toggle({
  id,
  label,
  title,
  checked,
  onChange,
}: {
  id: string
  label: string
  title?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="toggle" htmlFor={id} title={title}>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
