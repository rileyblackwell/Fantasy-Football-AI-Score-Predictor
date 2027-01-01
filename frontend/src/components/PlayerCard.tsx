import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router'
import type { PredictionRow } from '../lib/api'
import { consistencyInfo } from '../lib/consistency'
import { byeFlag, injuryClass, injuryShort, points } from '../lib/format'
import { MAX_PICKS } from '../lib/startSit'
import { isComparing, isOnRoster, toggleCompare, toggleRoster, useCompareList, useRoster } from '../lib/store'
import PlayerAvatar from './PlayerAvatar'
import PosChip from './PosChip'

interface Props {
  row: PredictionRow
  /** The player's place in the list as it is sorted now. */
  place: number
  /** The player's rank at their position, by projection. */
  rank?: number
  bye: ReturnType<typeof byeFlag>
  /** The week has been played, so a player without a score did not play. */
  isPastWeek: boolean
  showRange: boolean
  showActual: boolean
}

/** One player's week, with the numbers in the windows of a scoreboard. */
export default function PlayerCard({ row, place, rank, bye, isPastWeek, showRange, showActual }: Props) {
  const spread = consistencyInfo(row)
  const isOut = row.injury_status === 'Out'

  return (
    <li className="player-card">
      <Link
        className="group flex min-w-0 items-center gap-3 rounded-md text-fg no-underline"
        to={`/players/${row.player_id}`}
      >
        <span className="w-[26px] shrink-0 text-center font-display text-[18px] font-extrabold text-muted">
          {place}
        </span>
        <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={48} ring={false} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[17px] leading-tight font-bold transition-colors group-hover:text-accent">
              {/* The chip below already says D/ST. */}
              {row.name.replace(' D/ST', '')}
            </span>
            {row.injury_status ? (
              <span
                className={clsx('player-flag', injuryClass(row.injury_status))}
                title={`${row.injury_status}${row.injury ? ` (${row.injury})` : ''}`}
              >
                {injuryShort(row.injury_status)}
              </span>
            ) : null}
            {bye?.soon ? (
              <span className="player-flag bg-accent-soft text-accent uppercase" title={bye.title}>
                {bye.label}
              </span>
            ) : null}
          </span>
          <span className="mt-1 flex items-center gap-[7px] text-[13.5px] whitespace-nowrap text-muted">
            <PosChip pos={row.position} rank={rank} />
            {row.team} {row.is_home ? 'vs' : '@'} {row.opponent}
            {row.recent_avg_ppr !== null ? (
              <span className="ml-1 max-nav:hidden">Last 3 avg {points(row.recent_avg_ppr)}</span>
            ) : null}
          </span>
        </span>
      </Link>
      <Actions row={row} />
      <div className={clsx('scoreboard-windows', isOut && 'opacity-45')}>
        <Window label="Projected">
          <span className="score text-accent">{points(row.projected)}</span>
        </Window>
        {showRange ? (
          <Window label="Range" title={spread ? `${spread.label}. ${spread.blurb}` : undefined}>
            <span className="text-[17px] leading-[27px] font-semibold text-fg">
              {row.floor != null && row.ceiling != null ? `${points(row.floor)}–${points(row.ceiling)}` : '–'}
            </span>
          </Window>
        ) : null}
        {showActual ? (
          <Window label="Actual">
            {row.actual !== null ? (
              <span className={clsx('score', row.actual >= row.projected ? 'text-good' : 'text-bad')}>
                {points(row.actual)}
              </span>
            ) : (
              <span className="text-[17px] leading-[27px] text-muted">{isPastWeek ? 'DNP' : '–'}</span>
            )}
          </Window>
        ) : null}
      </div>
    </li>
  )
}

export function Window({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <div title={title}>
      <span className="text-[12px] font-medium text-muted">{label}</span>
      {children}
    </div>
  )
}

type ActionPlayer = Pick<PredictionRow, 'player_id' | 'name' | 'team' | 'position' | 'headshot_url'>

/** The star and plus buttons: my team, and the Start/Sit compare tray. */
export function Actions({ row }: { row: ActionPlayer }) {
  useRoster()
  const compareFull = useCompareList().length >= MAX_PICKS
  const onRoster = isOnRoster(row.player_id)
  const comparing = isComparing(row.player_id)
  const off = 'border-transparent text-muted hover:bg-surface-2 hover:text-fg'

  return (
    <div className="flex max-[22rem]:flex-col">
      <button
        className={clsx('icon-btn size-10!', onRoster ? 'border-accent/40 bg-accent-soft text-accent' : off)}
        type="button"
        aria-pressed={onRoster}
        aria-label={onRoster ? `Remove ${row.name} from my team` : `Add ${row.name} to my team`}
        title={onRoster ? 'On my team' : 'Add to my team'}
        onClick={() => toggleRoster(row.player_id)}
      >
        <ActionIcon filled={onRoster}>
          <path d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z" />
        </ActionIcon>
      </button>
      <button
        className={clsx('icon-btn size-10!', comparing ? 'border-accent bg-accent text-on-accent' : off)}
        type="button"
        aria-pressed={comparing}
        disabled={!comparing && compareFull}
        aria-label={comparing ? `Remove ${row.name} from Start/Sit compare` : `Add ${row.name} to Start/Sit compare`}
        title={
          comparing
            ? 'In Start/Sit compare tray'
            : compareFull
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
        <ActionIcon>{comparing ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 5v14M5 12h14" />}</ActionIcon>
      </button>
    </div>
  )
}

function ActionIcon({ filled = false, children }: { filled?: boolean; children: ReactNode }) {
  return (
    <svg
      className="size-4"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}
