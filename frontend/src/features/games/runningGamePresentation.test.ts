import { expect, test } from 'vitest'
import { group, uid } from '../../test/gameFixtures'
import { runningGame, stopped } from '../../test/runningGameFixtures'
import { deadlineLabel, durationLabel, measurable, momentLabel, playedMillis, rangeLabel, sortRunningGames, starterName, peopleOf, unmeasured } from './runningGamePresentation'

// Local times, so the labels hold in every time zone of a test run.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute)
const iso = (day: number, hour: number, minute = 0) => at(day, hour, minute).toISOString()

test.each([[-90_000, 'unter 1 Min.'], [59_999, 'unter 1 Min.'], [60_000, '1 Min.'], [45 * 60_000, '45 Min.'], [3_600_000, '1 Std. 0 Min.'], [85 * 60_000 + 59_000, '1 Std. 25 Min.']])(
  'names %d ms as %s', (millis, label) => { expect(durationLabel(millis)).toBe(label) })

test('names moments and ranges relative to today', () => {
  const now = at(20, 21).getTime()
  expect(momentLabel(iso(20, 19), now)).toBe('19:00')
  expect(momentLabel(iso(19, 19), now)).toBe('gestern, 19:00')
  expect(momentLabel(iso(3, 9, 5), now)).toBe('03.11., 09:05')
  expect(rangeLabel(iso(20, 19), iso(20, 20, 25), now)).toBe('19:00 bis 20:25')
  expect(rangeLabel(iso(19, 23), iso(20, 0, 40), now)).toBe('gestern, 23:00 bis heute, 00:40')
  expect(rangeLabel(iso(18, 23), iso(19, 0, 40), now)).toBe('18.11., 23:00 bis gestern, 00:40')
})

test('measures from the server start until the end and only within twelve hours', () => {
  const started = at(20, 19).getTime()
  const game = runningGame({}, started)
  expect(playedMillis(game, started + 60_000)).toBe(60_000)
  expect(playedMillis(stopped(game), started + 9 * 3_600_000)).toBe(85 * 60_000)
  const limit = started + 12 * 3_600_000
  expect(measurable(game, limit)).toBe(true)
  expect([unmeasured(game, limit), unmeasured(game, limit + 1)]).toEqual([false, true])
  expect(unmeasured(stopped(game), limit + 1)).toBe(false)
  expect(unmeasured({ ...stopped(game), durationMillis: null }, started)).toBe(true)
  expect(deadlineLabel(game)).toBe('Ergebnis bis 27.11., 19:00 eintragen')
})

test('sorts own games first, each with the oldest start on top', () => {
  const games = [
    runningGame({ id: uid(51), starterId: uid(2) }, at(20, 17).getTime()), runningGame({ id: uid(52) }, at(20, 19).getTime()),
    runningGame({ id: uid(53), starterId: uid(3) }, at(20, 16).getTime()), runningGame({ id: uid(54) }, at(19, 19).getTime()),
  ]
  expect(sortRunningGames(games, uid(1)).map(game => game.id)).toEqual([uid(54), uid(52), uid(53), uid(51)])
})

test('names a starter who does not play', () => {
  const game = runningGame({ starterId: uid(4) })
  expect(starterName(game, peopleOf(group, game.participants))).toBe('Fourth')
})
