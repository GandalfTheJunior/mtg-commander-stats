import { screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import { renderApp } from '../../test/renderApp'
import { selectTab } from '../../test/groupEntry'
import { gameApi, group, response, uid } from '../../test/gameFixtures'
import { groupUrl } from '../../features/groups/groupNavigation'
import { parchmentTheme } from '../../theme/theme'

// The stone wall's mortar colour (`palette.stone.joint`), which the document shows beneath the wall.
const stoneRoot = 'rgb(27, 30, 34)'
const rootColor = () => getComputedStyle(document.documentElement).backgroundColor
const stone = () => document.querySelector('[data-stone-backdrop]')

function setup(failing?: string) {
  const api = gameApi([])
  const previous = globalThis.fetch
  vi.stubGlobal('fetch', vi.fn((path: string, init?: RequestInit) => {
    if (path.split('?')[0] === failing) return Promise.resolve(response({}, 500))
    if (path === '/api/me') return Promise.resolve(response({ id: uid(1), username: 'Owner' }))
    if (path === '/api/groups') return Promise.resolve(response([group]))
    if (path === '/api/decks') return Promise.resolve(response([]))
    return previous(path, init)
  }))
  return api
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

test.each([
  ['Playgroups list', '/playgroups', 'Meine Playgroups'],
  ['group Overview', groupUrl(group.id), group.name],
  ['group Games', groupUrl(group.id, 'games'), group.name],
  ['group Members', groupUrl(group.id, 'members'), group.name],
  ['group Statistics', groupUrl(group.id, 'statistics'), group.name],
  ['Statistics chooser', `${groupUrl(group.id, 'statistics')}/reports`, group.name],
  ['Statistics report', `${groupUrl(group.id, 'statistics')}/reports/players`, group.name],
])('the %s lies on the decorative stone wall (#421)', async (_screen, path, heading) => {
  setup()
  renderApp(<App />, path)
  await screen.findByRole('heading', { name: heading, level: 2 })
  const marker = stone()
  expect(marker).toHaveAttribute('aria-hidden', 'true')
  expect(marker).toHaveAttribute('data-page-backdrop')
  expect(marker).toBeEmptyDOMElement()
  // Safari paints its bar and overscroll areas with the document background: the dark mortar.
  expect(rootColor()).toBe(stoneRoot)
})

test('the wall stays behind every group tab while switching between them (#421)', async () => {
  setup()
  renderApp(<App />, groupUrl(group.id))
  await screen.findByRole('heading', { name: group.name, level: 2 })
  expect(stone()).not.toBeNull()

  await selectTab('Spiele')
  await screen.findByRole('heading', { name: 'Spielehistorie' })
  expect(document.querySelectorAll('[data-stone-backdrop]')).toHaveLength(1)
  expect(rootColor()).toBe(stoneRoot)

  await selectTab('Mitglieder')
  await screen.findByRole('heading', { name: 'Mitglieder' })
  expect(document.querySelectorAll('[data-stone-backdrop]')).toHaveLength(1)
  expect(rootColor()).toBe(stoneRoot)

  await selectTab('Statistiken')
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Statistics' })).toHaveAttribute('aria-selected', 'true'))
  expect(document.querySelectorAll('[data-stone-backdrop]')).toHaveLength(1)
  expect(rootColor()).toBe(stoneRoot)
})

test('pages outside the playgroups list and group tabs never show the wall (#421)', async () => {
  setup()
  renderApp(<App />, '/decks')
  await screen.findByRole('heading', { name: 'Meine Decks', level: 2 })
  expect(stone()).toBeNull()
  expect(rootColor()).not.toBe(stoneRoot)
})

test.each([
  ['Playgroups list', '/playgroups', '/api/groups', 'Playgroups aktualisieren'],
  ['group page', groupUrl(group.id), `/api/groups/${group.id}`, 'Gruppe erneut laden'],
  ['Games tab', groupUrl(group.id, 'games'), `/api/groups/${group.id}/games/history`, 'Refresh games'],
])('the %s error retry sits on a parchment sheet in parchment ink, not directly on the stone (#453)', async (_screen, path, failing, label) => {
  // #421 painted these retries in gold directly on the wall; #453 moves every wall-exposed control onto parchment.
  setup(failing)
  renderApp(<App />, path)
  const retry = await screen.findByRole('button', { name: label })
  expect(retry.closest('[data-parchment-sheet]')).not.toBeNull()
  expect(retry).toHaveStyle({ color: parchmentTheme.palette.text.primary })
  expect(stone()).not.toBeNull()
})
