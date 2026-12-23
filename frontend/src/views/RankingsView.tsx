import { type ChangeEvent, type CSSProperties, Fragment, useMemo, useState } from 'react'
import clsx from 'clsx'
import { Link, useSearchParams } from 'react-router'
import { api, type PredictionRow } from '../lib/api'
import { consistencyInfo, rangeBar } from '../lib/consistency'
import { byeFlag, injuryClass, injuryShort, matchesPosition, points } from '../lib/format'
import { hitRate } from '../lib/grade'
import { useLoad, usePredictions, useUrlSync, useWeek } from '../lib/hooks'
import { MAX_PICKS } from '../lib/startSit'
import {
  isComparing,
  isOnRoster,
  toggleCompare,
  toggleRoster,
  useCompareList,
  useRoster,
  useScoring,
} from '../lib/store'
import { team, useSummary } from '../lib/summary'
import GradeMark from '../components/GradeMark'
import PlayerAvatar from '../components/PlayerAvatar'
import PosChip from '../components/PosChip'
import StadiumHero from '../components/StadiumHero'
import StateMessage from '../components/StateMessage'
import TeamLogo from '../components/TeamLogo'

type SortKey = 'projected' | 'floor' | 'ceiling' | 'recent' | 'name' | 'team' | 'actual'
type SortDir = 'asc' | 'desc'
const SORT_KEYS: SortKey[] = ['projected', 'floor', 'ceiling', 'recent', 'name', 'team', 'actual']
const DEFAULT_DIR: Record<SortKey, SortDir> = {
  projected: 'desc',
  floor: 'desc',
  ceiling: 'desc',
  recent: 'desc',
  name: 'asc',
  team: 'asc',
  actual: 'desc',
}
const PAGE_SIZE = 50

const sorters: Record<SortKey, (a: PredictionRow, b: PredictionRow) => number> = {
  projected: (a, b) => a.projected - b.projected,
  floor: (a, b) => (a.floor ?? -1) - (b.floor ?? -1),
  ceiling: (a, b) => (a.ceiling ?? -1) - (b.ceiling ?? -1),
  recent: (a, b) => (a.recent_avg_ppr ?? -1) - (b.recent_avg_ppr ?? -1),
  name: (a, b) => a.name.localeCompare(b.name),
  team: (a, b) => a.team.localeCompare(b.team) || b.projected - a.projected,
  actual: (a, b) => (a.actual ?? -99) - (b.actual ?? -99),
}

// Repeated class lists, kept here so the markup stays readable.
const meta = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted max-tab:flex-wrap max-tab:gap-y-0'
const rankCell = 'w-11 font-display text-[17px] font-bold text-muted max-tab:w-[30px] max-tab:text-[15px]'
const projection = 'font-display text-[24px] leading-none font-extrabold tabular-nums max-tab:text-[20px]'
const heroSkeleton = 'inline-block animate-pulse rounded-md bg-white/15 align-middle'
const tile = 'min-w-0'
const statValue = 'font-display text-[34px] leading-[1.1] font-bold text-white max-tab:text-[26px]'
const statLabel = 'text-[13px] font-medium text-hero-muted'

function diffClass(row: PredictionRow) {
  if (row.actual === null) return ''
  return row.actual >= row.projected ? 'text-good' : 'text-bad'
}

/** Whether the projection is at or above the player's last-3-game average. */
function trend(row: PredictionRow): 'up' | 'down' | null {
  if (row.recent_avg_ppr === null) return null
  return row.projected >= row.recent_avg_ppr ? 'up' : 'down'
}

export default function RankingsView() {
  const { summary, summaryError } = useSummary()
  const roster = useRoster()
  const compareList = useCompareList()
  const scoring = useScoring()

  // Filters start from the URL (?week=2026-9&pos=WR&q=chase&sort=name&dir=desc) so refresh and Back keep them.
  const [params] = useSearchParams()
  const [chosenPosition, setPosition] = useState((params.get('pos') ?? '').toUpperCase() || 'ALL')
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [onlyRoster, setOnlyRoster] = useState(params.get('roster') === '1')
  const [hideOut, setHideOut] = useState(true)
  const [chosenSort, setSort] = useState<{ key: SortKey; dir: SortDir }>(() => {
    const sort = params.get('sort') as SortKey
    const key = SORT_KEYS.includes(sort) ? sort : 'projected'
    const dir = params.get('dir')
    return { key, dir: dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[key] }
  })
  const [filtersOpen, setFiltersOpen] = useState(false)

  const current = useWeek(params.get('week') ?? '')
  const { selectedWeek, setSelectedWeek, isPastWeek, weekOptions, targetKey } = current
  const { rows, loading, error } = usePredictions(current, scoring)
  // Season-to-date grading for the scoreboard. Without it, the tiles fall back to the model's test season.
  const { data: accuracy } = useLoad('accuracy', api.accuracy)

  const base = summary?.positions?.length ? summary.positions : ['QB', 'RB', 'WR', 'TE', 'DST']
  const positionTabs = ['ALL', ...base.filter((p) => p !== 'DST'), 'FLEX', ...base.filter((p) => p === 'DST')]
  const position = positionTabs.includes(chosenPosition) ? chosenPosition : 'ALL'

  const showActual = rows.some((r) => r.actual !== null)
  const hasRanges = rows.some((r) => r.floor != null && r.ceiling != null)
  // How many of this week's projections landed within 5 points of the real score.
  const weekHits = hitRate(rows)
  // Weeks played before the site went live are graded against a backtest, not a projection shown at the time.
  const isBacktestWeek = rows.length > 0 && rows.every((r) => r.is_backtest)

  // A sort that needs data this week doesn't have (real scores, ranges) falls back to the projection.
  const sortUnavailable =
    rows.length > 0 &&
    ((chosenSort.key === 'actual' && !showActual) ||
      ((chosenSort.key === 'floor' || chosenSort.key === 'ceiling') && !hasRanges))
  const sortKey = sortUnavailable ? 'projected' : chosenSort.key
  const sortDir = sortUnavailable ? 'desc' : chosenSort.dir

  function toggleSort(key: SortKey) {
    setSort({ key, dir: sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[key] })
  }

  function onSortSelect(e: ChangeEvent<HTMLSelectElement>) {
    const key = e.target.value as SortKey
    setSort({ key, dir: DEFAULT_DIR[key] })
  }

  function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
    if (sortKey !== key) return 'none'
    return sortDir === 'asc' ? 'ascending' : 'descending'
  }

  const activeMobileFilters =
    Number(sortKey !== 'projected' || sortDir !== 'desc') + Number(isPastWeek) + Number(!hideOut)

  const byProjection = useMemo(() => [...rows].sort((a, b) => b.projected - a.projected), [rows])

  // Positional rank (e.g. WR7) is always by projection, whatever the table is sorted by.
  const positionRank = useMemo(() => {
    const counters: Record<string, number> = {}
    const ranks = new Map<string, number>()
    for (const r of byProjection) {
      counters[r.position] = (counters[r.position] ?? 0) + 1
      ranks.set(r.player_id, counters[r.position])
    }
    return ranks
  }, [byProjection])

  const q = search.trim().toLowerCase()
  const filtered = byProjection.filter(
    (r) =>
      matchesPosition(r.position, position) &&
      (!onlyRoster || isOnRoster(r.player_id)) &&
      (!hideOut || r.injury_status !== 'Out') &&
      (!q ||
        r.name.toLowerCase().includes(q) ||
        r.team.toLowerCase() === q ||
        (team(r.team)?.nickname ?? '').toLowerCase().includes(q)),
  )
  const factor = sortDir === 'asc' ? 1 : -1
  const visible = [...filtered].sort((a, b) => sorters[sortKey](a, b) * factor || b.projected - a.projected)

  // Start from the top of the list whenever the filters change.
  const filterKey = [selectedWeek, position, search, onlyRoster, sortKey, sortDir, hideOut, scoring].join('|')
  const [more, setMore] = useState({ filterKey, limit: PAGE_SIZE })
  const limit = more.filterKey === filterKey ? more.limit : PAGE_SIZE
  const setLimit = (next: number) => setMore({ filterKey, limit: next })
  const shown = visible.slice(0, limit)
  const remaining = visible.length - shown.length

  // Upcoming bye weeks for the rows on screen, keyed by player.
  const byes = new Map(shown.map((r) => [r.player_id, byeFlag(r.bye_week, current.week)]))
  const maxProjection = Math.max(1, ...rows.map((r) => r.projected))
  const maxCeiling = Math.max(1, ...rows.map((r) => r.ceiling ?? r.projected))
  const spreads = new Map(
    shown.flatMap((r) =>
      r.floor != null && r.ceiling != null
        ? [[r.player_id, { info: consistencyInfo(r), bar: rangeBar(r.floor, r.projected, r.ceiling, maxCeiling) }]]
        : [],
    ),
  )

  const query: Record<string, string> = {}
  if (selectedWeek !== targetKey) query.week = selectedWeek
  if (position !== 'ALL') query.pos = position
  if (search.trim()) query.q = search.trim()
  if (onlyRoster) query.roster = '1'
  if (sortKey !== 'projected') query.sort = sortKey
  if (sortDir !== DEFAULT_DIR[sortKey]) query.dir = sortDir
  useUrlSync(query, !!selectedWeek)

  function clearFilters() {
    setSearch('')
    setPosition('ALL')
    setOnlyRoster(false)
  }

  const gradedWeeks = (accuracy?.weeks ?? []).filter((w) => w.baseline_mae != null && w.games > 0)
  const beatBaseline = gradedWeeks.length
    ? { won: gradedWeeks.filter((w) => w.mae < (w.baseline_mae ?? 0)).length, total: gradedWeeks.length }
    : null

  // The three highest projections this week (players ruled out are skipped), shown as cards above the table.
  const leaders = byProjection.filter((r) => r.injury_status !== 'Out').slice(0, 3)

  return (
    <section>
      <StadiumHero
        title={
          <>
            Week{' '}
            {current.week || <span className={clsx(heroSkeleton, 'h-[0.75em] w-[1.1em]')} aria-label="Loading week" />}{' '}
            projections
          </>
        }
        players={filtered.filter((r) => r.injury_status !== 'Out')}
        scoreboard={
          <>
            <div className={tile}>
              <div className={statLabel}>Players</div>
              <div className={statValue}>
                {!loading ? (
                  <span>{rows.length || '–'}</span>
                ) : (
                  <span className={clsx(heroSkeleton, 'h-[30px] w-14')} />
                )}
              </div>
            </div>
            {isPastWeek && weekHits ? (
              <Fragment>
                <div className={tile}>
                  <div className={statLabel}>Within 5 pts</div>
                  <div className={clsx(statValue, 'text-highlight!')}>{Math.round(weekHits.share * 100)}%</div>
                </div>
                <div className={clsx(tile)}>
                  <div className={statLabel}>Accurate this week</div>
                  <div className={statValue}>
                    {weekHits.hits}
                    <span className="text-hero-muted">/{weekHits.graded}</span>
                  </div>
                </div>
              </Fragment>
            ) : accuracy?.overall ? (
              <Fragment>
                <div className={tile}>
                  <div className={statLabel}>Season avg miss</div>
                  <div className={clsx(statValue, 'text-highlight!')}>{accuracy.overall.mae.toFixed(2)}</div>
                </div>
                <div className={tile}>
                  <div className={statLabel}>Within 5 pts</div>
                  <div className={clsx(statValue, '')}>{(accuracy.overall.within_5 * 100).toFixed(1)}%</div>
                </div>
                {beatBaseline ? (
                  <div className={tile} title="Weeks where our average miss beat each player's last-3-game average">
                    <div className={statLabel}>Beat baseline</div>
                    <div className={statValue}>
                      {beatBaseline.won}
                      <span className="text-hero-muted">/{beatBaseline.total}</span>
                      <span className="ml-1.5 text-[13px] font-semibold text-hero-muted">wks</span>
                    </div>
                  </div>
                ) : null}
              </Fragment>
            ) : summary?.model?.metrics?.model_mae ? (
              <div className={tile}>
                <div className={statLabel}>Avg miss, {summary.model.metrics.holdout_season} test</div>
                <div className={clsx(statValue, 'text-highlight!')}>±{summary.model.metrics.model_mae.toFixed(1)}</div>
              </div>
            ) : null}
          </>
        }
      >
        {isPastWeek ? (
          <p>
            This week is in the books. Here's what we projected next to what actually happened.{' '}
            {isBacktestWeek ? (
              <Fragment>
                This week was played before the site went live, so it's graded on a backtest by a model that hadn't seen
                this season.
              </Fragment>
            ) : null}
          </p>
        ) : (
          <p>
            {leaders.length >= 2 ? (
              <Fragment>
                <strong>{leaders[0].name}</strong> leads the board at {points(leaders[0].projected)}, with{' '}
                {leaders[1].name} next at {points(leaders[1].projected)}.
              </Fragment>
            ) : null}{' '}
            Everyone on the field stands on their projected yard line.
          </p>
        )}
      </StadiumHero>
      {!isPastWeek && !loading && leaders.length === 3 ? (
        <div className="mt-4 grid grid-cols-3 gap-3 max-tab:hidden" aria-label="Top projections">
          {leaders.map((row) => (
            <Link
              className="card card-interactive group flex flex-col gap-3 px-4 py-3.5 text-fg no-underline"
              key={row.player_id}
              to={`/players/${row.player_id}`}
              style={
                {
                  boxShadow: `inset 3px 0 0 ${team(row.team)?.color || 'var(--accent)'}, var(--shadow)`,
                } as CSSProperties
              }
            >
              <span className="flex items-center gap-3">
                <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold group-hover:text-accent">{row.name}</span>
                  <span className="text-[12px] text-muted">
                    <span
                      className="font-bold"
                      style={{ color: `var(--pos-${row.position.toLowerCase()})` } as CSSProperties}
                    >
                      {row.position === 'DST' ? 'D/ST' : row.position}
                      {positionRank.get(row.player_id)}
                    </span>{' '}
                    · {row.team} {row.is_home ? 'vs' : '@'} {row.opponent}
                  </span>
                </span>
                <span className="text-[30px] leading-none font-bold text-accent tabular-nums">
                  {points(row.projected)}
                </span>
              </span>
              <span className="flex justify-between text-[12px] text-muted tabular-nums">
                <span>Floor {row.floor != null ? points(row.floor) : '–'}</span>
                <span>Last 3 {row.recent_avg_ppr !== null ? points(row.recent_avg_ppr) : '–'}</span>
                <span>Ceiling {row.ceiling != null ? points(row.ceiling) : '–'}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      <div className="sticky top-(--toolbar-top) z-10 transition-[top] duration-300 ease-snap -mx-2 mt-4 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-bg/88 px-2 py-2.5 backdrop-blur-md max-tab:gap-y-2 max-tab:py-2">
        <div
          className="inline-flex flex-wrap gap-1.5 max-tab:max-w-full max-tab:flex-nowrap max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
          role="tablist"
          aria-label="Position"
        >
          {positionTabs.map((pos) => (
            <button
              className={clsx('pill', { 'pill-on': position === pos })}
              key={pos}
              type="button"
              role="tab"
              aria-selected={position === pos}
              onClick={() => setPosition(pos)}
            >
              {pos === 'ALL' ? 'All' : pos === 'DST' ? 'D/ST' : pos}
            </button>
          ))}
        </div>
        {roster.length || onlyRoster ? (
          <button
            className={clsx('pill inline-flex items-center gap-1.5', { 'pill-on': onlyRoster })}
            id="rankings-my-team"
            type="button"
            aria-pressed={onlyRoster}
            onClick={() => setOnlyRoster(!onlyRoster)}
          >
            <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9Z" />
            </svg>{' '}
            My team <span className="text-[11px] opacity-80 tabular-nums">({roster.length})</span>
          </button>
        ) : null}
        <div className="contents max-tab:order-first max-tab:flex max-tab:basis-full max-tab:items-center max-tab:gap-2">
          <input
            className="control control-search max-w-[300px] min-w-[220px] flex-1 max-tab:max-w-none max-tab:min-w-0"
            id="rankings-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            type="search"
            placeholder="Search players or teams"
            aria-label="Search"
          />
          <button
            className={clsx(
              'hidden h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-[13px] font-bold transition-colors max-tab:inline-flex',
              filtersOpen || activeMobileFilters
                ? 'border-accent/50 bg-accent-soft text-accent'
                : 'border-line bg-surface text-muted hover:text-fg',
            )}
            id="rankings-filters-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="rankings-more-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <svg
              className="size-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>{' '}
            Filters{' '}
            {activeMobileFilters ? (
              <span className="grid size-[18px] place-items-center rounded-full bg-accent text-[11px] font-extrabold text-on-accent tabular-nums">
                {activeMobileFilters}
              </span>
            ) : null}
          </button>
        </div>
        <div
          className={clsx(
            'contents',
            filtersOpen
              ? 'max-tab:flex max-tab:basis-full max-tab:flex-wrap max-tab:items-center max-tab:gap-x-3 max-tab:gap-y-2 max-tab:border-t max-tab:border-line/80 max-tab:pt-2'
              : 'max-tab:hidden',
          )}
          id="rankings-more-filters"
        >
          <select
            className="control control-select max-tab:flex-1"
            id="rankings-sort"
            value={sortKey}
            aria-label="Sort by"
            onChange={onSortSelect}
          >
            <option value="projected">Sort: Projection</option>
            {hasRanges ? <option value="ceiling">Sort: Highest ceiling</option> : null}
            {hasRanges ? <option value="floor">Sort: Safest floor</option> : null}
            <option value="recent">Sort: Last 3 games</option>
            <option value="name">Sort: Name</option>
            <option value="team">Sort: Team</option>
            {showActual ? <option value="actual">Sort: Actual</option> : null}
          </select>
          {weekOptions.length > 1 ? (
            <select
              className="control control-select max-tab:flex-1"
              id="rankings-week"
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              aria-label="Week"
            >
              {weekOptions.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          ) : null}
          <label
            className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
            htmlFor="rankings-hide-out"
          >
            <input
              className="m-0 size-4 cursor-pointer accent-accent"
              id="rankings-hide-out"
              checked={hideOut}
              onChange={(e) => setHideOut(e.target.checked)}
              type="checkbox"
            />{' '}
            Hide players ruled out
          </label>
          {!loading && !error && rows.length ? (
            <span
              className="ml-auto text-[13px] font-semibold whitespace-nowrap text-muted tabular-nums"
              aria-live="polite"
            >
              {visible.length} of {rows.length} players
            </span>
          ) : null}
        </div>
      </div>
      <div className="card">
        {error || summaryError ? (
          <StateMessage kind="error" title="Couldn't load projections">
            <span>{error || summaryError}</span>
          </StateMessage>
        ) : loading ? (
          <div className="py-2" aria-busy="true" aria-label="Loading projections">
            {Array.from({ length: 8 }, (_, k) => k + 1).map((n) => (
              <div
                className="flex items-center gap-3.5 border-b border-line/70 px-5 py-3 last:border-b-0 max-tab:px-3"
                key={n}
              >
                <span className="skeleton h-4 w-[18px]" />
                <span className="skeleton size-[38px] shrink-0 rounded-full!" />
                <span className="grid flex-1 gap-[7px]">
                  <span
                    className="skeleton h-3 max-w-full"
                    style={{ width: `${150 - (n % 3) * 22}px` } as CSSProperties}
                  />
                  <span className="skeleton h-2.5 w-20" />
                </span>
                <span className="skeleton h-[22px] w-[46px]" />
              </div>
            ))}
          </div>
        ) : !visible.length ? (
          <StateMessage
            icon={rows.length ? 'search' : 'football'}
            title={rows.length ? 'No players match those filters' : 'No projections yet'}
          >
            <span>
              {rows.length
                ? 'Try another position or clear the search.'
                : 'The first data refresh may still be running.'}
            </span>
            {rows.length && (search || position !== 'ALL' || onlyRoster) ? (
              <button className="pill mt-2.5" type="button" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </StateMessage>
        ) : (
          <div className="relative overflow-x-auto rounded-[inherit]">
            <table className="data-table">
              <thead>
                <tr>
                  <th className={rankCell}>#</th>
                  <th aria-sort={ariaSort('name')}>
                    <button
                      className={clsx(
                        'inline-flex items-center gap-1 uppercase transition-colors hover:text-fg',
                        sortKey === 'name' ? 'text-fg' : '',
                      )}
                      type="button"
                      onClick={() => toggleSort('name')}
                    >
                      Player{' '}
                      {sortKey === 'name' ? (
                        <span className="text-accent" aria-hidden="true">
                          {sortDir === 'asc' ? '↑' : '↓'}
                        </span>
                      ) : null}
                    </button>
                  </th>
                  <th className="max-tab:hidden">Matchup</th>
                  <th className="text-right max-tab:hidden" aria-sort={ariaSort('recent')}>
                    <button
                      className={clsx(
                        'ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg',
                        sortKey === 'recent' ? 'text-fg' : '',
                      )}
                      type="button"
                      onClick={() => toggleSort('recent')}
                    >
                      {sortKey === 'recent' ? (
                        <span className="text-accent" aria-hidden="true">
                          {sortDir === 'asc' ? '↑' : '↓'}
                        </span>
                      ) : null}{' '}
                      Last 3 avg
                    </button>
                  </th>
                  <th className="text-right" aria-sort={ariaSort('projected')}>
                    <button
                      className={clsx(
                        'ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg',
                        sortKey === 'projected' ? 'text-fg' : '',
                      )}
                      type="button"
                      onClick={() => toggleSort('projected')}
                    >
                      {sortKey === 'projected' ? (
                        <span className="text-accent" aria-hidden="true">
                          {sortDir === 'asc' ? '↑' : '↓'}
                        </span>
                      ) : null}
                      <span className="max-tab:hidden">Projected</span>
                      <span className="hidden max-tab:inline" title="Projected">
                        Proj
                      </span>
                    </button>
                  </th>
                  {hasRanges ? (
                    <th
                      className="text-right max-tab:hidden"
                      aria-sort={ariaSort('ceiling')}
                      title="10th to 90th percentile outcome"
                    >
                      <button
                        className={clsx(
                          'ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg',
                          sortKey === 'ceiling' || sortKey === 'floor' ? 'text-fg' : '',
                        )}
                        type="button"
                        onClick={() => toggleSort('ceiling')}
                      >
                        {sortKey === 'ceiling' || sortKey === 'floor' ? (
                          <span className="text-accent" aria-hidden="true">
                            {sortDir === 'asc' ? '↑' : '↓'}
                          </span>
                        ) : null}{' '}
                        Range
                      </button>
                    </th>
                  ) : null}
                  {showActual ? (
                    <th className="text-right" aria-sort={ariaSort('actual')}>
                      <button
                        className={clsx(
                          'ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg',
                          sortKey === 'actual' ? 'text-fg' : '',
                        )}
                        type="button"
                        onClick={() => toggleSort('actual')}
                      >
                        {sortKey === 'actual' ? (
                          <span className="text-accent" aria-hidden="true">
                            {sortDir === 'asc' ? '↑' : '↓'}
                          </span>
                        ) : null}{' '}
                        Actual
                      </button>
                    </th>
                  ) : null}
                  {showActual ? (
                    <th className="text-center max-tab:hidden" title="Within 5 points of the projection">
                      Accurate
                    </th>
                  ) : null}
                  <th className="w-[72px] text-right max-tab:w-[62px]">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr
                    className="group/row"
                    key={row.player_id}
                    style={{ '--team': team(row.team)?.color || 'transparent' } as CSSProperties}
                  >
                    <td className={clsx(rankCell, 'shadow-[inset_4px_0_0_var(--team)] group-hover/row:text-fg')}>
                      {i + 1}
                    </td>
                    <td>
                      <Link
                        className="group/player flex items-center gap-3 rounded-md text-fg no-underline focus-visible:outline-offset-4 max-tab:gap-[9px]"
                        to={`/players/${row.player_id}`}
                      >
                        <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={38} />
                        <span>
                          <span className="font-bold transition-colors duration-[120ms] group-hover/player:text-accent group-focus-visible/player:text-accent">
                            {row.name}
                          </span>
                          {row.injury_status ? (
                            <span
                              className={clsx(
                                'ml-1.5 inline-block rounded-sm px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em]',
                                injuryClass(row.injury_status),
                              )}
                              title={`${row.injury_status}${row.injury ? ` (${row.injury})` : ''}`}
                            >
                              {injuryShort(row.injury_status)}
                            </span>
                          ) : null}
                          {byes.get(row.player_id)?.soon ? (
                            <span
                              className="ml-1.5 inline-block rounded-sm bg-accent-soft px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em] text-accent uppercase"
                              title={byes.get(row.player_id)?.title}
                            >
                              {byes.get(row.player_id)?.label}
                            </span>
                          ) : null}
                          <span className={meta}>
                            <PosChip pos={row.position} />
                            <span>
                              {row.position}
                              {positionRank.get(row.player_id)}
                            </span>
                            <span>· {row.team}</span>
                            <span className="hidden max-tab:inline">
                              · {row.is_home ? 'vs' : '@'} {row.opponent}
                            </span>
                            {byes.get(row.player_id) && !byes.get(row.player_id)?.soon ? (
                              <span className="max-tab:hidden" title={byes.get(row.player_id)?.title}>
                                · {byes.get(row.player_id)?.label}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="max-tab:hidden">
                      <span className="inline-flex items-center gap-2 font-semibold text-muted">
                        <span>{row.is_home ? 'vs' : '@'}</span>
                        <TeamLogo abbr={row.opponent} size={24} /> {row.opponent}
                      </span>
                    </td>
                    <td className="text-right text-muted max-tab:hidden">
                      {row.recent_avg_ppr !== null ? points(row.recent_avg_ppr) : '–'}{' '}
                      {trend(row) ? (
                        <span
                          className={clsx('ml-0.5 text-[10px]', trend(row) === 'up' ? 'text-good' : 'text-doubtful')}
                          title={
                            trend(row) === 'up'
                              ? 'Projection is at or above the last-3-game average'
                              : 'Projection is below the last-3-game average'
                          }
                        >
                          {trend(row) === 'up' ? '▲' : '▼'}
                        </span>
                      ) : null}
                    </td>
                    <td className={clsx('text-right', { 'opacity-45': row.injury_status === 'Out' })}>
                      <div
                        className={projection}
                        title={row.injury_status === 'Out' ? 'Ruled out this week' : undefined}
                      >
                        {points(row.projected)}
                      </div>
                      {/* The bar is 72px at full scale, 44px on phones so the row fits without sideways scrolling. */}
                      <div
                        className="mt-1.5 ml-auto h-1 rounded-xs bg-bar [--bar-max:72px] max-tab:[--bar-max:44px]"
                        style={{ width: `calc(var(--bar-max) * ${row.projected / maxProjection})` } as CSSProperties}
                      />
                      {row.floor != null && row.ceiling != null ? (
                        <div className="mt-1 hidden whitespace-nowrap text-[11px] font-semibold text-muted tabular-nums max-tab:block">
                          {points(row.floor)}–{points(row.ceiling)}
                        </div>
                      ) : null}
                    </td>
                    {hasRanges ? (
                      <td className={clsx('text-right max-tab:hidden', { 'opacity-45': row.injury_status === 'Out' })}>
                        {row.floor != null && row.ceiling != null ? (
                          <Fragment>
                            <div className="text-[13px] font-semibold tabular-nums">
                              {points(row.floor)}–{points(row.ceiling)}
                            </div>
                            <div
                              className="range-track relative mt-1.5 ml-auto h-1.5 w-[84px] rounded-full"
                              title={spreads.get(row.player_id)?.info?.blurb}
                            >
                              <div
                                className="absolute inset-y-0 rounded-full bg-bar"
                                style={
                                  {
                                    left: `${spreads.get(row.player_id)?.bar.left ?? 0}%`,
                                    width: `${spreads.get(row.player_id)?.bar.width ?? 0}%`,
                                  } as CSSProperties
                                }
                              />
                              <div
                                className="absolute -inset-y-0.5 w-[2px] -translate-x-1/2 rounded-full bg-fg"
                                style={{ left: `${spreads.get(row.player_id)?.bar.marker ?? 0}%` } as CSSProperties}
                              />
                            </div>
                            {spreads.get(row.player_id)?.info ? (
                              <div
                                className="mt-1 text-[10.5px] font-bold text-muted"
                                title={spreads.get(row.player_id)?.info?.blurb}
                              >
                                {spreads.get(row.player_id)?.info?.label}
                              </div>
                            ) : null}
                          </Fragment>
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                    ) : null}
                    {showActual ? (
                      <td className="text-right">
                        {row.actual !== null ? (
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <span className={clsx([projection, diffClass(row)])}>{points(row.actual)}</span>
                          </span>
                        ) : (
                          <span className="text-muted">{isPastWeek ? 'DNP' : '–'}</span>
                        )}
                      </td>
                    ) : null}
                    {showActual ? (
                      <td className="text-center max-tab:hidden">
                        <GradeMark className="align-middle" projected={row.projected} actual={row.actual} />
                      </td>
                    ) : null}
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          className={clsx(
                            'icon-btn',
                            isOnRoster(row.player_id)
                              ? 'border-accent/40 bg-accent-soft text-accent'
                              : 'border-line bg-surface-2 text-muted hover:text-fg',
                          )}
                          type="button"
                          aria-pressed={isOnRoster(row.player_id)}
                          aria-label={
                            isOnRoster(row.player_id) ? `Remove ${row.name} from my team` : `Add ${row.name} to my team`
                          }
                          title={isOnRoster(row.player_id) ? 'On my team' : 'Add to my team'}
                          onClick={() => toggleRoster(row.player_id)}
                        >
                          <svg
                            className="size-3.5"
                            viewBox="0 0 24 24"
                            fill={isOnRoster(row.player_id) ? 'currentColor' : 'none'}
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z"
                            />
                          </svg>
                        </button>
                        <button
                          className={clsx(
                            'icon-btn',
                            isComparing(row.player_id)
                              ? 'border-accent bg-accent text-on-accent'
                              : 'border-line bg-surface-2 text-muted hover:text-fg',
                          )}
                          type="button"
                          aria-pressed={isComparing(row.player_id)}
                          disabled={!isComparing(row.player_id) && compareList.length >= MAX_PICKS}
                          aria-label={
                            isComparing(row.player_id)
                              ? `Remove ${row.name} from Start/Sit compare`
                              : `Add ${row.name} to Start/Sit compare`
                          }
                          title={
                            isComparing(row.player_id)
                              ? 'In Start/Sit compare tray'
                              : compareList.length >= MAX_PICKS
                                ? `Max ${MAX_PICKS} players in compare`
                                : 'Add to Start/Sit compare'
                          }
                          onClick={() =>
                            toggleCompare({
                              player_id: row.player_id,
                              name: row.name,
                              team: row.team,
                              position: row.position,
                              headshot_url: row.headshot_url,
                            })
                          }
                        >
                          {isComparing(row.player_id) ? (
                            <svg
                              className="size-3.5"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              aria-hidden="true"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" />
                            </svg>
                          ) : (
                            <svg
                              className="size-3.5"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              aria-hidden="true"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {remaining > 0 ? (
              <div className="flex justify-center border-t border-line/70 px-5 py-4">
                <button className="pill" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, remaining)} more{' '}
                  <span className="font-semibold text-muted">· {remaining} left</span>
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}
