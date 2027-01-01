import { type CSSProperties, useState } from 'react'
import { useSearchParams } from 'react-router'
import { SCORING_NAMES } from '../lib/format'
import { useLoad, useUrlSync } from '../lib/hooks'
import { useScoring } from '../lib/store'
import { team, useSummary } from '../lib/summary'
import {
  fetchWaivers,
  filterWaivers,
  sortWaivers,
  STARTER_RANK,
  WAIVER_POSITIONS,
  WAIVER_SORT_KEYS,
  type WaiverSortKey,
} from '../lib/waivers'
import FilterBar, { Toggle } from '../components/FilterBar'
import PageHero from '../components/PageHero'
import StateMessage from '../components/StateMessage'
import WaiverCard from '../components/WaiverCard'

const PAGE_SIZE = 25
const ALLOWED_POSITIONS = ['ALL', ...WAIVER_POSITIONS, 'FLEX']
const starterNote = Object.entries(STARTER_RANK)
  .map(([pos, rank]) => `${pos}${rank}`)
  .join(', ')

export default function WaiverWireView() {
  const { summaryError } = useSummary()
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

  // Start from the top of the list whenever the filters change.
  const filterKey = [position, search, sortBy, hideStarters, hideOut, scoring].join('|')
  const [more, setMore] = useState({ filterKey, limit: PAGE_SIZE })
  const limit = more.filterKey === filterKey ? more.limit : PAGE_SIZE
  const shown = visible.slice(0, limit)
  const remaining = visible.length - shown.length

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
          season.{' '}
          <span className="max-tab:hidden">
            Usage tends to climb a week or two before the points do, which is the time to put in a claim.
          </span>
        </p>
        {meta.through ? (
          <p className="mt-2 text-[13.5px]">
            Through Week {meta.through}, with Week {meta.week} projections.
          </p>
        ) : null}
      </PageHero>
      <div className="deck deck-controls">
        <FilterBar
          name="waivers"
          positions={['ALL', ...WAIVER_POSITIONS, 'FLEX']}
          position={position}
          onPosition={setPosition}
          search={search}
          onSearch={setSearch}
          changed={activeMobileFilters}
          selects={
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
          }
          toggles={
            <>
              <Toggle
                id="waivers-hide-starters"
                label="Hide likely starters"
                title={`Hides players whose projection already ranks them ${starterNote} or better`}
                checked={hideStarters}
                onChange={setHideStarters}
              />
              <Toggle id="waivers-hide-out" label="Hide players ruled out" checked={hideOut} onChange={setHideOut} />
            </>
          }
          count={!loading && !error && rows.length ? `${visible.length} of ${rows.length} players` : undefined}
        />
      </div>
      {visible.length && !loading && !error && !summaryError ? (
        <>
          <ol className="player-cards" aria-label="Rising players">
            {shown.map((row) => (
              <WaiverCard key={row.player_id} row={row} week={meta.week} />
            ))}
          </ol>
          {remaining > 0 ? (
            <div className="load-more">
              <button
                className="pill max-tab:w-full max-tab:justify-center"
                type="button"
                onClick={() => setMore({ filterKey, limit: limit + PAGE_SIZE })}
              >
                Load {Math.min(PAGE_SIZE, remaining)} more{' '}
                <span className="font-semibold text-muted">({remaining} left)</span>
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="player-panel">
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
          ) : (
            <StateMessage
              icon={rows.length ? 'search' : 'trend'}
              title={rows.length ? 'No players match those filters' : 'No rising players yet'}
            >
              {rows.length ? (
                <span>
                  {hiddenCount} flagged {hiddenCount === 1 ? 'player is' : 'players are'} hidden. Try another position
                  or turn off a filter.
                </span>
              ) : (
                <span>
                  Trends need at least five games this season, so the list fills in after the first few weeks.
                </span>
              )}
              {rows.length && (search || position !== 'ALL') ? (
                <button className="pill mt-2.5" type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </StateMessage>
          )}
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">
        This app doesn't see your league's rosters, so "Hide likely starters" hides anyone projected as a {starterNote}{' '}
        or better this week. Those players are almost always already taken.
      </p>
    </section>
  )
}
