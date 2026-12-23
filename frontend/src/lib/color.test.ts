import { expect, test } from 'vitest'
import { brightTeamColor } from './color'

test('a bright main color is used as is', () => {
  expect(brightTeamColor('#ffb612', '#101820')).toBe('#ffb612')
})

test('a near-black main color gives way to a brighter second color', () => {
  expect(brightTeamColor('#101820', '#ffb612')).toBe('#ffb612')
})

test('dark colors are lightened until they show up on turf', () => {
  const bright = brightTeamColor('#0b162a', '#0b162a')
  expect(bright).toMatch(/^#[0-9a-f]{6}$/)
  expect(parseInt(bright.slice(1, 3), 16)).toBeGreaterThan(0x60)
})

test('missing colors fall back to a neutral', () => {
  expect(brightTeamColor('', '')).toBe('#a9c4cb')
})
