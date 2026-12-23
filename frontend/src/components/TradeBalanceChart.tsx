import { type CSSProperties, useState } from 'react'
import clsx from 'clsx'
import { points, signedPoints } from '../lib/format'
import { isPlayoffWeek, type WeekRow } from '../lib/trade'

const W = 720
const H = 196
const PAD = { top: 22, right: 16, bottom: 28, left: 42 }

/** Who comes out ahead each week: bars above the line favor you, bars below favor them. */
export default function TradeBalanceChart({ weeks }: { weeks: WeekRow[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const maxAbs = (() => {
    const peak = Math.max(1, ...weeks.map((w) => Math.abs(w.get - w.give)))
    return Math.max(4, Math.ceil(peak / 2) * 2)
  })()

  const plotH = H - PAD.top - PAD.bottom
  const midY = PAD.top + plotH / 2
  const halfH = plotH / 2

  const slot = (W - PAD.left - PAD.right) / Math.max(weeks.length, 1)
  const barW = Math.min(34, slot * 0.62)
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (delta: number) => midY - (delta / maxAbs) * halfH

  const yTicks = (() => {
    const m = maxAbs
    return [m, m / 2, 0, -m / 2, -m]
  })()

  const playoffSpan = (() => {
    const indices = weeks.map((w, i) => (isPlayoffWeek(w.week) ? i : -1)).filter((i) => i >= 0)
    if (!indices.length) return null
    const first = indices[0]
    const count = indices[indices.length - 1] - first + 1
    const left = PAD.left + slot * first
    const width = slot * count
    return { left, width, center: left + width / 2 }
  })()

  const hoveredWeek = hoveredIdx !== null ? (weeks[hoveredIdx] ?? null) : null
  const hoveredDelta = hoveredWeek ? Math.round((hoveredWeek.get - hoveredWeek.give) * 10) / 10 : 0
  const popoverLeft = (() => {
    if (hoveredIdx === null) return '50%'
    const pct = (x(hoveredIdx) / W) * 100
    return `${Math.min(82, Math.max(18, pct))}%`
  })()

  const swatch = 'mr-[5px] inline-block size-3 rounded-[3px] align-[-1px]'

  return (
    <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
      {hoveredWeek ? (
        <div
          className="pointer-events-none absolute top-1 z-20 min-w-[180px] -translate-x-1/2 rounded-control border border-line bg-surface/96 px-3 py-2 text-[12.5px] shadow-card-hover backdrop-blur-sm"
          style={{ left: popoverLeft } as CSSProperties}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold text-fg">
              Week {hoveredWeek.week}{' '}
              {isPlayoffWeek(hoveredWeek.week) ? (
                <span className="ml-1 rounded-sm bg-accent-soft px-1.5 py-px text-[10px] font-extrabold text-accent uppercase">
                  Playoffs
                </span>
              ) : null}
            </span>
            <span
              className={clsx(
                'font-display text-[15px] font-extrabold tabular-nums',
                hoveredDelta > 0.05 ? 'text-good' : hoveredDelta < -0.05 ? 'text-bad' : 'text-muted',
              )}
            >
              {signedPoints(hoveredDelta)} pts
            </span>
          </div>
          <div className="mt-1 flex justify-between gap-4 text-[12px] text-muted tabular-nums">
            <span>
              Get: <strong className="text-fg">{points(hoveredWeek.get)}</strong>
            </span>
            <span>
              Give: <strong className="text-fg">{points(hoveredWeek.give)}</strong>
            </span>
          </div>
          {hoveredWeek.giveIdle.length || hoveredWeek.getIdle.length ? (
            <div className="mt-1 truncate text-[11px] text-muted">
              No game: {[...hoveredWeek.giveIdle, ...hoveredWeek.getIdle].join(', ')}
            </div>
          ) : null}
        </div>
      ) : null}
      <svg
        className="block h-auto w-full"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Week-by-week trade points balance: green bars above zero favor you, red bars below zero favor them"
      >
        {playoffSpan ? (
          <g>
            <rect
              className="fill-accent [fill-opacity:0.08]"
              x={playoffSpan.left}
              y={PAD.top}
              width={playoffSpan.width}
              height={plotH}
              rx="8"
            />
            <text
              className="fill-accent font-sans text-[10px] font-extrabold tracking-[0.08em] uppercase"
              x={playoffSpan.center}
              y={PAD.top - 7}
              textAnchor="middle"
            >
              Playoffs
            </text>
          </g>
        ) : null}
        {yTicks.map((t) => (
          <g key={t}>
            <line
              className={clsx(t === 0 ? 'stroke-muted [stroke-opacity:0.55]' : 'stroke-line')}
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              strokeWidth={t === 0 ? 1.5 : 1}
            />
            <text
              className="fill-muted font-sans text-[10.5px] tabular-nums"
              x={PAD.left - 8}
              y={y(t) + 4}
              textAnchor="end"
            >
              {t > 0 ? `+${t}` : t}
            </text>
          </g>
        ))}
        {weeks.map((w, i) => (
          <g key={w.week}>
            {hoveredIdx === i ? (
              <rect
                className="fill-fg [fill-opacity:0.06]"
                x={PAD.left + slot * i}
                y={PAD.top}
                width={slot}
                height={plotH}
                rx="6"
              />
            ) : null}
            <rect
              className={clsx('transition-opacity duration-150', [
                hoveredIdx !== null && hoveredIdx !== i ? 'opacity-45' : 'opacity-100',
                w.get - w.give > 0.05
                  ? 'fill-good [fill-opacity:0.85]'
                  : w.get - w.give < -0.05
                    ? 'fill-bad [fill-opacity:0.8]'
                    : 'fill-muted [fill-opacity:0.35]',
              ])}
              x={x(i) - barW / 2}
              width={barW}
              y={w.get - w.give >= 0 ? y(w.get - w.give) : midY}
              height={Math.max(2, Math.abs(y(w.get - w.give) - midY))}
              rx="4"
            />
            <text
              className={clsx('font-sans text-[11px]', isPlayoffWeek(w.week) ? 'fill-accent font-bold' : 'fill-muted')}
              x={x(i)}
              y={H - 9}
              textAnchor="middle"
            >
              {w.week}
            </text>
            <rect
              className="cursor-pointer outline-none"
              x={PAD.left + slot * i}
              y={PAD.top}
              width={slot}
              height={H - PAD.top}
              fill="transparent"
              tabIndex={0}
              aria-label={`Week ${w.week}: ${signedPoints(w.get - w.give)} points`}
              onMouseEnter={() => setHoveredIdx(i)}
              onFocus={() => setHoveredIdx(i)}
              onClick={() => setHoveredIdx(hoveredIdx === i ? null : i)}
            />
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-[18px] text-[13px] text-muted">
        <span>
          <i className={clsx(swatch, 'bg-good/85')} /> You gain
        </span>
        <span>
          <i className={clsx(swatch, 'bg-bad/80')} /> You give up
        </span>
        {playoffSpan ? (
          <span>
            <i className={clsx(swatch, 'bg-accent/15 border border-accent/35')} /> Playoffs (Wks 15–17)
          </span>
        ) : null}
      </div>
    </div>
  )
}
