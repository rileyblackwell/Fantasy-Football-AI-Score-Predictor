import { describe, expect, it } from 'vitest'
import { filterWaivers, isLikelyStarter, pct, pctChange, sortWaivers, whyFlagged, type WaiverRow } from './waivers'

function row(id: string, extra: Partial<WaiverRow> = {}): WaiverRow {
  return {
    player_id: id,
    name: id,
    position: 'WR',
    team: 'DET',
    opponent: 'NE',
    is_home: true,
    headshot_url: '',
    projected: 9.5,
    position_rank: 50,
    rank_from_week: null,
    injury_status: null,
    injury: null,
    points_recent: 12,
    points_prior: 6,
    history: [],
    rising_snaps: true,
    rising_targets: true,
    trend_score: 0.5,
    snap_share: { recent: 0.85, prior: 0.4, change: 0.45 },
    target_share: { recent: 0.24, prior: 0.08, change: 0.16 },
    games_recent: 3,
    games_prior: 4,
    ...extra,
  }
}

describe('isLikelyStarter', () => {
  it('uses a cutoff per position', () => {
    expect(isLikelyStarter(row('a', { position: 'WR', position_rank: 30 }))).toBe(true)
    expect(isLikelyStarter(row('b', { position: 'WR', position_rank: 31 }))).toBe(false)
    expect(isLikelyStarter(row('c', { position: 'TE', position_rank: 13 }))).toBe(false)
    expect(isLikelyStarter(row('d', { position: 'QB', position_rank: 3 }))).toBe(true)
  })

  it('counts a rank carried over from an earlier week, as for a player on bye', () => {
    expect(isLikelyStarter(row('a', { projected: null, position_rank: 2, rank_from_week: 9 }))).toBe(true)
  })

  it('treats a player with no rank at all as available', () => {
    expect(isLikelyStarter(row('a', { position_rank: null }))).toBe(false)
  })
})

describe('filterWaivers', () => {
  const rows = [
    row('starter', { position_rank: 5 }),
    row('out', { injury_status: 'Out' }),
    row('qb', { position: 'QB', team: 'BUF', name: 'Backup QB' }),
    row('rb', { position: 'RB', team: 'KC', name: 'Rising RB' }),
    row('wr', { name: 'Rising WR' }),
  ]

  it('hides starters and players ruled out', () => {
    const ids = filterWaivers(rows, { position: 'ALL', hideStarters: true, hideOut: true }).map((r) => r.player_id)
    expect(ids).toEqual(['qb', 'rb', 'wr'])
  })

  it('keeps everyone when the toggles are off', () => {
    expect(filterWaivers(rows, { position: 'ALL', hideStarters: false, hideOut: false })).toHaveLength(5)
  })

  it('filters by position and FLEX', () => {
    const ids = filterWaivers(rows, { position: 'RB', hideStarters: true, hideOut: true }).map((r) => r.player_id)
    expect(ids).toEqual(['rb'])
    const flexIds = filterWaivers(rows, { position: 'FLEX', hideStarters: true, hideOut: true }).map((r) => r.player_id)
    expect(flexIds).toEqual(['rb', 'wr'])
  })

  it('filters by player name, team abbr, and team nickname', () => {
    const byName = filterWaivers(rows, { position: 'ALL', hideStarters: true, hideOut: true, search: 'rising rb' })
    expect(byName.map((r) => r.player_id)).toEqual(['rb'])
    const byTeam = filterWaivers(rows, { position: 'ALL', hideStarters: true, hideOut: true, search: 'buf' })
    expect(byTeam.map((r) => r.player_id)).toEqual(['qb'])
    const byNickname = filterWaivers(rows, {
      position: 'ALL',
      hideStarters: true,
      hideOut: true,
      search: 'chiefs',
      teamNickname: (abbr) => (abbr === 'KC' ? 'Chiefs' : undefined),
    })
    expect(byNickname.map((r) => r.player_id)).toEqual(['rb'])
  })
})

describe('sortWaivers', () => {
  const a = row('a', {
    trend_score: 0.8,
    projected: 8.5,
    snap_share: { recent: 0.7, prior: 0.5, change: 0.2 },
    target_share: { recent: 0.15, prior: 0.1, change: 0.05 },
  })
  const b = row('b', {
    trend_score: 0.5,
    projected: 12.1,
    snap_share: { recent: 0.8, prior: 0.3, change: 0.5 },
    target_share: { recent: 0.2, prior: 0.1, change: 0.1 },
  })
  const c = row('c', {
    trend_score: 0.6,
    projected: null,
    snap_share: { recent: 0.5, prior: 0.4, change: 0.1 },
    target_share: { recent: 0.28, prior: 0.08, change: 0.2 },
  })

  it('sorts without mutating the input array', () => {
    const input = [b, c, a]
    expect(sortWaivers(input, 'trend').map((r) => r.player_id)).toEqual(['a', 'c', 'b'])
    expect(sortWaivers(input, 'snaps').map((r) => r.player_id)).toEqual(['b', 'a', 'c'])
    expect(sortWaivers(input, 'targets').map((r) => r.player_id)).toEqual(['c', 'b', 'a'])
    expect(sortWaivers(input, 'projected').map((r) => r.player_id)).toEqual(['b', 'a', 'c'])
    expect(input.map((r) => r.player_id)).toEqual(['b', 'c', 'a'])
  })
})

describe('formatting', () => {
  it('shows shares and changes as percents', () => {
    expect(pct(0.853)).toBe('85%')
    expect(pct(null)).toBe('–')
    expect(pctChange(0.12)).toBe('+12 pts')
    expect(pctChange(-0.03)).toBe('-3 pts')
    expect(pctChange(null)).toBe('–')
  })

  it('explains why a player was flagged', () => {
    expect(whyFlagged(row('a'))).toBe('Snaps 40% → 85%, targets 8% → 24%')
    expect(whyFlagged(row('b', { rising_snaps: false }))).toBe('Target share 8% → 24%')
    expect(whyFlagged(row('c', { rising_targets: false }))).toBe('Snaps 40% → 85%')
  })
})
