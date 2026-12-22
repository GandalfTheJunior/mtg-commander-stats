import { expect, test, type Page } from '@playwright/test'
import { deck, ended, group, id, mockRunningGames, people, running, seats, type Running } from './runningGamesServer.ts'

// #581: started on Friday at 19:00 in Berlin, now 20:25.
test.use({ timezoneId: 'Europe/Berlin', locale: 'de-DE', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 } })
const start = '2026-11-20T18:00:00Z'
const now = '2026-11-20T19:25:00Z'
const games = `/playgroups/${group.id}/games`
const page50 = `${games}/running/${id(50)}`
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const winner = (page: Page, name: string) => page.getByRole('button', { name: `${name}: Sieger des Spiels` })
const returnToForeground = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })

async function choose(page: Page, slot: number, n: number) {
  await page.getByRole('button', { name: `Spieler ${slot} auswählen` }).tap()
  await page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' }).getByRole('button', { name: new RegExp(`^${people[n - 1]} · `) }).tap()
  await page.getByRole('dialog', { name: 'Deck auswählen' }).getByRole('button', { name: new RegExp(` · ${deck(n).name}$`) }).tap()
  await expect(page.getByRole('button', { name: `Spieler ${slot} bearbeiten` })).toBeVisible()
}

test('starts, reloads, ends and saves one game of 85 minutes', async ({ page }) => {
  const server = await mockRunningGames(page, start)
  await page.goto(`${games}/new`)
  await choose(page, 1, 1)
  await choose(page, 2, 2)
  await page.getByRole('button', { name: 'Jetzt starten' }).tap()
  await expect(page.getByLabel('Spieldatum')).toHaveCount(0)
  await page.getByRole('button', { name: 'Spiel starten' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Laufendes Spiel' })).toBeVisible()
  await expect(page.getByText('unter 1 Min.')).toBeVisible()
  expect(server.writes).toHaveLength(1)

  server.now = now
  await page.clock.setFixedTime(new Date(now))
  await page.reload()
  await expect(page.getByText('1 Std. 25 Min.', { exact: true })).toBeVisible()
  await expect(page.getByText('seit 19:00 · Gestartet von Gandalf')).toBeVisible()
  await page.getByRole('link', { name: 'Zu den Spielen' }).tap()
  await page.getByRole('link', { name: /^Läuft seit 19:00 · 1 Std\. 25 Min\. Gandalf, Legolas Gestartet von Gandalf/ }).tap()
  await page.getByRole('button', { name: 'Beenden & Ergebnis eintragen' }).tap()
  await expect(page.getByText('19:00 bis 20:25 · 1 Std. 25 Min.')).toBeVisible()

  // Entering the result takes time and even a reload; the stopped time stays.
  server.now = '2026-11-20T19:30:00Z'
  await page.reload()
  await expect(page.getByLabel('Spieldatum')).toHaveValue('2026-11-20')
  await winner(page, 'Legolas').tap()
  await page.getByRole('button', { name: 'Spiel speichern' }).tap()
  await expect(page.getByRole('heading', { name: 'Spiel erfolgreich gespeichert' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Laufende Spiele' })).toHaveCount(0)
  expect(server.writes.map(write => write.path.split('/').at(-1))).toEqual(['running-games', 'stop', 'result'])
  expect(server.games[0]).toMatchObject({ state: 'COMPLETED', durationMillis: 85 * 60_000 })
  await page.getByRole('button', { name: 'Noch ein Spiel – gleiche Spieler' }).tap()
  await expect(page.getByRole('button', { name: 'Jetzt starten' })).toHaveAttribute('aria-pressed', 'true')
})

test('returning to the foreground updates the page and keeps entered results', async ({ page }) => {
  const game = ended(running(50, start), 85)
  const server = await mockRunningGames(page, now, [game])
  await page.goto(`${page50}/result`)
  await winner(page, 'Gandalf').tap()
  server.games = [{ ...game, version: 3, state: 'RUNNING', endedAt: null, durationMillis: null }]
  await returnToForeground(page)
  await expect(page.getByRole('heading', { name: 'Die Partie läuft wieder' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Gandalf: Sieger des Spiels, Platz 1' })).toBeVisible()
  await page.getByRole('link', { name: 'Zurück zum laufenden Spiel' }).tap()
  await page.getByRole('dialog', { name: 'Änderungen verwerfen?' }).getByRole('button', { name: 'Verwerfen und verlassen' }).tap()
  await expect(page.getByText('Läuft', { exact: true })).toBeVisible()
})

test('works by keyboard and does not announce the running time', async ({ page }) => {
  await mockRunningGames(page, now, [running(50, start)])
  await page.goto(page50)
  await expect(page.getByRole('heading', { name: 'Laufendes Spiel' })).toBeFocused()
  expect(await page.getByText('1 Std. 25 Min.', { exact: true }).evaluate(element => element.closest('[aria-live], [role=status], [role=alert], [role=timer]') === null)).toBe(true)
  const end = page.getByRole('button', { name: 'Beenden & Ergebnis eintragen' })
  for (let i = 0; i < 8 && !await end.evaluate(element => element === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(end).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Ergebnis eintragen' })).toBeFocused()
})

const away = { ...group, members: group.members.filter(member => member.userId !== id(2)) }
const lostDeck = { deckId: null, deck: null }
const states: { name: string; path: string; heading: string | RegExp; games: Running[]; roster?: object }[] = [
  { name: 'running games', path: `/playgroups/${group.id}`, heading: 'Laufende Spiele', games: [running(50, start), ended(running(51, '2026-11-19T18:00:00Z', [1, 3, 5]), 130),
    running(52, '2026-11-20T18:40:00Z', [6, 7, 8], { starterId: id(6) }), running(53, '2026-11-19T06:00:00Z')] },
  { name: 'a running game', path: page50, heading: 'Laufendes Spiel', games: [running(50, start)] },
  { name: 'a missing result', path: page50, heading: 'Laufendes Spiel', games: [ended(running(50, start), 85)] },
  { name: 'the result form', path: `${page50}/result`, heading: 'Ergebnis eintragen', games: [ended(running(50, start), 85)] },
  { name: 'a deleted deck', path: `${page50}/result`, heading: 'Ergebnis eintragen', games: [ended(running(50, start, [1, 2], { participants: seats([1, 2], { 2: lostDeck }) }), 85)] },
  { name: 'an unsavable game', path: `${page50}/result`, heading: 'Diese Partie lässt sich nicht speichern', roster: away,
    games: [ended(running(50, start, [1, 2], { participants: seats([1, 2], { 2: lostDeck }) }), 85)] },
  { name: 'a saved game', path: `${page50}/result`, heading: 'Bereits gespeichert', games: [{ ...ended(running(50, start), 85), state: 'COMPLETED', gameId: id(20), participants: [] }] },
]
for (const width of [320, 375, 390]) {
  test(`every state fits ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const server = await mockRunningGames(page, now)
    for (const state of states) {
      server.games = state.games
      server.roster = state.roster ?? group
      await page.goto(state.path)
      await expect(page.getByRole('heading', { name: state.heading, exact: true })).toBeVisible()
      expect(await noOverflow(page), state.name).toBe(true)
    }
    await page.goto(`${games}/new`)
    await page.getByRole('button', { name: 'Jetzt starten' }).tap()
    const seal = page.getByRole('button', { name: 'Spiel starten' })
    await expect(seal).toBeVisible()
    expect(await noOverflow(page), 'start form').toBe(true)
  })
}
