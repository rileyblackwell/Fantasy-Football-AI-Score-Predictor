import { type ReactNode, useState } from 'react'
import clsx from 'clsx'
import type { Scoring } from '../lib/api'
import { SCORING_NAMES } from '../lib/format'
import { setScoring, useScoring } from '../lib/store'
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

/** The controls above a player list. On phones, all but the position and the search fold behind a button. */
export default function FilterBar(props: Props) {
  const { name, positions, position, onPosition, search, onSearch, changed, selects, toggles, count } = props
  const [open, setOpen] = useState(false)
  const scoring = useScoring()

  return (
    <div className="card filter-bar">
      <Segmented
        className="filter-positions"
        label="Position"
        options={positions.map((p) => [p, NAMES[p] ?? p] as const)}
        value={position}
        onChange={onPosition}
      />
      <div className="flex min-w-[210px] flex-1 items-center gap-2 max-tab:basis-full">
        <input
          className="control control-search min-w-0 flex-1"
          id={`${name}-search`}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          type="search"
          placeholder="Search players or teams"
          aria-label="Search players or teams"
        />
        {/* Wide windows have the scoring switch in the nav bar instead. */}
        <select
          className="control control-select shrink-0 wide:hidden"
          id={`${name}-scoring`}
          value={scoring}
          aria-label="Scoring format"
          onChange={(e) => setScoring(e.target.value as Scoring)}
        >
          {Object.entries(SCORING_NAMES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          className={clsx('control filter-toggle tab:hidden', open && 'text-fg')}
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
        <div className="flex gap-2 max-tab:w-full max-tab:*:min-w-0 max-tab:*:flex-1">{selects}</div>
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
