import { type ChangeEvent, Fragment, useState } from 'react'
import clsx from 'clsx'
import { Link, useSearchParams } from 'react-router'
import { injuryClass, injuryShort, points, SCORING_NAMES, signedPoints } from '../lib/format'
import { useLoad, useShareLink, useUrlSync } from '../lib/hooks'
import { useScoring } from '../lib/store'
import {
  basisNote,
  fetchRestOfSeason,
  filterPlayersToWeeks,
  isPlayoffWeek,
  judgeTrade,
  MAX_PER_SIDE,
  parseSide,
  PLAYOFF_END,
  PLAYOFF_START,
  type RosPlayer,
  sampleTrades,
  weekByWeek,
} from '../lib/trade'
import PageHero from '../components/PageHero'
import PlayerAvatar from '../components/PlayerAvatar'
import PosChip from '../components/PosChip'
import ScoringSelect from '../components/ScoringSelect'
import StateMessage from '../components/StateMessage'
import TradeBalanceChart from '../components/TradeBalanceChart'
import TradePicker from '../components/TradePicker'

type Side = 'give' | 'get'

const statLabel = 'text-[13px] font-medium text-muted'

export default function TradeView() {
  const scoring = useScoring()
  const { copied, share } = useShareLink()

  // Both sides, through-week, and playoffs preset live in the URL so a trade can be shared.
  const [params] = useSearchParams()
  const [give, setGive] = useState(() => parseSide(params.get('give')))
  const [get, setGet] = useState(() => parseSide(params.get('get'), give))
  const [through, setThrough] = useState<number | undefined>(Number(params.get('through')) || undefined)
  const [playoffsOnly, setPlayoffsOnly] = useState(params.get('playoffs') === '1')
  const picked = [...give, ...get]

  const poolKey = `${scoring}-${through ?? ''}`
  const { data: meta, loading, error } = useLoad(poolKey, () => fetchRestOfSeason({ scoring, through }))
  const pool = meta?.players ?? []
  // Week-by-week games are only fetched for the players in the trade. Totals from the pool still work
  // if this fails; the week table just waits for the next change.
  const { data: detailed } = useLoad(picked.length ? `${poolKey}-${[...picked].sort().join(',')}` : null, () =>
    fetchRestOfSeason({ scoring, through, ids: picked }).then((data) => ({ poolKey, players: data.players })),
  )

  const byId = new Map(pool.map((p) => [p.player_id, p]))
  if (detailed?.poolKey === poolKey) for (const p of detailed.players) byId.set(p.player_id, p)
  const rowsFor = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? [])
  const giveRows = rowsFor(give)
  const getRows = rowsFor(get)

  const canShowPlayoffs = (meta?.from_week ?? 99) <= PLAYOFF_END && (meta?.last_week ?? 0) >= PLAYOFF_START
  const activePlayoffs = playoffsOnly && canShowPlayoffs
  const inPlay = (rows: RosPlayer[]) => (activePlayoffs ? filterPlayersToWeeks(rows, PLAYOFF_START, PLAYOFF_END) : rows)
  const activeGiveRows = inPlay(giveRows)
  const activeGetRows = inPlay(getRows)
  const ready = activeGiveRows.length > 0 && activeGetRows.length > 0
  const verdict = judgeTrade(activeGiveRows, activeGetRows)

  const weeks =
    ready && meta?.from_week && meta.through_week && [...giveRows, ...getRows].every((p) => p.games)
      ? weekByWeek(giveRows, getRows, meta.from_week, meta.through_week).filter(
          (w) => !activePlayoffs || isPlayoffWeek(w.week),
        )
      : []
  const firstWeek = meta?.from_week
  const throughOptions =
    firstWeek && meta?.last_week ? Array.from({ length: meta.last_week - firstWeek + 1 }, (_, i) => firstWeek + i) : []
  const examples = sampleTrades(pool)

  function togglePlayoffsOnly() {
    setPlayoffsOnly(!playoffsOnly)
    if (!playoffsOnly && through && meta?.last_week && through < Math.min(PLAYOFF_END, meta.last_week)) {
      setThrough(undefined)
    }
  }

  function onThroughChange(e: ChangeEvent<HTMLSelectElement>) {
    setPlayoffsOnly(false)
    setThrough(Number(e.target.value))
  }

  const query: Record<string, string> = {}
  if (give.length) query.give = give.join(',')
  if (get.length) query.get = get.join(',')
  if (through && through !== meta?.last_week) query.through = String(through)
  if (playoffsOnly) query.playoffs = '1'
  useUrlSync(query)

  function add(side: Side, p: RosPlayer) {
    const [list, setList] = side === 'give' ? [give, setGive] : [get, setGet]
    if (list.length < MAX_PER_SIDE && !picked.includes(p.player_id)) setList([...list, p.player_id])
  }

  function remove(side: Side, id: string) {
    const [list, setList] = side === 'give' ? [give, setGive] : [get, setGet]
    setList(list.filter((p) => p !== id))
  }

  function swap() {
    setGive(get)
    setGet(give)
  }

  const sides = [
    { key: 'give' as Side, title: 'You give', rows: activeGiveRows, total: verdict.giveTotal },
    { key: 'get' as Side, title: 'You get', rows: activeGetRows, total: verdict.getTotal },
  ]

  const headline = (() => {
    const v = verdict
    if (v.outcome === 'even') return 'Even trade'
    if (v.outcome === 'gain') return v.lean === 'clear' ? 'You win this trade' : 'Slight edge to you'
    return v.lean === 'clear' ? 'You lose this trade' : 'Slight edge to them'
  })()

  const heroEyebrow = (() => {
    const m = meta
    if (!m?.from_week) return `${SCORING_NAMES[scoring]} scoring`
    if (activePlayoffs) {
      const start = Math.max(m.from_week, PLAYOFF_START)
      const end = Math.min(m.through_week ?? PLAYOFF_END, PLAYOFF_END)
      return `Weeks ${start}–${end} (Playoffs) · ${SCORING_NAMES[scoring]} scoring`
    }
    return `Weeks ${m.from_week}–${m.through_week} · ${SCORING_NAMES[scoring]} scoring`
  })()

  return (
    <section>
      <PageHero
        eyebrow={heroEyebrow}
        title={
          <>
            Trade <span>analyzer</span>
          </>
        }
      >
        <p>
          Put the players you'd give up on one side and the ones you'd get on the other.{' '}
          <span className="max-tab:hidden">
            Each player's projected points for the rest of the season count their remaining games, opponents and bye
            weeks.
          </span>
        </p>
      </PageHero>
      <div className="mt-4 mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
        {throughOptions.length > 1 ? (
          <label className="flex items-center gap-2 text-[14px] font-semibold text-muted" htmlFor="trade-through">
            Through{' '}
            <select
              className="control control-select"
              id="trade-through"
              value={meta?.through_week ?? undefined}
              aria-label="Count games through week"
              onChange={onThroughChange}
            >
              {throughOptions.map((w) => (
                <option key={w} value={w}>
                  Week {w}
                  {w === meta?.last_week ? ' (season end)' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {canShowPlayoffs ? (
          <button
            className={clsx('pill', { 'pill-on': activePlayoffs })}
            id="trade-playoffs-toggle"
            type="button"
            aria-pressed={activePlayoffs}
            onClick={togglePlayoffsOnly}
          >
            Playoffs only (Wks {PLAYOFF_START}–{PLAYOFF_END})
          </button>
        ) : null}
        {picked.length ? (
          <button className="pill" id="trade-swap" type="button" onClick={swap}>
            Swap sides
          </button>
        ) : null}
        {picked.length ? (
          <button className="pill inline-flex items-center gap-1.5" id="trade-share" type="button" onClick={share}>
            {copied ? (
              <svg
                className="size-3.5 text-good"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg
                className="size-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            )}{' '}
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        ) : null}
        {picked.length ? (
          <button
            className="pill"
            id="trade-clear"
            type="button"
            onClick={() => {
              setGive([])
              setGet([])
            }}
          >
            Clear all
          </button>
        ) : null}
        <ScoringSelect id="trade-scoring" />
      </div>
      {error ? (
        <div className="card">
          <StateMessage kind="error" title="Couldn't load projections">
            <span>{error}</span>
          </StateMessage>
        </div>
      ) : loading && !pool.length ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading rest-of-season projections">
          <div className="card grid gap-2.5 px-6 py-5 max-tab:px-4 max-tab:py-4">
            <span className="skeleton h-3 w-28" />
            <span className="skeleton h-9 w-48" />
            <span className="skeleton h-3.5 w-72 max-w-full" />
          </div>
          <div className="grid grid-cols-2 gap-4 max-tab:grid-cols-1">
            {Array.from({ length: 2 }, (_, k) => k + 1).map((n) => (
              <div className="card" key={n}>
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <span className="skeleton h-5 w-24" />
                  <span className="skeleton h-5 w-16" />
                </div>
                <div className="px-5 py-4">
                  <span className="skeleton h-9 w-full rounded-control!" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : !meta?.from_week ? (
        <div className="card">
          <StateMessage kind="empty" icon="calendar" title="No games left">
            <span>The season is over, so there is nothing left to project.</span>
          </StateMessage>
        </div>
      ) : (
        <Fragment>
          {/* The verdict */}
          <div
            className={clsx(
              'mb-4 px-6 py-5 max-tab:px-4 max-tab:py-4',
              ready
                ? [
                    'verdict-card',
                    verdict.outcome === 'gain' ? 'verdict-good' : verdict.outcome === 'lose' ? 'verdict-bad' : '',
                  ]
                : 'card',
            )}
            aria-live="polite"
          >
            {ready ? (
              <Fragment>
                <div className={statLabel}>{headline}</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                  <div
                    className={clsx(
                      'font-display text-[40px] leading-none font-extrabold tracking-[-0.02em] tabular-nums max-tab:text-[32px]',
                      verdict.outcome === 'gain' ? 'text-good' : verdict.outcome === 'lose' ? 'text-bad' : '',
                    )}
                  >
                    {signedPoints(verdict.net)} pts
                  </div>
                  <div className="text-[14.5px] text-muted">
                    {activePlayoffs
                      ? `during fantasy playoffs (Weeks ${PLAYOFF_START}–${PLAYOFF_END})`
                      : 'for the rest of the season'}
                  </div>
                </div>
                <p className="mt-2.5 mb-0 text-[14.5px] text-muted">
                  You'd get {points(verdict.getTotal)} projected points and give up {points(verdict.giveTotal)}
                  {verdict.outcome === 'even' ? (
                    <Fragment>, close enough that fit and depth should decide it.</Fragment>
                  ) : (
                    <Fragment>.</Fragment>
                  )}
                  {activeGetRows.length !== activeGiveRows.length ? (
                    <Fragment>
                      It's {activeGetRows.length} for {activeGiveRows.length}, so the side with more players only gets
                      their points if they'd make the starting lineup, and someone needs a roster spot.
                    </Fragment>
                  ) : null}
                </p>
              </Fragment>
            ) : (
              <Fragment>
                <div className="font-bold">
                  {picked.length ? 'Add a player to the other side.' : 'Add players to both sides to compare.'}
                </div>
                <p className="mt-1 mb-0 text-[14px] text-muted">
                  Search by name or team, like "Bijan" or "DET". Up to {MAX_PER_SIDE} players a side.
                </p>
                {!picked.length && examples.length ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-muted">Try an example:</span>
                    {examples.map((ex) => (
                      <button
                        className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[12.5px] font-semibold text-fg transition-[color,border-color,transform] duration-150 hover:border-accent/50 hover:text-accent active:scale-[0.98]"
                        key={ex.label}
                        type="button"
                        onClick={() => {
                          setGive(ex.give)
                          setGet(ex.get)
                        }}
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </Fragment>
            )}
          </div>
          {/* The two sides */}
          <div className="grid grid-cols-2 gap-4 max-tab:grid-cols-1">
            {sides.map((side) => (
              <div className="card flex flex-col" key={side.key}>
                <div className="flex items-baseline justify-between border-b border-line px-5 py-3.5 max-tab:px-4">
                  <h2 className="m-0 font-display text-[20px] font-bold">{side.title}</h2>
                  {side.rows.length ? (
                    <div className="font-display text-[22px] font-bold tabular-nums">
                      {points(side.total)} <span className="text-[13px] font-semibold text-muted">pts</span>
                    </div>
                  ) : null}
                </div>
                <ul className="m-0 list-none p-0">
                  {side.rows.map((p) => (
                    <li
                      className="flex items-start gap-3 border-b border-line/70 px-5 py-3 max-tab:px-4"
                      key={p.player_id}
                    >
                      <PlayerAvatar src={p.headshot_url} name={p.name} teamAbbr={p.team} size={40} />
                      <div className="min-w-0 flex-1">
                        <Link
                          className="block truncate text-[15px] font-bold text-fg no-underline hover:text-accent"
                          to={`/players/${p.player_id}`}
                        >
                          {p.name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                          <PosChip pos={p.position} /> {p.team || 'FA'}{' '}
                          {p.injury_status ? (
                            <span
                              className={clsx(
                                'rounded-sm px-[5px] py-px text-[10.5px] font-extrabold tracking-[0.03em]',
                                injuryClass(p.injury_status),
                              )}
                            >
                              {injuryShort(p.injury_status)}
                            </span>
                          ) : null}
                          {p.bye_week ? (
                            <span className="rounded-sm bg-surface-2 px-[6px] py-px text-[10.5px] font-extrabold tracking-[0.03em]">
                              Bye wk {p.bye_week}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 text-[12.5px] text-muted">
                          {p.games_left} game
                          {p.games_left === 1 ? '' : 's'} left · {points(p.per_game)} per game
                        </div>
                        {basisNote(p) ? (
                          <div className="mt-0.5 text-[12px] text-muted italic">{basisNote(p)}</div>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <div className="font-display text-[24px] leading-none font-extrabold tabular-nums">
                          {points(p.total)}
                        </div>
                        <button
                          className="mt-1 text-[12px] font-semibold text-muted hover:text-fg"
                          type="button"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => remove(side.key, p.player_id)}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto px-5 py-4 max-tab:px-4">
                  {side.rows.length < MAX_PER_SIDE ? (
                    <TradePicker
                      pool={pool}
                      exclude={picked}
                      placeholder={side.key === 'give' ? 'Add a player you give' : 'Add a player you get'}
                      onPick={(p) => add(side.key, p)}
                    />
                  ) : (
                    <div className="text-[13px] text-muted">That's the most for one side.</div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* Week-by-week balance chart */}
          {weeks.length ? (
            <div className="card mt-4 px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
              <h2 className="section-title">Weekly trade balance</h2>
              <TradeBalanceChart weeks={weeks} />
            </div>
          ) : null}
          {/* Week by week */}
          {weeks.length ? (
            <div className="card mt-4 overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Week</th>
                    <th className="text-right">You give</th>
                    <th className="text-right">You get</th>
                    <th className="text-right">Difference</th>
                    <th>No game</th>
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => (
                    <tr className={clsx(isPlayoffWeek(w.week) ? 'bg-accent-soft/35' : '')} key={w.week}>
                      <td className="font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          {w.week}{' '}
                          {isPlayoffWeek(w.week) ? (
                            <span className="rounded-sm bg-accent-soft px-1.5 py-px text-[12px] font-semibold text-accent">
                              Playoffs
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="text-right">{points(w.give)}</td>
                      <td className="text-right">{points(w.get)}</td>
                      <td
                        className={clsx(
                          'text-right font-bold',
                          w.get - w.give > 0.05 ? 'text-good' : w.get - w.give < -0.05 ? 'text-bad' : 'text-muted',
                        )}
                      >
                        {signedPoints(w.get - w.give)}
                      </td>
                      <td className="text-[13px] text-muted">{[...w.giveIdle, ...w.getIdle].join(', ') || '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="mt-4 mb-0 text-[13px] leading-[1.6] text-muted">
            How it works: each player starts from the model's projection for the upcoming week, then every remaining
            game is adjusted for how many points that opponent has allowed to the position this season. Bye weeks add
            nothing. A player ruled out this week scores 0 for it. Later weeks are estimates, so treat a gap of a few
            points as a coin flip.
          </p>
        </Fragment>
      )}
    </section>
  )
}
