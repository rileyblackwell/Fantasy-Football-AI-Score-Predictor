import { type CSSProperties, Fragment, useEffect } from 'react'
import clsx from 'clsx'
import { Link, useParams } from 'react-router'
import { api, type PlayerWeek } from '../lib/api'
import { consistencyInfo } from '../lib/consistency'
import { formatStatLine, injuryClass, matchup, points, SCORING_NAMES } from '../lib/format'
import { hitRate } from '../lib/grade'
import { useLoad } from '../lib/hooks'
import { setPageMeta } from '../lib/meta'
import { isOnRoster, toggleRoster, useRoster, useScoring } from '../lib/store'
import { team, useSummary } from '../lib/summary'
import GradeMark from '../components/GradeMark'
import PlayerAvatar from '../components/PlayerAvatar'
import PosChip from '../components/PosChip'
import StateMessage from '../components/StateMessage'
import StatTile from '../components/StatTile'
import TeamLogo from '../components/TeamLogo'
import WeekChart from './WeekChart'

function deltaClass(w: PlayerWeek) {
  if (w.actual === null || w.projected === null) return ''
  return w.actual >= w.projected ? 'text-good' : 'text-bad'
}

export default function PlayerView() {
  useSummary()
  useRoster()
  const scoring = useScoring()
  const { id = '' } = useParams()
  const { data, error } = useLoad(`${id}-${scoring}`, () => api.player(id, scoring))
  const player = data?.player_id === id ? data : null

  useEffect(() => {
    if (!player) return
    setPageMeta(
      `${player.name} Projection`,
      `${player.name} (${player.position}, ${player.team}) weekly fantasy football projections, game log, and accuracy.`,
    )
  }, [player])

  const teamInfo = player ? team(player.team) : undefined
  const weeks = player?.weeks ?? []
  // Only the last projected week can still be ahead. An earlier one with no score is a game they missed.
  const lastWeek = weeks.findLast((w) => w.projected !== null)
  const upcoming = lastWeek?.actual === null ? lastWeek : null
  const upcomingSpread = upcoming ? consistencyInfo(upcoming) : null
  const played = weeks.filter((w) => w.actual !== null && w.projected !== null)
  const avgMiss = played.length
    ? played.reduce((sum, w) => sum + Math.abs((w.actual ?? 0) - (w.projected ?? 0)), 0) / played.length
    : null
  const hits = hitRate(weeks)
  const best = Math.max(...weeks.map((w) => w.actual ?? -Infinity))
  const line = (w: PlayerWeek) => (player ? formatStatLine(w.line, player.position) : '')

  return (
    <section>
      <Link
        className="mb-3.5 inline-flex items-center gap-1.5 text-[14px] font-semibold text-muted no-underline transition-[color,gap] duration-150 hover:gap-[9px] hover:text-accent"
        to="/"
      >
        ← All projections
      </Link>
      {error ? (
        <div className="card">
          <StateMessage kind="error" title="Couldn't load this player">
            <span>{error}</span>
          </StateMessage>
        </div>
      ) : !player ? (
        <div className="space-y-[18px]" aria-busy="true" aria-label="Loading player">
          <div className="card flex items-center gap-[22px] rounded-hero! px-8 py-7 max-tab:gap-3.5 max-tab:px-[18px] max-tab:py-5">
            <span className="skeleton size-[92px] shrink-0 rounded-full! max-tab:size-16" />
            <div className="grid flex-1 gap-2.5">
              <span className="skeleton h-3 w-36" />
              <span className="skeleton h-10 w-64 max-w-full" />
              <span className="skeleton h-3.5 w-44" />
            </div>
            <span className="skeleton size-[76px] shrink-0 rounded-xl! max-tab:hidden" />
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            {Array.from({ length: 4 }, (_, k) => k + 1).map((n) => (
              <div className="card grid gap-2.5 px-5 py-4" key={n}>
                <span className="skeleton h-3 w-24" />
                <span className="skeleton h-8 w-20" />
                <span className="skeleton h-3 w-32" />
              </div>
            ))}
          </div>
          <div className="card px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
            <span className="skeleton mb-5 h-5 w-44" />
            <div className="flex h-[200px] items-end gap-3 pt-4">
              {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
                <span
                  className="skeleton flex-1 rounded-t-sm!"
                  key={n}
                  style={{ height: `${32 + ((n * 19) % 62)}%` } as CSSProperties}
                />
              ))}
            </div>
          </div>
          <div className="card py-2">
            {Array.from({ length: 6 }, (_, k) => k + 1).map((n) => (
              <div className="flex items-center gap-4 border-b border-line/70 px-5 py-3 last:border-b-0" key={n}>
                <span className="skeleton h-4 w-7" />
                <span className="skeleton h-4 w-24" />
                <span className="skeleton ml-auto h-4 w-12" />
                <span className="skeleton h-4 w-12" />
                <span className="skeleton h-3.5 w-44 max-tab:hidden" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Fragment>
          <div
            className="hero-surface flex items-center gap-[22px] rounded-hero px-8 pt-8 pb-22 text-white shadow-card max-tab:gap-3.5 max-tab:px-[18px] max-tab:pt-6 max-tab:pb-20 *:relative *:z-1"
            style={
              {
                '--hero-from': `color-mix(in srgb, ${teamInfo?.color || '#15465f'} 30%, #06182a)`,
                '--hero-to': `color-mix(in srgb, ${teamInfo?.color || '#15465f'} 72%, #06182a)`,
              } as CSSProperties
            }
          >
            <PlayerAvatar src={player.headshot_url} name={player.name} teamAbbr={player.team} size={92} />
            <div className="min-w-0 flex-1">
              <div className="eyebrow flex items-center gap-2 text-white/80!">
                <PosChip pos={player.position} onDark /> {teamInfo?.name ?? player.team}
              </div>
              <h1 className="my-1.5 font-display text-[clamp(36px,6vw,60px)] leading-[0.98] font-bold">
                {player.name}
              </h1>
              <div className="text-[14px] text-white/75">
                {player.season} season · {SCORING_NAMES[scoring]}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-bold transition-all active:scale-[0.98]',
                    isOnRoster(player.player_id)
                      ? 'border-highlight/60 bg-highlight/20 text-highlight'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20',
                  )}
                  id="player-roster-toggle"
                  type="button"
                  aria-pressed={isOnRoster(player.player_id)}
                  onClick={() => toggleRoster(player.player_id)}
                >
                  <svg
                    className="size-3.5"
                    viewBox="0 0 24 24"
                    fill={isOnRoster(player.player_id) ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z"
                    />
                  </svg>{' '}
                  {isOnRoster(player.player_id) ? 'On my team' : 'Add to my team'}
                </button>
                <Link
                  className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12.5px] font-bold text-white no-underline transition-all hover:bg-white/20 active:scale-[0.98]"
                  id="player-compare-link"
                  to={`/start-sit?p=${player.player_id}`}
                >
                  Compare (Start/Sit)
                </Link>
                <Link
                  className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12.5px] font-bold text-white no-underline transition-all hover:bg-white/20 active:scale-[0.98]"
                  id="player-trade-link"
                  to={`/trade?give=${player.player_id}`}
                >
                  Add to Trade
                </Link>
              </div>
            </div>
            <span className="drop-shadow-[0_4px_12px_rgb(0_0_0/30%)] max-tab:hidden">
              <TeamLogo abbr={player.team} size={84} />
            </span>
          </div>
          <div className="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            <StatTile
              accent
              label={`Week ${upcoming?.week ?? '–'} projection`}
              value={upcoming?.projected != null ? points(upcoming.projected) : '–'}
            >
              {upcoming ? (
                <Fragment>
                  <div>
                    {matchup(upcoming.opponent, upcoming.is_home)}{' '}
                    {upcoming.injury_status ? (
                      <span
                        className={clsx(
                          'ml-1.5 inline-block rounded-sm px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em]',
                          injuryClass(upcoming.injury_status),
                        )}
                      >
                        {upcoming.injury_status}
                      </span>
                    ) : null}
                  </div>
                  {upcoming.floor != null && upcoming.ceiling != null ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-fg tabular-nums">
                        Range {points(upcoming.floor)}–{points(upcoming.ceiling)}
                      </span>
                      {upcomingSpread ? (
                        <span
                          className={clsx(
                            upcomingSpread.tone,
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold',
                          )}
                          title={upcomingSpread.blurb}
                        >
                          <svg
                            className="size-3"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d={upcomingSpread.icon} />
                          </svg>{' '}
                          {upcomingSpread.label}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </Fragment>
              ) : (
                <Fragment>No game projected this week</Fragment>
              )}
            </StatTile>
            <StatTile label="Season average" value={player.season_avg != null ? points(player.season_avg) : '–'}>
              {player.games_played} games played
            </StatTile>
            <StatTile label="Best game" value={Number.isFinite(best) ? points(best) : '–'}>
              Fantasy points this season
            </StatTile>
            <StatTile label="Our avg miss" value={avgMiss !== null ? `±${avgMiss.toFixed(1)}` : '–'}>
              Projection vs actual this season{' '}
              {hits ? (
                <Fragment>
                  · {hits.hits} of {hits.graded} within 5
                </Fragment>
              ) : null}
            </StatTile>
          </div>
          <div className="card mt-[18px] px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
            <h2 className="section-title">Projected vs actual</h2>
            <WeekChart weeks={player.weeks} position={player.position} />
          </div>
          <div className="card mt-[18px] pt-[22px] pb-1.5 max-tab:pt-[18px] max-tab:pb-1">
            <h2 className="section-title px-6 max-tab:px-4">Game log</h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Wk</th>
                    <th>Opponent</th>
                    <th className="text-right">Proj</th>
                    <th className="text-right">Actual</th>
                    <th className="text-center max-tab:hidden" title="Within 5 points of the projection">
                      Accurate
                    </th>
                    <th className="max-tab:hidden">Stat line</th>
                  </tr>
                </thead>
                <tbody>
                  {player.weeks.map((w) => (
                    <tr key={w.week}>
                      <td className="w-11 font-display text-[17px] font-bold text-muted max-tab:w-[30px] max-tab:text-[15px]">
                        {w.week}
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-2 font-semibold text-muted">
                          <span>{w.is_home === null ? '' : w.is_home ? 'vs' : '@'}</span>
                          <TeamLogo abbr={w.opponent} size={22} /> {w.opponent}
                        </span>
                      </td>
                      <td className="text-right">{w.projected !== null ? points(w.projected) : '–'}</td>
                      <td className="text-right">
                        {w.actual !== null ? (
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <strong className={clsx(deltaClass(w))}>{points(w.actual)}</strong>
                          </span>
                        ) : (
                          <span className="text-muted">
                            {w === upcoming ? 'Upcoming' : w.projected !== null ? 'DNP' : '–'}
                          </span>
                        )}
                      </td>
                      <td className="text-center max-tab:hidden">
                        <GradeMark className="align-middle" projected={w.projected} actual={w.actual} />
                      </td>
                      <td className="text-[13px] text-muted max-tab:hidden">{line(w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Fragment>
      )}
    </section>
  )
}
