import { type CSSProperties, Fragment, useState } from 'react'
import clsx from 'clsx'
import { Link, useSearchParams } from 'react-router'
import { injuryClass, injuryShort, points, SCORING_NAMES, signedPoints } from '../lib/format'
import { useLoad, useUrlSync } from '../lib/hooks'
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
import {
  fetchWaivers,
  filterWaivers,
  pct,
  pctChange,
  sortWaivers,
  STARTER_RANK,
  WAIVER_POSITIONS,
  WAIVER_SORT_KEYS,
  whyFlagged,
  type WaiverRow,
  type WaiverSortKey,
} from '../lib/waivers'
import PageHero from '../components/PageHero'
import PlayerAvatar from '../components/PlayerAvatar'
import PosChip from '../components/PosChip'
import StateMessage from '../components/StateMessage'

const ALLOWED_POSITIONS = ['ALL', ...WAIVER_POSITIONS, 'FLEX']
const starterNote = Object.entries(STARTER_RANK)
  .map(([pos, rank]) => `${pos}${rank}`)
  .join(', ')

function historyTitle(h: WaiverRow['history'][number]): string {
  const parts: string[] = []
  if (h.snap_share !== null) parts.push(`${pct(h.snap_share)} of snaps`)
  if (h.target_share !== null) parts.push(`${pct(h.target_share)} of targets`)
  return `Week ${h.week}: ${parts.join(', ') || 'no usage data'}`
}

function barHeight(h: WaiverRow['history'][number]): string {
  const share = h.snap_share ?? h.target_share ?? 0
  return `${Math.max(8, Math.round(share * 100))}%`
}

const meta2 = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted'
const shareValue = 'font-display text-[20px] leading-none font-bold tabular-nums'
const projection = 'font-display text-[24px] leading-none font-extrabold tabular-nums max-tab:text-[20px]'

export default function WaiverWireView() {
  const { summaryError } = useSummary()
  useRoster()
  const compareList = useCompareList()
  const scoring = useScoring()

  // Position, search and sort live in the URL (?pos=WR&q=det&sort=snaps) so refresh and Back keep them.
  const [params] = useSearchParams()
  const [position, setPosition] = useState(() => {
    const pos = (params.get('pos') ?? '').toUpperCase()
    return ALLOWED_POSITIONS.includes(pos) ? pos : 'ALL'
  })
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [sortBy, setSortBy] = useState<WaiverSortKey>(() => {
    const sort = params.get('sort') as WaiverSortKey
    return WAIVER_SORT_KEYS.includes(sort) ? sort : 'trend'
  })
  const [hideStarters, setHideStarters] = useState(true)
  const [hideOut, setHideOut] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { data, loading, error } = useLoad(`waivers-${scoring}`, () => fetchWaivers({ scoring }))
  const rows = data?.results ?? []
  const meta = { season: data?.season ?? null, week: data?.week ?? null, through: data?.through_week ?? null }

  const activeMobileFilters = Number(sortBy !== 'trend') + Number(!hideStarters) + Number(!hideOut)
  const filtered = filterWaivers(rows, {
    position,
    hideStarters,
    hideOut,
    search,
    teamNickname: (abbr) => team(abbr)?.nickname,
  })
  const visible = sortWaivers(filtered, sortBy)
  const hiddenCount = rows.length - visible.length

  function clearFilters() {
    setSearch('')
    setPosition('ALL')
  }

  const query: Record<string, string> = {}
  if (position !== 'ALL') query.pos = position
  if (search.trim()) query.q = search.trim()
  if (sortBy !== 'trend') query.sort = sortBy
  useUrlSync(query)

  return (
    <section>
      <PageHero
        eyebrow={meta.season ? `${meta.season} season · ${SCORING_NAMES[scoring]} scoring` : 'Waiver wire'}
        title={
          <>
            Rising <span>usage</span>
          </>
        }
      >
        <p>
          Players whose share of snaps or targets has jumped over their last three games compared with earlier in the
          season. Usage tends to climb a week or two before the points do, which is the time to put in a claim.
        </p>
        {meta.through ? (
          <p className="mt-2 text-[13.5px]">
            Through Week {meta.through}, with Week {meta.week} projections.
          </p>
        ) : null}
      </PageHero>
      <div className="sticky top-(--toolbar-top) z-10 transition-[top] duration-300 ease-snap -mx-2 mt-4 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-bg/88 px-2 py-2.5 backdrop-blur-md max-tab:gap-y-2 max-tab:py-2">
        <div
          className="inline-flex flex-wrap gap-1.5 max-tab:max-w-full max-tab:flex-nowrap max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
          role="tablist"
          aria-label="Position"
        >
          {['ALL', ...WAIVER_POSITIONS, 'FLEX'].map((pos) => (
            <button
              className={clsx('pill', { 'pill-on': position === pos })}
              key={pos}
              type="button"
              role="tab"
              aria-selected={position === pos}
              onClick={() => setPosition(pos)}
            >
              {pos === 'ALL' ? 'All' : pos}
            </button>
          ))}
        </div>
        <div className="contents max-tab:order-first max-tab:flex max-tab:basis-full max-tab:items-center max-tab:gap-2">
          <input
            className="control control-search max-w-[260px] min-w-[160px] flex-1 max-tab:max-w-none max-tab:min-w-0"
            id="waivers-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            type="search"
            placeholder="Search players or teams"
            aria-label="Search waiver wire"
          />
          <button
            className={clsx(
              'hidden h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-[13px] font-bold transition-colors max-tab:inline-flex',
              filtersOpen || activeMobileFilters
                ? 'border-accent/50 bg-accent-soft text-accent'
                : 'border-line bg-surface text-muted hover:text-fg',
            )}
            id="waivers-filters-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="waivers-more-filters"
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
          id="waivers-more-filters"
        >
          <select
            className="control control-select max-tab:flex-1"
            id="waivers-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as WaiverSortKey)}
            aria-label="Sort waivers by"
          >
            <option value="trend">Sort: Overall trend</option>
            <option value="snaps">Sort: Biggest snap jump</option>
            <option value="targets">Sort: Biggest target jump</option>
            <option value="projected">Sort: Week projection</option>
          </select>
          <label
            className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
            htmlFor="waivers-hide-starters"
            title={`Hides players whose projection already ranks them ${starterNote} or better`}
          >
            <input
              className="m-0 size-4 cursor-pointer accent-accent"
              id="waivers-hide-starters"
              checked={hideStarters}
              onChange={(e) => setHideStarters(e.target.checked)}
              type="checkbox"
            />{' '}
            Hide likely starters
          </label>
          <label
            className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
            htmlFor="waivers-hide-out"
          >
            <input
              className="m-0 size-4 cursor-pointer accent-accent"
              id="waivers-hide-out"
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
          <StateMessage kind="error" title="Couldn't load the waiver wire">
            <span>{error || summaryError}</span>
          </StateMessage>
        ) : loading ? (
          <div className="py-2" aria-busy="true" aria-label="Looking for rising players">
            {Array.from({ length: 8 }, (_, k) => k + 1).map((n) => (
              <div
                className="flex items-center gap-4 border-b border-line/70 px-5 py-3.5 last:border-b-0 max-tab:px-3"
                key={n}
              >
                <span className="skeleton size-[38px] shrink-0 rounded-full!" />
                <span className="grid flex-1 gap-[7px]">
                  <span
                    className="skeleton h-3 max-w-full"
                    style={{ width: `${155 - (n % 3) * 20}px` } as CSSProperties}
                  />
                  <span className="skeleton h-2.5 w-24" />
                  <span className="skeleton h-2.5 w-40" />
                </span>
                <span className="flex h-8 items-end gap-[3px] max-tab:hidden">
                  {Array.from({ length: 6 }, (_, k) => k + 1).map((b) => (
                    <span
                      className="skeleton w-[7px] rounded-t-[2px]!"
                      key={b}
                      style={{ height: `${30 + ((n + b) % 4) * 18}%` } as CSSProperties}
                    />
                  ))}
                </span>
                <span className="grid justify-items-end gap-1.5">
                  <span className="skeleton h-4 w-11" />
                  <span className="skeleton h-2.5 w-9" />
                </span>
                <span className="grid justify-items-end gap-1.5 max-tab:hidden">
                  <span className="skeleton h-4 w-11" />
                  <span className="skeleton h-2.5 w-9" />
                </span>
                <span className="skeleton h-[22px] w-[42px]" />
              </div>
            ))}
          </div>
        ) : !visible.length ? (
          <StateMessage
            icon={rows.length ? 'search' : 'trend'}
            title={rows.length ? 'No players match those filters' : 'No rising players yet'}
          >
            {rows.length ? (
              <span>
                {hiddenCount} flagged {hiddenCount === 1 ? 'player is' : 'players are'} hidden. Try another position or
                turn off a filter.
              </span>
            ) : (
              <span>Trends need at least five games this season, so the list fills in after the first few weeks.</span>
            )}
            {rows.length && (search || position !== 'ALL') ? (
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
                  <th>Player</th>
                  <th className="max-tab:hidden">Trend</th>
                  <th className="text-right">Snaps</th>
                  <th className="text-right max-tab:hidden">Targets</th>
                  <th className="text-right max-tab:hidden">Points, last 3</th>
                  <th className="text-right">Wk {meta.week}</th>
                  <th className="w-[72px] text-right max-tab:w-[62px]">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.player_id} style={{ '--team': team(row.team)?.color || 'transparent' } as CSSProperties}>
                    <td className="shadow-[inset_4px_0_0_var(--team)]">
                      <Link
                        className="group/player flex items-center gap-3 rounded-md text-fg no-underline focus-visible:outline-offset-4 max-tab:gap-[9px]"
                        to={`/players/${row.player_id}`}
                      >
                        <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={38} />
                        <span>
                          <span className="font-bold transition-colors duration-[120ms] group-hover/player:text-accent">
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
                          <span className={meta2}>
                            <PosChip pos={row.position} />
                            {row.position_rank ? (
                              <span
                                title={
                                  row.rank_from_week
                                    ? `No game this week; rank from the Week ${row.rank_from_week} projection`
                                    : undefined
                                }
                              >
                                {row.position}
                                {row.position_rank}
                                {row.rank_from_week ? <Fragment>· bye</Fragment> : null}
                              </span>
                            ) : null}
                            <span>· {row.team}</span>
                            {row.opponent ? (
                              <span>
                                · {row.is_home ? 'vs' : '@'} {row.opponent}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[12.5px] font-semibold text-accent">
                            {whyFlagged(row)}
                          </span>
                          {row.history.length || row.position !== 'QB' ? (
                            <span className="mt-1.5 hidden items-center gap-2 max-tab:flex">
                              {row.history.length ? (
                                <span className="flex h-5 items-end gap-[2px]" aria-hidden="true">
                                  {row.history.map((h, i) => (
                                    <span
                                      className={clsx(
                                        'w-[5px] rounded-t-[1px]',
                                        i >= row.history.length - row.games_recent ? 'bg-accent' : 'bg-surface-3',
                                      )}
                                      key={h.week}
                                      style={{ height: barHeight(h) } as CSSProperties}
                                    />
                                  ))}
                                </span>
                              ) : null}
                              {row.position !== 'QB' ? (
                                <span
                                  className={clsx(
                                    'rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                                    row.rising_targets ? 'text-good' : 'text-muted',
                                  )}
                                >
                                  Tgts {pct(row.target_share.recent)} ({pctChange(row.target_share.change)})
                                </span>
                              ) : null}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </td>
                    <td className="max-tab:hidden">
                      <div
                        className="flex h-9 items-end gap-[3px]"
                        role="img"
                        aria-label={`Weekly usage for ${row.name}`}
                      >
                        {row.history.map((h, i) => (
                          <span
                            className={clsx(
                              'w-[7px] rounded-t-[2px]',
                              i >= row.history.length - row.games_recent ? 'bg-accent' : 'bg-surface-3',
                            )}
                            key={h.week}
                            style={{ height: barHeight(h) } as CSSProperties}
                            title={historyTitle(h)}
                          />
                        ))}
                      </div>
                    </td>
                    <td className="text-right">
                      <div className={shareValue}>{pct(row.snap_share.recent)}</div>
                      <div
                        className={clsx(
                          'mt-1 text-[12px] font-semibold',
                          row.rising_snaps ? 'text-good' : 'text-muted',
                        )}
                      >
                        {pctChange(row.snap_share.change)}
                      </div>
                    </td>
                    <td className="text-right max-tab:hidden">
                      {row.position === 'QB' ? (
                        <Fragment>
                          <span className="text-muted">–</span>
                        </Fragment>
                      ) : (
                        <Fragment>
                          <div className={shareValue}>{pct(row.target_share.recent)}</div>
                          <div
                            className={clsx(
                              'mt-1 text-[12px] font-semibold',
                              row.rising_targets ? 'text-good' : 'text-muted',
                            )}
                          >
                            {pctChange(row.target_share.change)}
                          </div>
                        </Fragment>
                      )}
                    </td>
                    <td className="text-right max-tab:hidden">
                      <div className={shareValue}>{points(row.points_recent)}</div>
                      <div className="mt-1 text-[12px] font-semibold text-muted">
                        {signedPoints(row.points_recent - row.points_prior)} vs before
                      </div>
                    </td>
                    <td className={clsx('text-right', { 'opacity-45': row.injury_status === 'Out' })}>
                      {row.projected !== null ? (
                        <span className={projection}>{points(row.projected)}</span>
                      ) : (
                        <span className="text-muted" title="No game or no projection this week">
                          –
                        </span>
                      )}
                    </td>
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
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        This app doesn't see your league's rosters, so "Hide likely starters" hides anyone projected as a {starterNote}{' '}
        or better this week. Those players are almost always already taken.
      </p>
    </section>
  )
}
