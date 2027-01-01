import { type CSSProperties, Fragment, useEffect, useState } from 'react'
import clsx from 'clsx'
import { Link, useSearchParams } from 'react-router'
import { api, type PlayerDetail, type PredictionRow } from '../lib/api'
import { consistencyInfo, rangeBar } from '../lib/consistency'
import { byeFlag, injuryClass, injuryShort, points, SCORING_NAMES } from '../lib/format'
import { usePredictions, useShareLink, useUrlSync, useWeek } from '../lib/hooks'
import {
  MAX_PICKS,
  parsePicks,
  pickStatus,
  type PickStatus,
  recentGames,
  recommend,
  sampleMatchups,
} from '../lib/startSit'
import { useScoring } from '../lib/store'
import { team, useSummary } from '../lib/summary'
import PageHero from '../components/PageHero'
import PlayerAvatar from '../components/PlayerAvatar'
import PlayerPicker from '../components/PlayerPicker'
import PosChip from '../components/PosChip'
import ScoringSelect from '../components/ScoringSelect'
import StadiumHero from '../components/StadiumHero'
import StateMessage from '../components/StateMessage'
import TeamLogo from '../components/TeamLogo'

const statLabel = 'text-[13px] font-medium text-muted'
const badge = 'rounded-full px-2.5 py-[3px] text-[13px] font-bold'
const BADGES = {
  start: ['Start', 'bg-accent text-on-accent'],
  sit: ['Sit', 'bg-surface-3 text-muted'],
  out: ['Out', 'inj-out'],
  idle: ['No game', 'bg-surface-3 text-muted'],
} as const

/** Season averages and recent games for each pick, from their player pages. */
function useDetails(ids: string[], scoring: string) {
  const [details, setDetails] = useState<Record<string, PlayerDetail>>({})
  const missing = ids.filter((id) => details[id]?.scoring !== scoring).join(',')
  useEffect(() => {
    let live = true
    for (const id of missing ? missing.split(',') : []) {
      api
        .player(id, scoring as PlayerDetail['scoring'])
        .then((detail) => live && setDetails((all) => ({ ...all, [id]: detail })))
        .catch(() => {
          /* the card works without them */
        })
    }
    return () => {
      live = false
    }
  }, [missing, scoring])
  return details
}

export default function StartSitView() {
  const { summary, summaryError } = useSummary()
  const scoring = useScoring()
  const { copied, share } = useShareLink()

  // Picks and week live in the URL (?p=id1,id2&week=2026-9) so a comparison can be shared.
  const [params] = useSearchParams()
  const [picks, setPicks] = useState(() => parsePicks(params.get('p')))
  const [openRanges, setOpenRanges] = useState<string[]>([])
  const current = useWeek(params.get('week') ?? '')
  const { selectedWeek, setSelectedWeek, isPastWeek, weekOptions, targetKey } = current
  const { rows, loading, error } = usePredictions(current, scoring)
  const details = useDetails(picks, scoring)
  const byId = new Map(rows.map((r) => [r.player_id, r]))

  // Score ranges share one axis (0 to the highest ceiling picked) so open ranges compare at a glance.
  const rangeScale = Math.max(1, ...picks.map((id) => byId.get(id)?.ceiling ?? 0))

  function toggleRange(id: string) {
    setOpenRanges(openRanges.includes(id) ? openRanges.filter((p) => p !== id) : [...openRanges, id])
  }

  /** The consistency label and range bar for a projection, or null when it has no range. */
  function spread(row: PredictionRow | null) {
    const info = row ? consistencyInfo(row) : null
    if (!row || !info) return null
    const floor = row.floor ?? 0
    const ceiling = row.ceiling ?? 0
    return { info, floor, ceiling, bar: rangeBar(floor, row.projected, ceiling, rangeScale) }
  }

  // Each pick with this week's projection, or with only the player's details when they have no game.
  const cards = picks.map((id) => {
    const row = byId.get(id) ?? null
    const detail = details[id] ?? null
    return {
      id,
      row,
      detail,
      name: row?.name ?? detail?.name ?? 'Loading…',
      bye: row ? byeFlag(row.bye_week, current.week) : null,
      spread: spread(row),
      recent: detail && detail.season === current.season ? recentGames(detail.weeks, current.week) : [],
    }
  })
  const rangeCardIds = cards.filter((c) => c.spread).map((c) => c.id)
  const allRangesOpen = rangeCardIds.length > 0 && rangeCardIds.every((id) => openRanges.includes(id))
  const toggleAllRanges = () => setOpenRanges(allRangesOpen ? [] : rangeCardIds)

  const examples = sampleMatchups(rows)
  const playing = cards.flatMap((c) => (c.row ? [c.row] : []))
  const notPlaying = cards.filter((c) => !c.row && !loading)
  const verdict = recommend(playing)
  const runnerUp = verdict.sit.find((r) => r.injury_status !== 'Out') ?? null
  const maxProjection = Math.max(1, ...playing.map((r) => r.projected))
  const topScorer = isPastWeek
    ? (playing.filter((r) => r.actual !== null).sort((a, b) => (b.actual ?? 0) - (a.actual ?? 0))[0] ?? null)
    : null

  const status = (id: string): PickStatus => pickStatus(byId.get(id), verdict, picks.length)

  /** The card's badge, or null when there is nothing to say yet (one player picked). */
  function badgeFor(id: string) {
    const s = status(id)
    return s === 'none' ? null : BADGES[s]
  }

  const query: Record<string, string> = {}
  if (picks.length) query.p = picks.join(',')
  if (selectedWeek && selectedWeek !== targetKey) query.week = selectedWeek
  useUrlSync(query, !!summary)

  function add(row: PredictionRow) {
    if (picks.length < MAX_PICKS && !picks.includes(row.player_id)) setPicks([...picks, row.player_id])
  }

  function remove(id: string) {
    setPicks(picks.filter((p) => p !== id))
  }

  return (
    <section>
      {playing.length ? (
        <StadiumHero title="Start or sit" players={[...playing].sort((a, b) => b.projected - a.projected)} mode="duel">
          Week {current.week}, {SCORING_NAMES[scoring]} scoring.{' '}
          <span className="max-tab:hidden">The closer a player stands, the more points we project.</span>
        </StadiumHero>
      ) : (
        <PageHero
          eyebrow={
            current.week
              ? `Week ${current.week} · ${SCORING_NAMES[scoring]} scoring`
              : `${SCORING_NAMES[scoring]} scoring`
          }
          title={
            <>
              Start <span>or</span> sit
            </>
          }
        >
          <p>
            Pick up to {MAX_PICKS} players and see their projections side by side, with the one the model would start.
          </p>
        </PageHero>
      )}
      <div className="mt-4 mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <ScoringSelect id="start-sit-scoring" />
        {weekOptions.length > 1 ? (
          <select
            className="control control-select max-tab:flex-1"
            id="start-sit-week"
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
        {rangeCardIds.length ? (
          <button
            className={clsx('pill', { 'pill-on': allRangesOpen })}
            id="start-sit-ranges-toggle"
            type="button"
            onClick={toggleAllRanges}
          >
            {allRangesOpen ? 'Hide ranges' : 'Show all ranges'}
          </button>
        ) : null}
        {picks.length ? (
          <button className="pill inline-flex items-center gap-1.5" id="start-sit-share" type="button" onClick={share}>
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
        {picks.length ? (
          <button className="pill" id="start-sit-clear" type="button" onClick={() => setPicks([])}>
            Clear all
          </button>
        ) : null}
      </div>
      {error || summaryError ? (
        <div className="card">
          <StateMessage kind="error" title="Couldn't load projections">
            <span>{error || summaryError}</span>
          </StateMessage>
        </div>
      ) : loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading projections">
          <div className="card grid gap-2.5 px-6 py-5 max-tab:px-4 max-tab:py-4">
            <span className="skeleton h-3 w-24" />
            <span className="skeleton h-8 w-56 max-w-full" />
            <span className="skeleton h-3.5 w-72 max-w-full" />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
            {Array.from({ length: 2 }, (_, k) => k + 1).map((n) => (
              <div className="card flex flex-col gap-3.5 p-5" key={n}>
                <div className="flex items-center gap-3">
                  <span className="skeleton size-[52px] shrink-0 rounded-full!" />
                  <span className="grid flex-1 gap-2">
                    <span className="skeleton h-4 w-32" />
                    <span className="skeleton h-3 w-20" />
                  </span>
                </div>
                <span className="skeleton h-3.5 w-28" />
                <span className="skeleton h-10 w-24" />
                <span className="skeleton h-1.5 w-4/5" />
                <div className="mt-2 grid grid-cols-2 gap-3 border-t border-line pt-3.5">
                  <span className="skeleton h-8 w-full" />
                  <span className="skeleton h-8 w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Fragment>
          {/* The verdict */}
          <div
            className={clsx(
              'mb-4 px-6 py-5 max-tab:px-4 max-tab:py-4',
              picks.length >= 2 && verdict.start ? 'verdict-card' : 'card',
            )}
            aria-live="polite"
          >
            {picks.length >= 2 && verdict.start ? (
              <Fragment>
                <div className={statLabel}>
                  {verdict.confidence === 'toss-up' ? 'Toss-up, slight edge to' : 'Start'}
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <PlayerAvatar
                    src={verdict.start.headshot_url}
                    name={verdict.start.name}
                    teamAbbr={verdict.start.team}
                    size={44}
                  />
                  <div className="font-display text-[32px] leading-none font-bold max-tab:text-[26px]">
                    {verdict.start.name}
                  </div>
                </div>
                <p className="mt-2.5 mb-0 text-[14.5px] text-muted">
                  {runnerUp && verdict.margin !== null ? (
                    <Fragment>
                      Projected {points(verdict.margin)} pts more than {runnerUp.name}
                      {verdict.confidence === 'clear' ? (
                        <Fragment>.</Fragment>
                      ) : verdict.confidence === 'lean' ? (
                        <Fragment>, a lean rather than a lock.</Fragment>
                      ) : (
                        <Fragment>, close enough to go with your gut.</Fragment>
                      )}
                    </Fragment>
                  ) : (
                    <Fragment>The only player you picked who is playing.</Fragment>
                  )}
                  {verdict.out.map((row) => (
                    <Fragment key={row.player_id}>{row.name} is ruled out.</Fragment>
                  ))}
                  {notPlaying.map((card) => (
                    <Fragment key={card.id}>{card.name} has no game this week.</Fragment>
                  ))}
                </p>
                {topScorer ? (
                  <p className="mt-1.5 mb-0 text-[14.5px] font-semibold">
                    In the end, {topScorer.name} scored the most: {points(topScorer.actual ?? 0)} pts.
                  </p>
                ) : null}
              </Fragment>
            ) : picks.length >= 2 && !verdict.start ? (
              <Fragment>
                <div className="font-bold">None of these players is playing this week.</div>
              </Fragment>
            ) : (
              <Fragment>
                <div className="font-bold">
                  {picks.length ? 'Add one more player to compare.' : 'Pick two players to compare.'}
                </div>
                <p className="mt-1 mb-0 text-[14px] text-muted">
                  Search by name or team, like "Purdy" or "DET". You can compare up to {MAX_PICKS}.
                </p>
                {!picks.length && examples.length ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-muted">Try an example:</span>
                    {examples.map((ex) => (
                      <button
                        className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[12.5px] font-semibold text-fg transition-[color,border-color,transform] duration-150 hover:border-accent/50 hover:text-accent active:scale-[0.98]"
                        key={ex.label}
                        type="button"
                        onClick={() => setPicks(ex.ids)}
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </Fragment>
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
            {cards.map((card) => (
              <article
                className={clsx(
                  'card team-edge card-interactive flex flex-col overflow-hidden',
                  status(card.id) === 'start'
                    ? 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent-soft)_38%,var(--surface)),var(--surface)_45%)]! shadow-card-hover!'
                    : '',
                )}
                key={card.id}
                style={
                  {
                    '--team': team(card.row?.team ?? card.detail?.team ?? '')?.color || 'var(--border)',
                  } as CSSProperties
                }
              >
                <div className="flex flex-1 flex-col px-5 pt-4 pb-5 max-tab:px-4">
                  <div className="flex items-center justify-between">
                    {badgeFor(card.id) ? (
                      <span className={clsx([badge, badgeFor(card.id)?.[1]])}>{badgeFor(card.id)?.[0]}</span>
                    ) : null}
                    <button
                      className="ml-auto grid size-8 place-items-center rounded-full text-[18px] text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                      type="button"
                      aria-label={`Remove ${card.name}`}
                      onClick={() => remove(card.id)}
                    >
                      ×
                    </button>
                  </div>
                  <Link className="mt-3 flex items-center gap-3 text-fg no-underline" to={`/players/${card.id}`}>
                    <PlayerAvatar
                      src={card.row?.headshot_url ?? card.detail?.headshot_url ?? ''}
                      name={card.name}
                      teamAbbr={card.row?.team ?? card.detail?.team ?? ''}
                      size={52}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-[17px] font-bold hover:text-accent">{card.name}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                        <PosChip pos={card.row?.position ?? card.detail?.position ?? ''} />{' '}
                        {card.row?.team ?? card.detail?.team}{' '}
                        {card.row?.injury_status ? (
                          <span
                            className={clsx(
                              'rounded-sm px-[5px] py-px text-[10.5px] font-extrabold tracking-[0.03em]',
                              injuryClass(card.row.injury_status),
                            )}
                            title={`${card.row.injury_status}${card.row.injury ? ` (${card.row.injury})` : ''}`}
                          >
                            {injuryShort(card.row.injury_status)}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                  {card.row ? (
                    <Fragment>
                      <div className="mt-4 flex items-center gap-2 text-[14px] font-semibold text-muted">
                        {card.row.is_home ? 'vs' : '@'} <TeamLogo abbr={card.row.opponent} size={22} />{' '}
                        {team(card.row.opponent)?.name ?? card.row.opponent}
                      </div>
                      {card.bye ? (
                        <div
                          className={clsx(
                            'mt-2 self-start rounded-sm px-[6px] py-px text-[11px] font-extrabold tracking-[0.03em]',
                            card.bye.soon ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-muted',
                          )}
                          title={card.bye.title}
                        >
                          {card.bye.label}
                        </div>
                      ) : null}
                      <div className={clsx(statLabel, 'mt-3')}>Projected</div>
                      <div className="font-display text-[44px] leading-none font-extrabold tracking-[-0.02em] tabular-nums">
                        {points(card.row.projected)}
                      </div>
                      <div
                        className="mt-2 h-1.5 rounded-xs bg-bar"
                        style={{ width: `${(card.row.projected / maxProjection) * 100}%` } as CSSProperties}
                      />
                      {card.spread ? (
                        <Fragment>
                          <button
                            className={clsx(
                              card.spread.info.tone,
                              'mt-3 inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[12.5px] font-bold tabular-nums transition-opacity hover:opacity-85',
                            )}
                            type="button"
                            aria-expanded={openRanges.includes(card.id)}
                            aria-controls={`range-${card.id}`}
                            title={card.spread.info.blurb}
                            onClick={() => toggleRange(card.id)}
                          >
                            <svg
                              className="size-3.5"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d={card.spread.info.icon} />
                            </svg>{' '}
                            {card.spread.info.label} · {points(card.spread.floor)}–{points(card.spread.ceiling)}{' '}
                            <svg
                              className={clsx(
                                'size-3 opacity-70 transition-transform',
                                openRanges.includes(card.id) ? 'rotate-180' : '',
                              )}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M6 9l6 6 6-6" />
                            </svg>
                          </button>
                          {openRanges.includes(card.id) ? (
                            <div className="mt-2 rounded-control bg-surface-2 px-3 py-2.5" id={`range-${card.id}`}>
                              <div className={statLabel}>Most weeks</div>
                              <div className="font-display text-[22px] leading-tight font-bold tabular-nums">
                                {points(card.spread.floor)} to {points(card.spread.ceiling)} pts
                              </div>
                              <div
                                className="relative mt-2 h-2 rounded-full bg-surface-3"
                                role="img"
                                aria-label={`Range ${points(card.spread.floor)} to ${points(card.spread.ceiling)}, projected ${points(card.row.projected)}`}
                              >
                                <div
                                  className="absolute inset-y-0 rounded-full bg-bar"
                                  style={
                                    {
                                      left: `${card.spread.bar.left}%`,
                                      width: `${card.spread.bar.width}%`,
                                    } as CSSProperties
                                  }
                                />
                                <div
                                  className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-fg"
                                  style={{ left: `${card.spread.bar.marker}%` } as CSSProperties}
                                />
                              </div>
                              <p className="mt-2 mb-0 text-[12.5px] leading-snug text-muted">
                                {card.spread.info.blurb} About 8 weeks in 10 land in this range; the line marks the
                                projection.
                              </p>
                            </div>
                          ) : null}
                        </Fragment>
                      ) : null}
                      {isPastWeek ? (
                        <div className="mt-3 text-[14px]">
                          <span className={statLabel}>Actual</span>
                          <span
                            className={clsx(
                              'ml-2 font-display text-[22px] font-bold tabular-nums',
                              card.row.actual === null
                                ? 'text-muted'
                                : card.row.actual >= card.row.projected
                                  ? 'text-good'
                                  : 'text-bad',
                            )}
                          >
                            {card.row.actual === null ? 'DNP' : points(card.row.actual)}
                          </span>
                        </div>
                      ) : null}
                    </Fragment>
                  ) : (
                    <p className="mt-4 mb-4 text-[14px] text-muted">No game this week, likely a bye or inactive.</p>
                  )}
                  <div className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3.5">
                    <div>
                      <div className={statLabel}>Last 3</div>
                      {card.recent.length ? (
                        <div className="mt-1 flex flex-wrap gap-1 tabular-nums">
                          {card.recent.map((g) => (
                            <span
                              className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[13px] font-semibold"
                              key={g.week}
                              title={`Week ${g.week}`}
                            >
                              {points(g.actual ?? 0)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1 text-[14px] text-muted">{card.detail ? 'No games yet' : '…'}</div>
                      )}
                    </div>
                    <div>
                      <div className={statLabel}>Season avg</div>
                      <div className="mt-1 text-[15px] font-bold tabular-nums">
                        {card.detail?.season_avg != null ? points(card.detail.season_avg) : '–'}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            ))}
            {picks.length < MAX_PICKS ? (
              <div className="flex min-h-[200px] flex-col justify-center gap-3 rounded-card border-2 border-dashed border-line px-5 py-6 max-tab:min-h-0">
                <div className="text-[14px] font-bold">{picks.length ? 'Add a player' : 'Pick a player'}</div>
                <PlayerPicker rows={rows} exclude={picks} onPick={add} />
              </div>
            ) : null}
          </div>
        </Fragment>
      )}
    </section>
  )
}
