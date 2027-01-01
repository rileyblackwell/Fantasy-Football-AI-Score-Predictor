import { type CSSProperties, Fragment, useEffect } from 'react'
import clsx from 'clsx'
import { Link, useParams } from 'react-router'
import { api, type PlayerWeek } from '../lib/api'
import { consistencyInfo } from '../lib/consistency'
import { formatStatLine, injuryClass, matchup, points } from '../lib/format'
import { hitRate } from '../lib/grade'
import { useLoad } from '../lib/hooks'
import { setPageMeta } from '../lib/meta'
import { isOnRoster, toggleRoster, useRoster, useScoring } from '../lib/store'
import { brightTeamColor } from '../lib/color'
import { team, useSummary } from '../lib/summary'
import GradeMark from '../components/GradeMark'
import PageHero from '../components/PageHero'
import PlayerAvatar from '../components/PlayerAvatar'
import PosChip from '../components/PosChip'
import ScoringSelect from '../components/ScoringSelect'
import StateMessage from '../components/StateMessage'
import Stat, { StatsLoading } from '../components/Stat'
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
      {error ? (
        <div className="card">
          <StateMessage kind="error" title="Couldn't load this player">
            <span>{error}</span>
            <Link to="/">See all projections</Link>
          </StateMessage>
        </div>
      ) : !player ? (
        <div aria-busy="true" aria-label="Loading player">
          <PageHero
            top={<span className="skeleton mx-auto mb-3 size-[104px] rounded-full!" />}
            title={<span className="skeleton mx-auto h-[0.9em] w-64 max-w-full" />}
          >
            <span className="skeleton mx-auto h-4 w-44" />
          </PageHero>
          <div className="deck">
            <div className="stats-strip">
              <StatsLoading labels={['Projected', 'Season avg', 'Best game', 'Our avg miss']} />
            </div>
          </div>
          <div className="sheet sheet-pad">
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
          <div className="sheet py-2">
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
          <PageHero
            tint={teamInfo?.color}
            top={
              <span
                className="mx-auto mb-3 block w-fit rounded-full bg-[#1b4a5d]"
                style={
                  {
                    '--muted': '#b4c6cf',
                    boxShadow: `0 0 0 3px ${brightTeamColor(teamInfo?.color, teamInfo?.color2)}, 0 0 0 4px rgb(255 255 255 / 50%), 0 12px 32px rgb(3 16 28 / 50%)`,
                  } as CSSProperties
                }
              >
                <PlayerAvatar
                  src={player.headshot_url}
                  name={player.name}
                  teamAbbr={player.team}
                  size={104}
                  ring={false}
                />
              </span>
            }
            title={player.name}
          >
            <div className="flex items-center justify-center gap-2">
              <PosChip pos={player.position} onDark /> {teamInfo?.name ?? player.team}
            </div>
            <div className="mx-auto mt-4 flex max-w-[400px] justify-center gap-2">
              <button
                className={clsx('hero-btn', isOnRoster(player.player_id) && 'text-highlight!')}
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
                </svg>
                {isOnRoster(player.player_id) ? 'On my team' : 'My team'}
              </button>
              <Link className="hero-btn" id="player-compare-link" to={`/start-sit?p=${player.player_id}`}>
                Compare
              </Link>
              <Link className="hero-btn" id="player-trade-link" to={`/trade?give=${player.player_id}`}>
                Trade
              </Link>
            </div>
          </PageHero>
          {/* The numbers, then this week's game and the scoring they are in. */}
          <div className="deck">
            <div className="stats-strip">
              <Stat label={upcoming ? `Week ${upcoming.week}` : 'Projected'} accent>
                {upcoming?.projected != null ? points(upcoming.projected) : '–'}
              </Stat>
              <Stat label="Season avg" title={`${player.games_played} games played`}>
                {player.season_avg != null ? points(player.season_avg) : '–'}
              </Stat>
              <Stat label="Best game">{Number.isFinite(best) ? points(best) : '–'}</Stat>
              <Stat label="Our avg miss" title="Projection vs actual this season">
                {avgMiss !== null ? `±${avgMiss.toFixed(1)}` : '–'}
              </Stat>
            </div>
            <div className="flex items-center justify-between gap-3 pb-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
                {upcoming ? (
                  <Fragment>
                    <span className="font-semibold text-fg">{matchup(upcoming.opponent, upcoming.is_home)}</span>
                    {upcoming.injury_status ? (
                      <span className={clsx('player-flag', injuryClass(upcoming.injury_status))}>
                        {upcoming.injury_status}
                      </span>
                    ) : null}
                    {upcoming.floor != null && upcoming.ceiling != null ? (
                      <span className="tabular-nums" title={upcomingSpread?.blurb}>
                        Range {points(upcoming.floor)}–{points(upcoming.ceiling)}
                        {upcomingSpread ? `, ${upcomingSpread.label.toLowerCase()}` : ''}
                      </span>
                    ) : null}
                  </Fragment>
                ) : (
                  'No game projected this week'
                )}
              </div>
              <ScoringSelect id="player-scoring" />
            </div>
          </div>
          <div className="sheet sheet-pad">
            <h2 className="section-title">Projected vs actual</h2>
            <p className="-mt-2.5 mb-3 text-[14px] text-muted">
              {player.season} season, {player.games_played} games played
              {hits ? `, ${hits.hits} of ${hits.graded} projections within 5 points` : ''}.
            </p>
            <WeekChart weeks={player.weeks} position={player.position} />
          </div>
          <div className="sheet pt-[22px] pb-1.5 max-tab:pt-5 max-tab:pb-0">
            <h2 className="section-title px-6 max-tab:px-3.5">Game log</h2>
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
