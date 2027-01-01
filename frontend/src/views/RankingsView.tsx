import { type ChangeEvent, type CSSProperties, Fragment, useMemo, useState } from 'react'
import clsx from 'clsx'
import { Link, useSearchParams } from 'react-router'
import { api, type PredictionRow } from '../lib/api'
import { byeFlag, matchesPosition, points } from '../lib/format'
import { hitRate } from '../lib/grade'
import { useLoad, usePredictions, useUrlSync, useWeek } from '../lib/hooks'
import { isOnRoster, useRoster, useScoring } from '../lib/store'
import { team, useSummary } from '../lib/summary'
import FilterBar, { Toggle } from '../components/FilterBar'
import PlayerAvatar from '../components/PlayerAvatar'
import PlayerCard from '../components/PlayerCard'
import StadiumHero from '../components/StadiumHero'
import StateMessage from '../components/StateMessage'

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

const heroSkeleton = 'inline-block animate-pulse rounded-md bg-white/15 align-middle'
const tile = 'min-w-0'
const statValue = 'font-display text-[32px] leading-[1.1] font-bold text-white max-tab:text-[23px]'
const statLabel = 'text-[13px] font-medium whitespace-nowrap text-white/65 max-tab:text-[12px]'

export default function RankingsView() {
  const { summary, summaryError } = useSummary()
  const roster = useRoster()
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

  function onSortSelect(e: ChangeEvent<HTMLSelectElement>) {
    const key = e.target.value as SortKey
    setSort({ key, dir: DEFAULT_DIR[key] })
  }

  const activeMobileFilters =
    Number(sortKey !== 'projected' || sortDir !== 'desc') + Number(isPastWeek) + Number(!hideOut) + Number(onlyRoster)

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
                  <div className={statLabel}>Avg miss</div>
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
                <strong>{leaders[0].name}</strong> leads the board at {points(leaders[0].projected)}
                <span className="max-tab:hidden">
                  , with {leaders[1].name} next at {points(leaders[1].projected)}
                </span>
                .
              </Fragment>
            ) : null}{' '}
            <span className="max-tab:hidden">Everyone on the field stands on their projected yard line.</span>
          </p>
        )}
      </StadiumHero>
      {!isPastWeek && !loading && leaders.length === 3 ? (
        <div className="mt-4 grid grid-cols-3 gap-3 max-tab:hidden" aria-label="Top projections">
          {leaders.map((row) => (
            <Link
              className="card card-interactive team-edge group flex flex-col gap-3 px-4 py-3.5 text-fg no-underline"
              key={row.player_id}
              to={`/players/${row.player_id}`}
              style={
                {
                  '--team': team(row.team)?.color || 'transparent',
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
      <FilterBar
        name="rankings"
        positions={positionTabs}
        position={position}
        onPosition={setPosition}
        search={search}
        onSearch={setSearch}
        changed={activeMobileFilters}
        selects={
          <>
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
          </>
        }
        toggles={
          <>
            {roster.length || onlyRoster ? (
              <Toggle
                id="rankings-my-team"
                label={`My team (${roster.length})`}
                checked={onlyRoster}
                onChange={setOnlyRoster}
              />
            ) : null}
            <Toggle id="rankings-hide-out" label="Hide players ruled out" checked={hideOut} onChange={setHideOut} />
          </>
        }
        count={!loading && !error && rows.length ? `${visible.length} of ${rows.length} players` : undefined}
      />
      {visible.length && !loading && !error && !summaryError ? (
        <>
          <ol className="player-cards" aria-label="Player projections">
            {shown.map((row, i) => (
              <PlayerCard
                key={row.player_id}
                row={row}
                place={i + 1}
                rank={positionRank.get(row.player_id)}
                bye={byeFlag(row.bye_week, current.week)}
                isPastWeek={isPastWeek}
                showRange={hasRanges}
                showActual={showActual}
              />
            ))}
          </ol>
          {remaining > 0 ? (
            <div className="mt-5 flex justify-center">
              <button className="pill" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>
                Show {Math.min(PAGE_SIZE, remaining)} more{' '}
                <span className="font-semibold text-muted">· {remaining} left</span>
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="card mt-3 overflow-hidden">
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
          ) : (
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
          )}
        </div>
      )}
    </section>
  )
}
