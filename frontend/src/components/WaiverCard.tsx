import type { CSSProperties, ReactNode } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router'
import { injuryClass, injuryShort, points, signedPoints } from '../lib/format'
import { pct, pctChange, type WaiverRow } from '../lib/waivers'
import { Actions, Window } from './PlayerCard'
import PlayerAvatar from './PlayerAvatar'
import PosChip from './PosChip'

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

/** One rising player, in the same tile as the homepage list, with usage in the scoreboard's windows. */
export default function WaiverCard({ row, week }: { row: WaiverRow; week: number | null }) {
  return (
    <li className="player-card">
      <Link
        className="group flex min-w-0 items-center gap-3 rounded-md text-fg no-underline"
        to={`/players/${row.player_id}`}
      >
        <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={48} ring={false} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[17px] leading-tight font-bold transition-colors group-hover:text-accent">
              {row.name}
            </span>
            {row.injury_status ? (
              <span
                className={clsx('player-flag', injuryClass(row.injury_status))}
                title={`${row.injury_status}${row.injury ? ` (${row.injury})` : ''}`}
              >
                {injuryShort(row.injury_status)}
              </span>
            ) : null}
          </span>
          <span className="mt-1 flex items-center gap-[7px] text-[13.5px] whitespace-nowrap text-muted">
            <PosChip pos={row.position} rank={row.position_rank} />
            <span
              title={
                row.rank_from_week
                  ? `No game this week; rank from the Week ${row.rank_from_week} projection`
                  : undefined
              }
            >
              {row.team}
              {row.opponent ? ` ${row.is_home ? 'vs' : '@'} ${row.opponent}` : ''}
              {row.rank_from_week ? ', bye' : ''}
            </span>
          </span>
        </span>
      </Link>
      <Actions row={row} />
      <div className="scoreboard-windows">
        <Window label="Trend">
          <span
            className="flex h-10 items-end gap-[3px] max-tab:gap-[2px]"
            role="img"
            aria-label={`Weekly usage for ${row.name}`}
          >
            {row.history.map((h, i) => (
              <span
                className={clsx(
                  'w-[6px] rounded-t-[2px] max-tab:w-[5px]',
                  i >= row.history.length - row.games_recent ? 'bg-accent' : 'bg-surface-3',
                )}
                key={h.week}
                style={{ height: barHeight(h) } as CSSProperties}
                title={historyTitle(h)}
              />
            ))}
          </span>
        </Window>
        <Usage label="Snaps" note={pctChange(row.snap_share.change)} up={row.rising_snaps}>
          {pct(row.snap_share.recent)}
        </Usage>
        {row.position === 'QB' ? null : (
          <Usage label="Targets" note={pctChange(row.target_share.change)} up={row.rising_targets}>
            {pct(row.target_share.recent)}
          </Usage>
        )}
        <Usage
          label="Last 3"
          title="Points per game over the last three games, and the change from before"
          note={signedPoints(row.points_recent - row.points_prior)}
        >
          {points(row.points_recent)}
        </Usage>
        <Window label={`Week ${week ?? ''}`} title={row.projected === null ? 'No game or no projection' : 'Projected'}>
          <span
            className={clsx(
              'score self-center',
              row.projected === null ? 'text-muted' : 'text-accent',
              row.injury_status === 'Out' && 'opacity-45',
            )}
          >
            {row.projected !== null ? points(row.projected) : '–'}
          </span>
        </Window>
      </div>
    </li>
  )
}

/** A number with its change underneath, in green when it is what put the player on the list. */
function Usage({
  label,
  title,
  note,
  up = false,
  children,
}: {
  label: string
  title?: string
  note: string
  up?: boolean
  children: ReactNode
}) {
  return (
    <Window label={label} title={title}>
      <span className="grid justify-items-center gap-1">
        <span className="font-display text-[21px] leading-none font-bold text-fg">{children}</span>
        <span className={clsx('text-[12px] leading-none font-semibold', up ? 'text-good' : 'text-muted')}>{note}</span>
      </span>
    </Window>
  )
}
