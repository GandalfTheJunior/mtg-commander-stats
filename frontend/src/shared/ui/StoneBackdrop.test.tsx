import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../app/App'
import { renderApp } from '../../test/renderApp'
import { selectTab } from '../../test/groupEntry'
import { gameApi, group, response, uid } from '../../test/gameFixtures'
import { groupUrl } from '../../features/groups/groupNavigation'
import { parchmentTheme } from '../../theme/theme'
import { rasterizeTile } from './rasterTile'
import { appTheme } from '../../theme/theme'
import { stoneWallImage } from './stoneWall'
import { listEntries } from '../../test/groupListFixtures'

// jsdom cannot rasterize: the bright wall arrives as a ready bitmap.
vi.mock('./rasterTile', async importActual => ({
  ...await importActual<typeof import('./rasterTile')>(),
  rasterizeTile: vi.fn(() => Promise.resolve('blob:bright-wall')),
}))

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
    if (path === '/api/groups') return Promise.resolve(response(listEntries(group)))
    if (path === '/api/decks') return Promise.resolve(response([]))
    return previous(path, init)
  }))
  return api
}
afterEach(() => {
  vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.mocked(rasterizeTile).mockClear()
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
  ['personal deck collection (#503)', '/decks', 'Meine Decks'],
  ['member deck page (#505)', `${groupUrl(group.id, 'members')}/${uid(4)}/decks`, 'Fourths Decks'],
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

test('pages without an approved wall never show it, such as the game editor (#421)', async () => {
  setup()
  renderApp(<App />, `${groupUrl(group.id, 'games')}/new`)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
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

type Played = { el: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn>; finish: () => void }
// jsdom has no Web Animations: record what the firelight hands to the browser.
function stubAnimate() {
  const played: Played[] = []
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    let finish!: () => void
    const finished = new Promise<void>(resolve => { finish = resolve })
    const cancel = vi.fn(), pause = vi.fn(), play = vi.fn()
    played.push({ el: this, frames, options, cancel, pause, play, finish })
    return { finished, ready: Promise.resolve(), cancel, pause, play } as unknown as Animation
  } })
  return played
}
// Controllable reduced-motion and touch-screen preferences with real change notifications. The
// fire flickers only on touch screens, so the media default to a phone that allows motion.
function mediaPreferences({ reduce = false, touch = true } = {}) {
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() { return query.includes('reduce') ? reduce : query.includes('pointer: coarse') ? touch : query.includes('min-width') },
    media: query, onchange: null,
    addListener: (l: () => void) => listeners.add(l), removeListener: (l: () => void) => listeners.delete(l),
    addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    dispatchEvent: () => true,
  }))
  const notify = () => listeners.forEach(listener => listener())
  return { reduce: (next: boolean) => { reduce = next; notify() }, touch: (next: boolean) => { touch = next; notify() } }
}
const motionPreference = (reduce: boolean) => mediaPreferences({ reduce }).reduce
// The drawing of the wall that the document shows: dim edge light under a flickering fire, the resting fire otherwise.
const stoneStyles = () => [...document.querySelectorAll('style')].map(style => style.textContent ?? '').join('')
const showsWall = (fire: Parameters<typeof stoneWallImage>[1]) => stoneStyles().includes(stoneWallImage(appTheme.palette.stone, fire))
const RESTING_WALL = { dim: .03, bright: 1, blend: .42 }
const lightLayers = () => [...document.querySelectorAll<HTMLElement>('[data-stone-firelight] > *')]
/**
 * #490: the signed-out entry shows the same wall during the initial session check. Once the page has taken over,
 * the entry's fire must have stopped; only the page's own animations stay recorded.
 */
function dropEntryFire(played: Played[]) {
  const left = played.filter(({ el }) => !el.isConnected)
  left.forEach(animation => expect(animation.cancel).toHaveBeenCalled())
  played.splice(0, played.length, ...played.filter(({ el }) => el.isConnected))
}
const animatedLayers = () => lightLayers().filter(layer => !layer.hasAttribute('data-firelight-joints'))
const opacities = (played: Played) => played.frames.map(frame => Number(frame.opacity))
// jsdom drops the wall's background shorthand (it cannot parse `round()`): read the emitted style text instead.
const styleText = (element: Element) => [...document.querySelectorAll('style')].map(style => style.textContent ?? '')
  .filter(css => [...element.classList].some(name => css.includes(`.${name}{`))).join('')

test('the stone wall is lit by firelight layers behind the content that leave with the wall (#451)', async () => {
  setup()
  mediaPreferences()
  stubAnimate()
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  const light = document.querySelector('[data-stone-firelight]')!
  expect(light).toHaveAttribute('aria-hidden', 'true')
  // Outside the app root, so nothing in the page can be lit or covered by it.
  expect(light.parentElement).toBe(document.body)
  const edges = [...document.querySelectorAll<HTMLElement>('[data-firelight-edges]')]
  const glows = [...document.querySelectorAll<HTMLElement>('[data-firelight-glow]')]
  const joints = document.querySelector<HTMLElement>('[data-firelight-joints]')!
  // Two wall regions flicker out of step; the mortar lies above the glows, so the joints stay dark.
  expect(edges).toHaveLength(2)
  expect(glows).toHaveLength(2)
  expect(lightLayers()).toEqual([...edges, ...glows, joints])
  for (const layer of lightLayers()) {
    expect(layer).toBeEmptyDOMElement()
    expect(layer).toHaveStyle({ zIndex: '-1', pointerEvents: 'none' })
  }
  // The bright wall and the mortar scroll with the document; the glows stay where the fireplace is.
  for (const layer of [...edges, joints]) expect(layer).toHaveStyle({ position: 'absolute' })
  for (const layer of glows) expect(layer).toHaveStyle({ position: 'fixed' })
  // The bright wall is a bitmap, rasterized once at the tile's pixel size, and shows once it is ready.
  await waitFor(() => edges.forEach(edge => expect(getComputedStyle(edge).visibility).not.toBe('hidden')))
  for (const edge of edges) expect(styleText(edge)).toContain('url("blob:bright-wall")')
  expect(rasterizeTile).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/svg\+xml,/), { width: 1024, height: 3059 })

  // The game editor has no wall (#392): the firelight leaves with it.
  fireEvent.click(screen.getByRole('link', { name: `Spiel erfassen: ${group.name}, ${group.id}` }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  expect(document.querySelector('[data-stone-firelight]')).toBeNull()
})

test('the fire flickers as compositor animations of opacity alone, continued segment after segment (#451)', async () => {
  setup()
  motionPreference(false)
  const played = stubAnimate()
  const view = renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  dropEntryFire(played)
  await waitFor(() => expect(played).toHaveLength(4))
  expect(played.map(({ el }) => el)).toEqual(animatedLayers())
  for (const animation of played) {
    // Only opacity: software renderers repaint a moving layer, so even the glows stay in place.
    expect(animation.frames.every(frame => Object.keys(frame).join() === 'opacity')).toBe(true)
    expect(animation.frames.length).toBeGreaterThan(300)
    // Waits for page transitions recognise and skip the never-ending fire by its id.
    expect(animation.options).toMatchObject({ fill: 'forwards', id: 'stone-firelight' })
    const levels = opacities(animation)
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...levels)).toBeLessThanOrEqual(1)
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(.2)
  }
  // The two wall regions do not flicker in lockstep.
  const [left, right] = played.map(opacities)
  expect(left.filter((level, i) => Math.abs(level - right[i]) > .1).length).toBeGreaterThan(left.length / 10)

  // When a segment ends, the next one continues from its last light level.
  played[0].finish()
  await waitFor(() => expect(played).toHaveLength(8))
  played.slice(4).forEach((next, i) => expect(opacities(next)[0]).toBeCloseTo(opacities(played[i]).at(-1)!, 6))

  view.unmount()
  played.slice(4).forEach(animation => expect(animation.cancel).toHaveBeenCalled())
  expect(document.querySelector('[data-stone-firelight]')).toBeNull()
})

test('with reduced motion the firelight rests, also after a live change of the preference (#451)', async () => {
  setup()
  const prefer = motionPreference(true)
  const played = stubAnimate()
  renderApp(<App />, groupUrl(group.id))
  await screen.findByRole('heading', { name: group.name, level: 2 })
  expect(played).toHaveLength(0)
  // The resting fire is drawn into the wall: the glows rest and there are no bright copies.
  expect(animatedLayers().map(layer => Number(getComputedStyle(layer).opacity))).toEqual([.42, .34])
  expect(showsWall(RESTING_WALL)).toBe(true)
  expect(rasterizeTile).not.toHaveBeenCalled()

  act(() => prefer(false))
  await waitFor(() => expect(played).toHaveLength(4))
  expect(showsWall(.03)).toBe(true)
  act(() => prefer(true))
  await waitFor(() => played.forEach(animation => expect(animation.cancel).toHaveBeenCalled()))
  expect(played).toHaveLength(4)
  expect(document.querySelectorAll('[data-firelight-edges]')).toHaveLength(0)
})

test('a switch to the resting fire after a segment boundary also drops the finished segment (#451)', async () => {
  setup()
  const media = mediaPreferences()
  const played = stubAnimate()
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  dropEntryFire(played)
  await waitFor(() => expect(played).toHaveLength(4))
  played[0].finish()
  await waitFor(() => expect(played).toHaveLength(8))
  // Browsers keep a finished forwards-filling segment until its successor has finished too: once
  // the next segment shows, the finished one is cancelled.
  await waitFor(() => played.slice(0, 4).forEach(animation => expect(animation.cancel).toHaveBeenCalled()))
  played.slice(4).forEach(animation => expect(animation.cancel).not.toHaveBeenCalled())

  act(() => media.reduce(true))
  await waitFor(() => played.forEach(animation => expect(animation.cancel).toHaveBeenCalled()))
  expect(animatedLayers().map(layer => Number(getComputedStyle(layer).opacity))).toEqual([.42, .34])
})

test('the fire flickers only on touch screens and rests on devices with a mouse, also after a live change (#451)', async () => {
  setup()
  const media = mediaPreferences({ touch: false })
  const played = stubAnimate()
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  // A desktop browser shows the steady fire, drawn into the wall: no bright copies, no bitmap and
  // nothing scheduled. Even unchanging, the large masked copies made desktop Firefox stutter.
  expect(played).toHaveLength(0)
  expect(document.querySelectorAll('[data-firelight-edges]')).toHaveLength(0)
  expect(animatedLayers().map(layer => Number(getComputedStyle(layer).opacity))).toEqual([.42, .34])
  for (const layer of animatedLayers()) expect(layer).toHaveStyle({ willChange: 'auto' })
  expect(showsWall(RESTING_WALL)).toBe(true)
  expect(rasterizeTile).not.toHaveBeenCalled()

  act(() => media.touch(true))
  await waitFor(() => expect(played).toHaveLength(4))
  expect(document.querySelectorAll('[data-firelight-edges]')).toHaveLength(2)
  for (const layer of animatedLayers()) expect(layer).toHaveStyle({ willChange: 'opacity' })
  expect(showsWall(.03)).toBe(true)
  expect(rasterizeTile).toHaveBeenCalledTimes(1)
  act(() => media.touch(false))
  await waitFor(() => played.forEach(animation => expect(animation.cancel).toHaveBeenCalled()))
  expect(played).toHaveLength(4)
  expect(document.querySelectorAll('[data-firelight-edges]')).toHaveLength(0)
  expect(showsWall(RESTING_WALL)).toBe(true)
})

test('the bright wall stays hidden until its bitmap is ready (#451)', async () => {
  setup()
  mediaPreferences()
  let ready!: (url: string) => void
  // #490: the entry's wall during the session check rasterizes too; every bitmap arrives late.
  const late = new Promise<string>(resolve => { ready = resolve })
  vi.mocked(rasterizeTile).mockImplementation(() => late)
  onTestFinished(() => { vi.mocked(rasterizeTile).mockImplementation(() => Promise.resolve('blob:bright-wall')) })
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  const edges = [...document.querySelectorAll<HTMLElement>('[data-firelight-edges]')]
  for (const edge of edges) expect(getComputedStyle(edge).visibility).toBe('hidden')
  await act(async () => ready('blob:late-wall'))
  for (const edge of edges) {
    expect(getComputedStyle(edge).visibility).not.toBe('hidden')
    expect(styleText(edge)).toContain('url("blob:late-wall")')
  }
})

test('a hidden page pauses the fire and schedules no further segment until it is shown again (#451)', async () => {
  setup()
  motionPreference(false)
  const played = stubAnimate()
  let hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  renderApp(<App />, '/playgroups')
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  dropEntryFire(played)
  await waitFor(() => expect(played).toHaveLength(4))

  hidden = true
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  played.forEach(animation => expect(animation.pause).toHaveBeenCalledTimes(1))

  hidden = false
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  played.forEach(animation => expect(animation.play).toHaveBeenCalledTimes(1))
  played[0].finish()
  await waitFor(() => expect(played).toHaveLength(8))

  // A segment that starts while the page is hidden starts paused.
  hidden = true
  played[4].finish()
  await waitFor(() => expect(played).toHaveLength(12))
  played.slice(8).forEach(animation => expect(animation.pause).toHaveBeenCalledTimes(1))
})

