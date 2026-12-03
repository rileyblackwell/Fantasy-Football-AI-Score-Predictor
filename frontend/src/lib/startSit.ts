import type { PlayerWeek, PredictionRow } from './api'
import { FLEX_POSITIONS } from './format'

/** The most players the Start/Sit page compares at once. */
export const MAX_PICKS = 4

export interface SampleMatchup {
  label: string
  ids: string[]
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/)
  return parts.length >= 2 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name
}

function closestPair(list: PredictionRow[]): [PredictionRow, PredictionRow] | null {
  if (list.length < 2) return null
  let best: [PredictionRow, PredictionRow] = [list[0], list[1]]
  let bestGap = Math.abs(list[0].projected - list[1].projected)
  for (let i = 1; i < list.length - 1; i++) {
    const gap = Math.abs(list[i].projected - list[i + 1].projected)
    if (gap < bestGap) {
      bestGap = gap
      best = [list[i], list[i + 1]]
    }
  }
  return best
}

/** Pick up to two realistic close comparisons (FLEX and QB) from the active projections pool. */
export function sampleMatchups(rows: PredictionRow[]): SampleMatchup[] {
  const active = rows
    .filter((r) => r.injury_status !== 'Out' && r.projected > 0)
    .sort((a, b) => b.projected - a.projected)
  const out: SampleMatchup[] = []

  const flex = active.filter((r) => (FLEX_POSITIONS as readonly string[]).includes(r.position))
  const flexBand = flex.length > 12 ? flex.slice(10, 45) : flex
  const flexPair = closestPair(flexBand.length >= 2 ? flexBand : flex)
  if (flexPair) {
    out.push({
      label: `Close FLEX: ${shortName(flexPair[0].name)} vs ${shortName(flexPair[1].name)}`,
      ids: [flexPair[0].player_id, flexPair[1].player_id],
    })
  }

  const qbs = active.filter((r) => r.position === 'QB')
  const qbBand = qbs.length > 8 ? qbs.slice(4, 16) : qbs
  const qbPair = closestPair(qbBand.length >= 2 ? qbBand : qbs)
  if (qbPair) {
    out.push({
      label: `QB call: ${shortName(qbPair[0].name)} vs ${shortName(qbPair[1].name)}`,
      ids: [qbPair[0].player_id, qbPair[1].player_id],
    })
  }

  return out
}

/**
 * Player ids from the `?p=` query value ("id1,id2"), in order, without blanks or
 * repeats, and capped at MAX_PICKS.
 */
export function parsePicks(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : typeof value === 'string' ? value : ''
  const picks: string[] = []
  for (const id of raw.split(',').map((part) => part.trim())) {
    if (id && !picks.includes(id)) picks.push(id)
    if (picks.length === MAX_PICKS) break
  }
  return picks
}

/** Players for the picker: name or team matches, best projection first, skipping ones already picked. */
export function searchPlayers(rows: PredictionRow[], query: string, exclude: string[] = [], limit = 8): PredictionRow[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return rows
    .filter((r) => !exclude.includes(r.player_id))
    .filter((r) => r.name.toLowerCase().includes(q) || r.team.toLowerCase() === q)
    .sort((a, b) => {
      // Names that start with the query come before names that only contain it.
      const starts = Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q))
      return starts || b.projected - a.projected
    })
    .slice(0, limit)
}

/** Up to `count` most recent games played before `week`, newest first. */
export function recentGames(weeks: PlayerWeek[], week: number, count = 3): PlayerWeek[] {
  return weeks
    .filter((w) => w.week < week && w.actual !== null)
    .sort((a, b) => b.week - a.week)
    .slice(0, count)
}

export type Confidence = 'clear' | 'lean' | 'toss-up'

export interface Verdict {
  /** The player to start, or null when nobody picked is playing. */
  start: PredictionRow | null
  /** Points the starter is projected ahead of the next best option, or null with only one option. */
  margin: number | null
  confidence: Confidence
  /** Everyone else, best projection first. */
  sit: PredictionRow[]
  /** Picked players who are ruled out this week. */
  out: PredictionRow[]
}

/** Margins at or under these many points read as a toss-up or a lean. */
export const TOSS_UP_POINTS = 1
export const LEAN_POINTS = 3

export function confidenceFor(margin: number | null): Confidence {
  if (margin === null) return 'clear'
  if (margin <= TOSS_UP_POINTS) return 'toss-up'
  if (margin <= LEAN_POINTS) return 'lean'
  return 'clear'
}

/**
 * Who to start among the picked players: the highest projection among players
 * who are not ruled out. Players listed as Out always sit.
 */
export function recommend(rows: PredictionRow[]): Verdict {
  const out = rows.filter((r) => r.injury_status === 'Out')
  const available = rows.filter((r) => r.injury_status !== 'Out').sort((a, b) => b.projected - a.projected)
  const [start = null, ...rest] = available
  const margin = start && rest.length ? Math.round((start.projected - rest[0].projected) * 10) / 10 : null
  return { start, margin, confidence: confidenceFor(margin), sit: [...rest, ...out], out }
}

export type PickStatus = 'start' | 'sit' | 'out' | 'idle' | 'none'

/**
 * The badge for one picked player's card. A player ruled out reads Out and one with
 * no game reads idle. Start and Sit only mean something next to another player, so
 * with fewer than two picks a playing player gets no verdict ('none').
 */
export function pickStatus(row: PredictionRow | undefined, verdict: Verdict, pickCount: number): PickStatus {
  if (!row) return 'idle'
  if (row.injury_status === 'Out') return 'out'
  if (pickCount < 2) return 'none'
  return verdict.start?.player_id === row.player_id ? 'start' : 'sit'
}
