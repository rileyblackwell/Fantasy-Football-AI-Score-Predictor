import { type CSSProperties, useState } from 'react'
import clsx from 'clsx'
import type { PlayerWeek } from '../lib/api'
import { formatStatLine, matchup, points, signedPoints } from '../lib/format'
import TeamLogo from '../components/TeamLogo'

const swatch = 'mr-[5px] inline-block size-3 rounded-[3px] align-[-1px]'

const W = 720
const H = 240
const PAD = { top: 14, right: 12, bottom: 30, left: 36 }

/** A player's season: bars for real scores against the projection for each week. */
export default function WeekChart({ weeks, position = '' }: { weeks: PlayerWeek[]; position?: string }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const minY = Math.min(0, ...weeks.map((w) => Math.min(w.actual ?? 0, w.projected ?? 0, w.floor ?? 0)))
  const maxY = (() => {
    const values = weeks.flatMap((w) => [w.actual ?? 0, w.projected ?? 0, w.ceiling ?? 0])
    return Math.max(10, Math.ceil(Math.max(...values, 0) / 5) * 5)
  })()

  const slot = (W - PAD.left - PAD.right) / Math.max(weeks.length, 1)
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - (v - minY) / Math.max(1, maxY - minY))
  const barW = Math.min(34, slot * 0.62)
  // Only the last projected week can still be ahead. An earlier one with no score is a missed game.
  const lastWeek = weeks.findLast((w) => w.projected !== null)
  const hasAnyRange = weeks.some((w) => w.floor != null && w.ceiling != null)

  const ticks = (() => {
    const step = maxY > 30 ? 10 : 5
    const out: number[] = []
    for (let t = Math.ceil(minY / step) * step; t <= maxY; t += step) out.push(t)
    return out
  })()

  const hoveredWeek = hoveredIdx !== null ? (weeks[hoveredIdx] ?? null) : null
  const hoveredStatLine = hoveredWeek && position ? formatStatLine(hoveredWeek.line, position) : ''
  const popoverLeft = (() => {
    if (hoveredIdx === null) return '50%'
    const pct = (x(hoveredIdx) / W) * 100
    return `${Math.min(82, Math.max(18, pct))}%`
  })()

  return (
    <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
      {hoveredWeek ? (
        <div
          className="pointer-events-none absolute top-1 z-20 min-w-[190px] max-w-[260px] -translate-x-1/2 rounded-control border border-line bg-surface/96 px-3 py-2.5 text-[12.5px] shadow-card-hover backdrop-blur-sm"
          style={{ left: popoverLeft } as CSSProperties}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold text-fg">Week {hoveredWeek.week}</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
              <TeamLogo abbr={hoveredWeek.opponent} size={16} /> {matchup(hoveredWeek.opponent, hoveredWeek.is_home)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-3 tabular-nums">
            <span className="text-muted">Projected</span>
            <strong className="font-semibold text-fg">
              {hoveredWeek.projected !== null ? points(hoveredWeek.projected) : '–'}
            </strong>
          </div>
          {hoveredWeek.floor != null && hoveredWeek.ceiling != null ? (
            <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[12px] tabular-nums">
              <span className="text-muted">80% range</span>
              <span className="font-semibold text-fg">
                {points(hoveredWeek.floor)}–{points(hoveredWeek.ceiling)}
              </span>
            </div>
          ) : null}
          <div className="mt-0.5 flex items-baseline justify-between gap-3 tabular-nums">
            <span className="text-muted">Actual</span>
            {hoveredWeek.actual !== null ? (
              <span className="font-bold">
                <span
                  className={clsx(
                    hoveredWeek.projected !== null
                      ? hoveredWeek.actual >= hoveredWeek.projected
                        ? 'text-good'
                        : 'text-bad'
                      : 'text-fg',
                  )}
                >
                  {points(hoveredWeek.actual)}
                </span>
                {hoveredWeek.projected !== null ? (
                  <span
                    className={clsx(
                      'ml-1 text-[11.5px]',
                      hoveredWeek.actual >= hoveredWeek.projected ? 'text-good' : 'text-bad',
                    )}
                  >
                    ({signedPoints(hoveredWeek.actual - hoveredWeek.projected)})
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="font-semibold text-accent">
                {hoveredWeek === lastWeek ? 'Upcoming' : 'Did not play'}
              </span>
            )}
          </div>
          {hoveredStatLine ? (
            <div className="mt-1.5 border-t border-line/80 pt-1 text-[11.5px] leading-snug text-muted">
              {hoveredStatLine}
            </div>
          ) : null}
        </div>
      ) : null}
      <svg
        className="block h-auto w-full"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Weekly fantasy points: bars are actual scores, markers are projections"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              className={clsx(t === 0 ? 'stroke-muted [stroke-opacity:0.5]' : 'stroke-line')}
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              strokeWidth="1"
            />
            <text className="fill-muted font-sans text-[11px]" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {t}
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
                height={H - PAD.top - PAD.bottom}
                rx="6"
              />
            ) : null}
            <g
              className={clsx(
                'transition-opacity duration-150',
                hoveredIdx !== null && hoveredIdx !== i ? 'opacity-45' : 'opacity-100',
              )}
            >
              {w.actual !== null ? (
                <rect
                  className={clsx(
                    w.projected !== null && w.actual >= w.projected
                      ? 'fill-accent [fill-opacity:0.85]'
                      : 'fill-muted [fill-opacity:0.45]',
                  )}
                  x={x(i) - barW / 2}
                  width={barW}
                  y={Math.min(y(w.actual), y(0))}
                  height={Math.max(1, Math.abs(y(0) - y(w.actual)))}
                  rx="4"
                />
              ) : null}
              {w === lastWeek && w.projected !== null && w.actual === null ? (
                <rect
                  className="fill-none stroke-accent stroke-[1.5] [stroke-dasharray:4_3]"
                  x={x(i) - barW / 2}
                  width={barW}
                  y={y(w.projected)}
                  height={Math.max(1, y(0) - y(w.projected))}
                  rx="4"
                />
              ) : null}
              {w.floor != null && w.ceiling != null ? (
                <g>
                  <line
                    className="stroke-accent [stroke-opacity:0.7] stroke-[2]"
                    x1={x(i)}
                    x2={x(i)}
                    y1={y(w.ceiling)}
                    y2={y(w.floor)}
                  />
                  <line
                    className="stroke-accent stroke-[2] [stroke-linecap:round]"
                    x1={x(i) - 5}
                    x2={x(i) + 5}
                    y1={y(w.ceiling)}
                    y2={y(w.ceiling)}
                  />
                  <line
                    className="stroke-accent stroke-[2] [stroke-linecap:round]"
                    x1={x(i) - 5}
                    x2={x(i) + 5}
                    y1={y(w.floor)}
                    y2={y(w.floor)}
                  />
                </g>
              ) : null}
              {w.projected !== null ? (
                <line
                  className="stroke-fg stroke-[2.5] [stroke-linecap:round]"
                  x1={x(i) - barW / 2 - 4}
                  x2={x(i) + barW / 2 + 4}
                  y1={y(w.projected)}
                  y2={y(w.projected)}
                />
              ) : null}
            </g>
            <text className="fill-muted font-sans text-[11px]" x={x(i)} y={H - 10} textAnchor="middle">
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
              aria-label={`Week ${w.week}: ${w.actual !== null ? `${points(w.actual)} actual` : w === lastWeek ? 'upcoming' : 'did not play'}${w.projected !== null ? `, ${points(w.projected)} projected` : ''}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onFocus={() => setHoveredIdx(i)}
              onClick={() => setHoveredIdx(hoveredIdx === i ? null : i)}
            />
          </g>
        ))}
      </svg>
      <div className="mt-2.5 flex flex-wrap gap-[18px] text-[13px] text-muted">
        <span>
          <i className={clsx(swatch, 'bg-accent')} /> Beat projection
        </span>
        <span>
          <i className={clsx(swatch, 'bg-muted/45')} /> Fell short
        </span>
        <span>
          <i className={clsx(swatch, 'h-[3px]! bg-fg align-[3px]!')} /> Projection
        </span>
        <span>
          <i className={clsx(swatch, 'border-[1.5px] border-dashed border-accent')} /> Upcoming
        </span>
        {hasAnyRange ? (
          <span>
            <i className={clsx(swatch, 'w-[3px]! bg-accent mx-1.5')} /> Floor–ceiling (80%)
          </span>
        ) : null}
      </div>
    </div>
  )
}
