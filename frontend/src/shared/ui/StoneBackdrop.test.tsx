import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import { renderApp } from '../../test/renderApp'
import { selectTab } from '../../test/groupEntry'
import { gameApi, group, response, uid } from '../../test/gameFixtures'
import { groupUrl } from '../../features/groups/groupNavigation'
import { appTheme } from '../../theme/theme'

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
afterEach(() => {
  vi.unstubAllGlobals(); vi.restoreAllMocks()
  delete (Element.prototype as Partial<Element>).animate
})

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
])('the %s error retry directly on the stone uses the gold text token (#421)', async (_screen, path, failing, label) => {
  // primary.light text reaches only about 3.2:1 on the lightest stone; secondary keeps AA (4.56:1).
  setup(failing)
  renderApp(<App />, path)
  expect(await screen.findByRole('button', { name: label })).toHaveStyle({ color: appTheme.palette.secondary.main })
  expect(stone()).not.toBeNull()
})

type Played = { el: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn>; finish: () => void }
// jsdom has no Web Animations: record what the firelight hands to the browser.
function stubAnimate() {
  const played: Played[] = []
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    let finish!: () => void
    const finished = new Promise<void>(resolve => { finish = resolve })
    const cancel = vi.fn()
    played.push({ el: this, frames, options, cancel, finish })
    return { finished, cancel } as unknown as Animation
  } })
  return played
}
// A controllable reduced-motion preference with real change notifications.
function motionPreference(reduce: boolean) {
  const listeners = new Set<() => void>()
  const lists: { matches: boolean }[] = []
  vi.stubGlobal('matchMedia', (query: string) => {
    const list = { get matches() { return query.includes('reduce') ? reduce : query.includes('min-width') }, media: query, onchange: null,
      addListener: (l: () => void) => listeners.add(l), removeListener: (l: () => void) => listeners.delete(l),
      addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l),
      dispatchEvent: () => true }
    lists.push(list)
    return list
  })
  return (next: boolean) => { reduce = next; listeners.forEach(listener => listener()) }
}
const lightLayers = () => [...document.querySelectorAll<HTMLElement>('[data-stone-firelight] > *')]
const opacities = (played: Played) => played.frames.map(frame => Number(frame.opacity))

test('the stone wall is lit by firelight layers behind the content that leave with the wall (#451)', async () => {
  setup()
  stubAnimate()
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  const light = document.querySelector('[data-stone-firelight]')!
  expect(light).toHaveAttribute('aria-hidden', 'true')
  // Outside the app root, so nothing in the page can be lit or covered by it.
  expect(light.parentElement).toBe(document.body)
  expect(document.querySelector('[data-firelight-edges]')).not.toBeNull()
  expect(document.querySelectorAll('[data-firelight-glow]')).toHaveLength(2)
  for (const layer of lightLayers()) {
    expect(layer).toBeEmptyDOMElement()
    expect(layer).toHaveStyle({ zIndex: '-1', pointerEvents: 'none' })
  }
  // The bright wall scrolls with the document; the glows stay where the fireplace is.
  expect(lightLayers()[0]).toHaveStyle({ position: 'absolute' })
  expect(lightLayers().slice(1).every(layer => getComputedStyle(layer).position === 'fixed')).toBe(true)

  fireEvent.click(screen.getByRole('link', { name: 'Decks' }))
  await screen.findByRole('heading', { name: 'Meine Decks', level: 2 })
  expect(document.querySelector('[data-stone-firelight]')).toBeNull()
})

test('the fire flickers as compositor animations of opacity only, continued segment after segment (#451)', async () => {
  setup()
  motionPreference(false)
  const played = stubAnimate()
  const view = renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  await waitFor(() => expect(played).toHaveLength(3))
  expect(played.map(({ el }) => el)).toEqual(lightLayers())
  for (const animation of played) {
    expect(animation.frames.every(frame => Object.keys(frame).join() === 'opacity')).toBe(true)
    expect(animation.frames.length).toBeGreaterThan(300)
    // Waits for page transitions recognise and skip the never-ending fire by its id.
    expect(animation.options).toMatchObject({ fill: 'forwards', id: 'stone-firelight' })
  }
  const [edges, glow, ember] = played.map(opacities)
  // Irregular flicker within the quiet levels; the glows never exceed the peak measured for contrast.
  expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(.15)
  expect(Math.min(...edges)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...edges)).toBeLessThanOrEqual(1)
  expect(Math.max(...glow)).toBeLessThanOrEqual(.49)
  expect(Math.max(...ember)).toBeLessThanOrEqual(.365)
  expect(new Set(glow.map(v => v.toFixed(3))).size).toBeGreaterThan(50)

  // When a segment ends, the next one continues from its last light level.
  played[0].finish()
  await waitFor(() => expect(played).toHaveLength(6))
  played.slice(3).forEach((next, i) => expect(opacities(next)[0]).toBeCloseTo(opacities(played[i]).at(-1)!, 6))

  view.unmount()
  played.slice(3).forEach(animation => expect(animation.cancel).toHaveBeenCalled())
  expect(document.querySelector('[data-stone-firelight]')).toBeNull()
})

test('with reduced motion the firelight rests, also after a live change of the preference (#451)', async () => {
  setup()
  const prefer = motionPreference(true)
  const played = stubAnimate()
  renderApp(<App />, groupUrl(group.id))
  await screen.findByRole('heading', { name: group.name, level: 2 })
  expect(played).toHaveLength(0)
  const [edges, glow, ember] = lightLayers()
  expect(Number(getComputedStyle(edges).opacity)).toBeCloseTo(.383, 3)
  expect(Number(getComputedStyle(glow).opacity)).toBeCloseTo(.4, 3)
  expect(Number(getComputedStyle(ember).opacity)).toBeCloseTo(.3, 3)

  act(() => prefer(false))
  await waitFor(() => expect(played).toHaveLength(3))
  act(() => prefer(true))
  await waitFor(() => played.forEach(animation => expect(animation.cancel).toHaveBeenCalled()))
  expect(played).toHaveLength(3)
})
