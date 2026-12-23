import { Fragment, type CSSProperties } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router'
import { api, type AccuracyPick } from '../lib/api'
import { points, POSITION_NAMES, signedPoints } from '../lib/format'
import { useLoad } from '../lib/hooks'
import { useSummary } from '../lib/summary'
import PageHero from '../components/PageHero'
import PosChip from '../components/PosChip'
import StateMessage from '../components/StateMessage'
import StatTile from '../components/StatTile'

// Repeated class lists, kept here so the markup stays readable.
const section = 'card mt-[18px] px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]'
const meta = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted'
const pick =
  'group -mx-2.5 flex items-center justify-between gap-3 rounded-lg border-b border-line/70 p-2.5 text-fg no-underline transition-colors duration-[120ms] last:border-b-0 hover:bg-surface-2'
const pickName = 'group-hover:text-accent group-focus-visible:text-accent'
const barLabel = 'absolute left-[calc(100%+6px)] text-[11px] font-bold whitespace-nowrap text-muted'

function miss(p: AccuracyPick) {
  return signedPoints(p.actual - p.projected)
}

/** How much smaller our miss is than the baseline's, in percent. */
function edgeOver(m: { mae: number; baseline_mae: number | null } | null) {
  return m?.baseline_mae ? (1 - m.mae / m.baseline_mae) * 100 : null
}

export default function AccuracyView() {
  const { summary } = useSummary()
  const { data, error } = useLoad('accuracy', api.accuracy)
  const overall = data?.overall ?? null
  const edge = edgeOver(overall)
  const positionEdge = edgeOver
  // Weeks where our average miss beat the last-3-game baseline.
  const graded = (data?.weeks ?? []).filter((w) => w.baseline_mae != null && w.games > 0)
  const beatBaseline = { won: graded.filter((w) => w.mae < (w.baseline_mae ?? 0)).length, total: graded.length }
  const maxWeekMae = Math.max(1, ...(data?.weeks ?? []).flatMap((w) => [w.mae, w.baseline_mae ?? 0]))

  // The upcoming week can already have a few graded games (Thursday night), so it is marked as in progress.
  function inProgress(week: number) {
    return !!summary && summary.season === data?.season && summary.week === week
  }

  return (
    <section>
      <PageHero
        eyebrow={`${data?.season ?? ''} season · PPR`}
        title={
          <>
            The <span>scorecard</span>
          </>
        }
      >
        <p>
          {overall?.baseline_mae && beatBaseline.total ? (
            <Fragment>
              {beatBaseline.total} weeks in, the model has beaten the last-3-game baseline in{' '}
              <strong>
                {beatBaseline.won === beatBaseline.total ? 'every single week' : `${beatBaseline.won} of them`}
              </strong>
              , missing by {overall.mae.toFixed(2)} points on average against {overall.baseline_mae.toFixed(2)}.
            </Fragment>
          ) : null}{' '}
          Every projection we publish is saved, then graded against the real box score. No cherry-picking: this is how
          close the model has been, week by week.
        </p>
      </PageHero>
      {error ? (
        <div className="card mt-[18px]">
          <StateMessage kind="error" title="Couldn't load the scorecard">
            <span>{error}</span>
          </StateMessage>
        </div>
      ) : !data ? (
        <div className="mt-[18px] space-y-[18px]" aria-busy="true" aria-label="Loading the scorecard">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            {Array.from({ length: 3 }, (_, k) => k + 1).map((n) => (
              <div className="card grid gap-2.5 px-5 py-4" key={n}>
                <span className="skeleton h-3 w-28" />
                <span className="skeleton h-9 w-24" />
                <span className="skeleton h-3 w-40" />
              </div>
            ))}
          </div>
          <div className="card px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
            <span className="skeleton mb-5 h-5 w-36" />
            <div className="grid gap-3.5">
              {Array.from({ length: 6 }, (_, k) => k + 1).map((n) => (
                <div className="flex items-center gap-3" key={n}>
                  <span className="skeleton h-4 w-10 shrink-0" />
                  <span className="skeleton h-4" style={{ width: `${45 + ((n * 17) % 38)}%` } as CSSProperties} />
                  <span className="skeleton ml-auto h-3.5 w-32 max-tab:hidden" />
                </div>
              ))}
            </div>
          </div>
          <div className="card py-2">
            {Array.from({ length: 5 }, (_, k) => k + 1).map((n) => (
              <div className="flex items-center gap-4 border-b border-line/70 px-5 py-3 last:border-b-0" key={n}>
                <span className="skeleton h-5 w-12" />
                <span className="skeleton h-3.5 w-24 max-tab:hidden" />
                <span className="skeleton ml-auto h-4 w-12" />
                <span className="skeleton h-4 w-12" />
              </div>
            ))}
          </div>
        </div>
      ) : !overall ? (
        <div className="card mt-[18px]">
          <StateMessage icon="football" title="No graded games yet">
            <span>Check back after the first week of the season is played.</span>
          </StateMessage>
        </div>
      ) : (
        <Fragment>
          <div className="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            <StatTile label="Average miss" value={`±${overall.mae.toFixed(2)}`}>
              Fantasy points per player-game
            </StatTile>
            <StatTile label="Within 5 points" value={`${(overall.within_5 * 100).toFixed(0)}%`}>
              of {overall.games.toLocaleString()} graded games
            </StatTile>
            <StatTile
              label="Edge vs. recent average"
              value={edge !== null ? `${edge > 0 ? '+' : ''}${edge.toFixed(1)}%` : '–'}
              valueClass={edge !== null && edge > 0 ? 'text-good' : 'text-bad'}
            >
              Lower error than each player's last-3-game average (±
              {overall.baseline_mae?.toFixed(2)})
            </StatTile>
          </div>
          <div className={section}>
            <h2 className="section-title">Week by week</h2>
            <div className="grid gap-2.5">
              {data.weeks.map((w) => (
                <div
                  className="grid grid-cols-[48px_1fr_190px] items-center gap-3 rounded-lg px-1.5 py-1 transition-colors hover:bg-surface-2 max-tab:grid-cols-[40px_1fr]"
                  key={w.week}
                >
                  <Link
                    className="font-display text-[16px] leading-tight font-bold text-fg no-underline hover:text-accent"
                    to={`/?week=${data.season}-${w.week}`}
                    title={`See every Week ${w.week} projection with its check or cross`}
                  >
                    Wk {w.week}{' '}
                    {inProgress(w.week) ? (
                      <span className="block font-sans text-[10px] font-bold tracking-[0.06em] text-accent uppercase">
                        In progress
                      </span>
                    ) : null}
                  </Link>
                  <span className={clsx('grid gap-[3px]', { 'opacity-60': inProgress(w.week) })}>
                    <span
                      className="relative h-3.5 min-w-[2px] rounded-sm bg-bar transition-[width] duration-300"
                      style={{ width: `${(w.mae / maxWeekMae) * 82}%` } as CSSProperties}
                    >
                      <span className={clsx(barLabel, '-top-0.5')}>±{w.mae.toFixed(2)}</span>
                    </span>
                    {w.baseline_mae ? (
                      <span
                        className="relative h-2 min-w-[2px] rounded-sm bg-muted/35 transition-[width] duration-300"
                        style={{ width: `${(w.baseline_mae / maxWeekMae) * 82}%` } as CSSProperties}
                      >
                        <span className={clsx(barLabel, '-top-1')}>±{w.baseline_mae.toFixed(2)}</span>
                      </span>
                    ) : null}
                  </span>
                  <span className="text-right text-[12.5px] text-muted tabular-nums max-tab:col-start-2 max-tab:-mt-1 max-tab:text-left">
                    {w.games} games
                    {inProgress(w.week) ? ' so far' : ''} · {w.hits} within 5 ({(w.within_5 * 100).toFixed(0)}
                    %)
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-[18px] text-[13px] text-muted">
              <span>
                <i className="mr-[5px] inline-block h-2.5 w-3 rounded-[3px] bg-bar" /> Our average miss
              </span>
              <span>
                <i className="mr-[5px] inline-block h-2.5 w-3 rounded-[3px] bg-muted/35" /> Last-3-game average's miss
              </span>
              <span>Shorter is better.</span>
            </div>
          </div>
          <div className="card mt-[18px] pt-[22px] pb-1.5 max-tab:pt-[18px] max-tab:pb-1">
            <h2 className="section-title px-6 max-tab:px-4">By position</h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Position</th>
                    <th className="text-right">Games</th>
                    <th className="text-right">Avg miss</th>
                    <th className="text-right max-tab:hidden">Within 5 pts</th>
                    <th className="text-right">Last-3 avg miss</th>
                    <th className="max-tab:hidden">Edge vs. baseline</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(data.by_position).map(([pos, m]) => (
                    <tr key={pos}>
                      <td>
                        <PosChip pos={String(pos)} />
                        <span className="ml-2 text-muted max-tab:hidden">{POSITION_NAMES[pos]}</span>
                      </td>
                      <td className="text-right">{m.games.toLocaleString()}</td>
                      <td className="text-right">
                        <strong>±{m.mae.toFixed(2)}</strong>
                      </td>
                      <td className="text-right max-tab:hidden">{(m.within_5 * 100).toFixed(0)}%</td>
                      <td className="text-right text-muted">
                        {m.baseline_mae ? `±${m.baseline_mae.toFixed(2)}` : '–'}
                      </td>
                      <td className="max-tab:hidden">
                        {positionEdge(m) !== null ? (
                          <span className="flex items-center gap-2.5">
                            <span className="h-1.5 w-[120px] rounded-full bg-surface-3">
                              <span
                                className={clsx(
                                  'block h-1.5 rounded-full',
                                  (positionEdge(m) ?? 0) > 0 ? 'bg-bar' : 'bg-bad',
                                )}
                                style={
                                  { width: `${Math.min(100, Math.abs(positionEdge(m) ?? 0) * 4)}%` } as CSSProperties
                                }
                              />
                            </span>
                            <span
                              className={clsx(
                                'text-[13px] font-semibold',
                                (positionEdge(m) ?? 0) > 0 ? 'text-good' : 'text-bad',
                              )}
                            >
                              {(positionEdge(m) ?? 0) > 0 ? '+' : ''}
                              {(positionEdge(m) ?? 0).toFixed(0)}%
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-[18px]">
            <div className={section}>
              <h2 className="section-title">
                <span>Best calls</span>
                <svg
                  className="ml-auto size-[18px] text-good"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </h2>
              {!data.best_calls.length ? <p className="text-muted">None yet.</p> : null}
              {data.best_calls.map((p) => (
                <Link className={pick} key={`${p.player_id}-${p.week}`} to={`/players/${p.player_id}`}>
                  <span>
                    <strong className={pickName}>{p.name}</strong>
                    <span className={meta}>
                      <PosChip pos={p.position} /> Week {p.week} · {p.team}
                    </span>
                  </span>
                  <span className="flex flex-col items-end text-[13px] tabular-nums">
                    <span className="text-muted">proj {points(p.projected)}</span>
                    <strong className="font-display text-[22px] leading-[1.1]">{points(p.actual)}</strong>
                  </span>
                </Link>
              ))}
            </div>
            <div className={section}>
              <h2 className="section-title">
                <span>Biggest misses</span>
                <svg
                  className="ml-auto size-[18px] text-bad"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v4M12 16h.01" />
                </svg>
              </h2>
              {data.biggest_misses.map((p) => (
                <Link className={pick} key={`${p.player_id}-${p.week}`} to={`/players/${p.player_id}`}>
                  <span>
                    <strong className={pickName}>{p.name}</strong>
                    <span className={meta}>
                      <PosChip pos={p.position} /> Week {p.week} · {p.team}
                    </span>
                  </span>
                  <span className="flex flex-col items-end text-[13px] tabular-nums">
                    <span className="text-muted">
                      proj {points(p.projected)} → {points(p.actual)}
                    </span>
                    {/* Every row here is a miss, whichever way it went, so none of them show in green. */}
                    <strong className="font-display text-[22px] leading-[1.1] text-bad">{miss(p)}</strong>
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <p className="mt-[18px] max-w-[760px] text-[13px] leading-[1.6] text-muted">
            {overall.live_games ? (
              <Fragment>
                {overall.live_games.toLocaleString()} of these games were graded against projections published before
                kickoff.
              </Fragment>
            ) : null}{' '}
            Weeks played before the site went live are backtested by a model that never saw this season's data; from now
            on, every published projection is locked in before kickoff and graded here.
          </p>
        </Fragment>
      )}
    </section>
  )
}
