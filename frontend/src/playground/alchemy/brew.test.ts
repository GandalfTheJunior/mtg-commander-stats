import { expect, test } from 'vitest'
import { manaDataset } from '../manaData'
import { brewFrame, leaders, levelsOf, potionColor } from './brew'

const from = [40, 30, 0, 20, 10, 0]
const to = [10, 0, 50, 25, 60, 0]

test('a brew starts from the painted levels and ends exactly on the target', () => {
  const start = brewFrame(0, 2000, from, to)
  expect(start.levels).toEqual(from)
  expect(start.streams.every((s) => s === 0)).toBe(true)
  expect(start.heat).toBe(0)
  const end = brewFrame(2000, 2000, from, to)
  expect(end.done).toBe(true)
  expect(end.levels).toEqual(to)
  expect(end.streams.every((s) => s === 0)).toBe(true)
  expect(end.heat).toBe(0)
  expect(brewFrame(5000, 2000, from, to).levels).toEqual(to)
})

test('old liquids drain into the cauldron before the colours mix and refill', () => {
  const draining = brewFrame(400, 2000, from, to)
  draining.levels.forEach((level, i) => expect(level).toBeLessThanOrEqual(from[i]))
  // Only vials that held liquid send a stream back, against the fill direction.
  expect(draining.streams.map(Math.sign)).toEqual([-1, -1, 0, -1, -1, 0])
  const mixing = brewFrame(860, 2000, from, to)
  expect(mixing.levels.every((level) => level === 0)).toBe(true)
  expect(mixing.heat).toBeGreaterThan(0.9)
  let previous = [0, 0, 0, 0, 0, 0]
  for (let ms = 1040; ms <= 2000; ms += 40) {
    const frame = brewFrame(ms, 2000, from, to)
    frame.levels.forEach((level, i) => {
      expect(level).toBeGreaterThanOrEqual(previous[i])
      expect(level).toBeLessThanOrEqual(to[i])
    })
    // Colours without a target value never receive a stream.
    expect(frame.streams[1]).toBe(0)
    expect(frame.streams[5]).toBe(0)
    previous = frame.levels
  }
})

test('levels, leaders and the potion follow the sample statistics', () => {
  const six = manaDataset('6')
  // White and black have no games at six players, green a measured zero.
  expect(levelsOf(six)).toEqual([0, 16.67, 0, 33.33, 0, 33.33])
  expect(leaders(six)).toEqual(['R', 'C'])
  expect(leaders(manaDataset('all'))).toEqual(['U'])
  expect(leaders(six.map((row) => ({ ...row, games: 0, wins: 0, winRatePercent: null })))).toEqual([])
  expect(potionColor(manaDataset('2'))).toMatch(/^#[0-9a-f]{6}$/)
  expect(potionColor(six.map((row) => ({ ...row, winRatePercent: null })))).toBe('#6d5a63')
})
