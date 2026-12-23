import { expect, test } from 'vitest'
import { rimPixels } from './glass'

const width = 100
const height = 40
const pixels = rimPixels(width, height, 20, 10)
const at = (x: number, y: number) => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 2)]

test('the middle of the pane does not bend', () => {
  expect(at(50, 20)).toEqual([128, 128])
})

test('each edge pulls the picture inward', () => {
  expect(at(0, 20)[0]).toBeGreaterThan(160)
  expect(at(99, 20)[0]).toBeLessThan(96)
  expect(at(50, 0)[1]).toBeGreaterThan(160)
  expect(at(50, 39)[1]).toBeLessThan(96)
})

test('straight edges only bend across themselves', () => {
  expect(at(50, 0)[0]).toBe(128)
})
