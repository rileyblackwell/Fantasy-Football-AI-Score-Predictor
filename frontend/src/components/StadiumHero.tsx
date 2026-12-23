import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router'
import type { PredictionRow } from '../lib/api'
import { brightTeamColor } from '../lib/color'
import { points, shortName } from '../lib/format'
import type { FieldMode, FieldPlayer, Stadium } from '../lib/stadium'
import { team, useSummary } from '../lib/summary'
import PlayerAvatar from './PlayerAvatar'

interface Props {
  title: ReactNode
  /** Candidates for the field, best first. As many as fit are shown. */
  players: PredictionRow[]
  mode?: FieldMode
  /** Season numbers along the bottom edge. */
  scoreboard?: ReactNode
  children?: ReactNode
}

const narrowScreen = window.matchMedia('(max-width: 45rem)')

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(narrowScreen.matches)
  useEffect(() => {
    const update = () => setNarrow(narrowScreen.matches)
    narrowScreen.addEventListener('change', update)
    return () => narrowScreen.removeEventListener('change', update)
  }, [])
  return narrow
}

/**
 * A page banner set in a night stadium, with players standing on the yard line of their projection.
 * Without WebGL the players line up over a flat night sky instead.
 */
export default function StadiumHero({ title, players, mode = 'top', scoreboard, children }: Props) {
  const { summary } = useSummary()
  const limit = useNarrow() ? 5 : 9
  const onField = players.slice(0, mode === 'duel' ? 4 : limit)

  const stage = useRef<HTMLDivElement>(null)
  const cards = useRef(new Map<string, HTMLElement>())
  const [stadium, setStadium] = useState<Stadium | null>(null)
  const [flat, setFlat] = useState(false)

  // The 3D code is large, so it loads after the page and its numbers.
  useEffect(() => {
    let live = true
    let built: Stadium | null = null
    Promise.all([import('../lib/stadium'), document.fonts.load('700 150px Saira').catch(() => null)])
      .then(([{ createStadium }]) => {
        if (!live || !stage.current) return
        built = createStadium(stage.current, (id) => cards.current.get(id))
        setStadium(built)
      })
      .catch(() => live && setFlat(true))
    return () => {
      live = false
      built?.destroy()
    }
  }, [])

  const field: FieldPlayer[] = onField.map((r) => {
    const info = team(r.team)
    return {
      id: r.player_id,
      projected: r.projected,
      floor: r.floor ?? r.projected * 0.4,
      ceiling: r.ceiling ?? r.projected * 1.5,
      color: brightTeamColor(info?.color, info?.color2),
    }
  })
  const fieldKey = JSON.stringify([field, mode, !!summary])
  useEffect(() => {
    stadium?.setPlayers(field, mode)
    // fieldKey changes exactly when the players' numbers or colors do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stadium, fieldKey])

  return (
    <div className="stadium full-bleed -mt-7 max-tab:-mt-5">
      <div className={clsx('absolute inset-0', flat && 'stadium-flat')} ref={stage}>
        {onField.map((row) => (
          <Link
            className="field-card"
            key={row.player_id}
            to={`/players/${row.player_id}`}
            style={{ '--team': brightTeamColor(team(row.team)?.color, team(row.team)?.color2) } as CSSProperties}
            ref={(el) => {
              if (el) cards.current.set(row.player_id, el)
              else cards.current.delete(row.player_id)
            }}
            onMouseEnter={() => stadium?.highlight(row.player_id)}
            onMouseLeave={() => stadium?.highlight(null)}
            onFocus={() => stadium?.highlight(row.player_id)}
            onBlur={() => stadium?.highlight(null)}
          >
            <span className="field-face">
              <PlayerAvatar src={row.headshot_url} name={row.name} teamAbbr={row.team} size={136} />
            </span>
            <span className="field-plate">
              <span className="field-name">{shortName(row.name)}</span>
              <span className="field-points">{points(row.projected)}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-1 px-5 pt-9 max-tab:px-3.5 max-tab:pt-6">
        <div className="mx-auto max-w-[1120px] text-center">
          <h1 className="hero-title">{title}</h1>
          <div className="mx-auto mt-2 max-w-[62ch] text-[17px] leading-[1.45] text-pretty text-white/85 [text-shadow:0_1px_14px_rgb(3_16_28/0.9)] max-tab:text-[15px] [&_strong]:font-bold [&_strong]:text-white">
            {children}
          </div>
        </div>
      </div>
      {scoreboard ? (
        <div className="stadium-scoreboard">
          <div className="mx-auto flex max-w-[1120px] flex-wrap justify-between gap-x-8 gap-y-2 max-tab:grid max-tab:grid-cols-4 max-tab:gap-x-3">
            {scoreboard}
          </div>
        </div>
      ) : null}
    </div>
  )
}
