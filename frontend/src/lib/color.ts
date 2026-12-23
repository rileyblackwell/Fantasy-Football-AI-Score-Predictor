/** Small color helpers for drawing with team colors, which are "#rrggbb" strings. */

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function lighten(hex: string, amount: number): string {
  const mixed = channels(hex).map((v) => Math.round(v + (255 - v) * amount))
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

const HEX = /^#[0-9a-f]{6}$/i

/**
 * A version of a team's color that is bright enough to see on turf or a night sky. Teams with a
 * near-black main color use their brighter second color.
 */
export function brightTeamColor(color = '', color2 = ''): string {
  const known = [color, color2].filter((c) => HEX.test(c))
  if (!known.length) return '#a9c4cb'
  let best = known[0]
  if (luminance(best) < 0.09 && known[1] && luminance(known[1]) > luminance(best)) best = known[1]
  while (luminance(best) < 0.25) best = lighten(best, 0.12)
  return best
}
