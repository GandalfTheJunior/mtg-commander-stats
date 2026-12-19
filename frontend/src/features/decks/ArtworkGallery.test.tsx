import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { deck, deckApi, showDeckApp } from '../../test/deckFixtures'
import { savedCommander } from '../../test/commanderFixtures'
import { response, uid } from '../../test/gameFixtures'
import type { Artwork, Deck, SavedCommander, SavedCompanion } from './api'

const first = { ...savedCommander('First'), requiresChosenColor: true, chosenColor: 'R' as const,
  effectiveColorIdentity: ['R' as const], artCropUrl: 'https://cards.scryfall.io/art_crop/current.jpg' }
const second = { ...savedCommander('Second'), position: 2, oracleId: uid(402), scryfallCardId: uid(302), selectionRef: { scryfallCardId: uid(302), gameplayFaceIndex: 1 },
  artCropUrl: 'https://cards.scryfall.io/art_crop/second.jpg' }
const pair: Deck = { ...deck, commanders: [first, second], colorIdentity: ['R'], everUsed: true, archived: true }
// A single artwork keeps the immediate one-card gallery (#431).
const solo: Deck = { ...pair, commanders: [first] }
const option: Artwork = { scryfallCardId: uid(303), artworkFaceIndex: 1, artCropUrl: 'https://cards.scryfall.io/art_crop/back.jpg',
  artist: 'Back Artist', illustrationId: uid(501), scryfallUri: 'https://scryfall.com/card/test' }
const galleryPath = (slot: SavedCommander = first) => `/api/scryfall/cards/${slot.scryfallCardId}/artworks${'gameplayFaceIndex' in slot.selectionRef ? `?gameplayFaceIndex=${slot.selectionRef.gameplayFaceIndex}` : ''}`
const writePath = (position = 1) => `/api/decks/${deck.id}/commanders/${position}/artwork`
const withArt = (base: Deck, position = 1, art: Artwork = option): Deck => ({ ...base, commanders: base.commanders.map(slot => slot.position !== position ? slot : {
  ...slot, ...art, selectionRef: { ...slot.selectionRef, scryfallCardId: art.scryfallCardId },
}) })
const updated = (position = 1) => withArt(solo, position)
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail }); return { promise, resolve, reject } }
async function open(name = deck.name) {
  // The fixture deck is archived; its cards live in the collapsed archive section. The first load renders the whole
  // app and its deck list, which can exceed the default 1s under parallel CI load (#431 burn-in), so allow 5s here.
  const archive = await screen.findByRole('button', { name: 'Archivierte Decks' }, { timeout: 5000 })
  if (archive.getAttribute('aria-expanded') === 'false') fireEvent.click(archive)
  const trigger = await screen.findByRole('button', { name: `Artwork ändern: ${name}` })
  fireEvent.click(trigger)
  return { trigger, dialog: await screen.findByRole('dialog') }
}
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

test.each(['/decks'])('%s single artwork: the pencil opens the unchanged gallery that commits exactly once after acknowledgement, then refreshes across views', async path => {
  const api = deckApi([solo])
  api.next(galleryPath(), () => response([option]))
  const pending = deferred<Response>()
  api.next(writePath(), () => pending.promise, 'PUT')
  showDeckApp(path)
  const { trigger, dialog } = await open()
  expect(dialog).toHaveAccessibleName(`Artwork für ${first.name} ändern`)
  const choice = await within(dialog).findByRole('button', { name: /Illustration 1, Seite 2 von Back Artist auswählen/ })
  expect(trigger.closest('button')?.parentElement?.closest('button')).toBeNull()
  expect(window.location.pathname).toBe(path)
  expect(within(dialog).queryByRole('button', { name: /Übernehmen|Speichern/ })).not.toBeInTheDocument()
  fireEvent.click(choice); fireEvent.click(choice)
  await screen.findByRole('status', { name: '' })
  expect(choice).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Schließen' })).toBeDisabled()
  expect(within(dialog).getByRole('status')).toHaveTextContent('Artwork wird gespeichert')
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([url, init]) => url === writePath() && init?.method === 'PUT')).toHaveLength(1))
  const write = api.fetchMock.mock.calls.find(([url, init]) => url === writePath() && init?.method === 'PUT')!
  expect(JSON.parse(write[1]!.body as string)).toEqual({ scryfallCardId: option.scryfallCardId, artworkFaceIndex: 1 })
  expect(write[1]?.headers).toMatchObject({ 'X-CSRF-TOKEN': 'deck-token' })
  expect(api.state.decks[0]).toEqual(solo)
  api.state.decks = [updated()]
  await act(async () => pending.resolve(response(api.state.decks[0])))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(screen.getByRole('img', { name: 'Illustration für First', hidden: true })).toHaveAttribute('src', option.artCropUrl)
  fireEvent.click(screen.getByRole('link', { name: 'Playgroups' }))
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  expect(screen.queryByRole('img', { name: 'Illustration für First', hidden: true })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Decks' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Archivierte Decks' }))
  expect(await screen.findByRole('img', { name: 'Illustration für First', hidden: true })).toHaveAttribute('src', option.artCropUrl)
  api.next(galleryPath(updated().commanders[0]), () => response([{ ...option, artworkFaceIndex: null }]))
  await open()
  expect(await screen.findByRole('button', { name: /Illustration 1 von Back Artist/ })).toBeInTheDocument()
})

test('confirmed failure retains previous art, permits immediate retry, and top-level image omits the selector', async () => {
  const api = deckApi([solo]); const top = { ...option, artworkFaceIndex: null }
  api.next(galleryPath(), () => response([top]))
  api.next(writePath(), () => response({ detail: 'Scryfall unavailable' }, 503), 'PUT')
  showDeckApp(); await open()
  const choice = await screen.findByRole('button', { name: /Illustration 1 von Back Artist/ })
  fireEvent.click(choice)
  expect(await screen.findByRole('alert')).toHaveTextContent('Scryfall unavailable')
  expect(choice).toBeEnabled()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(api.state.decks[0]).toEqual(solo)
  const next = updated(); next.commanders[0].artworkFaceIndex = null
  api.next(writePath(), () => response(next), 'PUT')
  fireEvent.click(choice)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  const writes = api.writes().filter(([path]) => path === writePath())
  expect(writes).toHaveLength(2)
  expect(JSON.parse(writes[1][1]!.body as string)).toEqual({ scryfallCardId: option.scryfallCardId })
})

test.each([true, false])('uncertain write reconciles authoritative state before success or another choice (committed=%s)', async committed => {
  const api = deckApi([solo])
  api.next(galleryPath(), () => response([option]))
  api.next(writePath(), () => Promise.reject(new TypeError('Network lost')), 'PUT')
  showDeckApp(); await open()
  const choice = await screen.findByRole('button', { name: /Illustration 1, Seite 2/ })
  const read = deferred<Response>()
  api.next('/api/decks', () => read.promise)
  fireEvent.click(choice)
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Gespeichertes Artwork wird geprüft'))
  expect(choice).toBeDisabled()
  await act(async () => read.reject(new Error('Still offline')))
  expect(await screen.findByRole('alert')).toHaveTextContent('Speicherergebnis ist unklar')
  expect(choice).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Schließen' })).toBeDisabled()
  api.state.decks = [committed ? updated() : solo]
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen' }))
  if (committed) await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  else {
    expect(await screen.findByRole('alert')).toHaveTextContent('Stand wurde geprüft')
    expect(choice).toBeEnabled()
  }
  expect(api.writes().filter(([url]) => url === writePath())).toHaveLength(1)
})

test('loading, empty, request retry, missing or broken imagery, current option and close make no accidental writes', async () => {
  const api = deckApi([solo]); const pending = deferred<Response>()
  api.next(galleryPath(), () => pending.promise)
  showDeckApp(); const { trigger } = await open()
  expect(screen.getByRole('status')).toHaveTextContent('Artworks werden geladen')
  await act(async () => pending.resolve(response({}, 503)))
  expect(await screen.findByRole('alert')).toHaveTextContent('Artworks konnten nicht geladen')
  api.next(galleryPath(), () => response([{ ...option, artCropUrl: null }]))
  fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' }))
  expect(await screen.findByText('Keine verfügbaren Illustrationen gefunden.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(trigger).toHaveFocus())
  api.next(galleryPath(), () => response([first]))
  await open()
  const choice = await screen.findByRole('button', { name: /Illustration 1 auswählen/ })
  expect(choice).toHaveAttribute('aria-pressed', 'true')
  fireEvent.error(within(choice).getByRole('img'))
  expect(within(choice).getByText('Bild nicht verfügbar')).toBeInTheDocument()
  fireEvent.click(choice)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api.writes()).toHaveLength(0)
})

test('retired gallery ignores late writes and authentication failures after route changes', async () => {
  const api = deckApi([solo]); const pending = deferred<Response>()
  api.next(galleryPath(), () => response([option])); api.next(writePath(), () => pending.promise, 'PUT')
  showDeckApp(); await open(); fireEvent.click(await screen.findByRole('button', { name: /Illustration 1, Seite 2/ }))
  await waitFor(() => expect(api.writes().filter(([url]) => url === writePath())).toHaveLength(1))
  act(() => { window.history.pushState(null, '', '/playgroups'); window.dispatchEvent(new PopStateEvent('popstate')) })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await act(async () => pending.resolve(response({}, 401)))
  expect(screen.getByRole('banner')).toBeInTheDocument()
  expect(window.location.pathname).toBe('/playgroups')
})

test.each(['deleted', 'replaced'])('single artwork reconciles an authoritative %s conflict without trapping the dialog or resending the write', async conflict => {
  const api = deckApi([solo])
  api.next(galleryPath(), () => response([option]))
  api.next(writePath(), () => Promise.reject(new TypeError('Response lost')), 'PUT')
  showDeckApp()
  const { trigger, dialog } = await open()
  const choice = await within(dialog).findByRole('button', { name: /Illustration 1, Seite 2/ })
  const authoritative: Deck[] = conflict === 'deleted' ? [] : [{ ...solo, name: 'Fresh deck', commanders: [{ ...first, oracleId: uid(450), name: 'Replacement Commander' }] }]
  api.next('/api/decks', () => response(authoritative))
  fireEvent.click(choice)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Deckliste ist aktualisiert')
  expect(choice).toBeDisabled()
  expect(within(dialog).queryByRole('button', { name: 'Gespeicherten Stand prüfen' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: `${solo.name} bearbeiten`, hidden: true })).not.toBeInTheDocument()
  if (conflict === 'replaced') expect(screen.getByRole('button', { name: 'Fresh deck bearbeiten', hidden: true })).toHaveTextContent('Replacement Commander')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  if (conflict === 'replaced') await waitFor(() => expect(trigger).toHaveFocus())
  else await waitFor(() => expect(screen.getByRole('heading', { name: 'Meine Decks' })).toHaveFocus())
  expect(api.writes().filter(([url]) => url === writePath())).toHaveLength(1)
})

// --- Multi-artwork gallery (#431) ---

const companion: SavedCompanion = { oracleId: uid(410), name: 'Obosh', selectionRef: { scryfallCardId: uid(310) }, scryfallCardId: uid(310),
  colorIdentity: ['R'], artworkFaceIndex: null, artCropUrl: 'https://cards.scryfall.io/art_crop/obosh.jpg', illustrationId: null, artist: null, scryfallUri: null }
const trio: Deck = { ...pair, companion }
const companionPath = `/api/decks/${deck.id}/companion/artwork`
const companionOption: Artwork = { ...option, scryfallCardId: uid(311), artworkFaceIndex: null, artCropUrl: 'https://cards.scryfall.io/art_crop/obosh-alt.jpg', artist: 'Companion Artist' }
const header = (dialog: HTMLElement, role: 'Commander' | 'Companion', name: string) => within(dialog).getByRole('button', { name: new RegExp(`^${role}( · geändert)? ${name}$`) })
async function pickIn(dialog: HTMLElement, role: 'Commander' | 'Companion', name: string, label: RegExp) {
  fireEvent.click(header(dialog, role, name))
  fireEvent.click(await within(dialog).findByRole('button', { name: label }))
  await waitFor(() => expect(header(dialog, role, name)).toHaveAttribute('aria-expanded', 'false'))
}

test('multiple artworks: collapsed sections, one expanded at a time, draft choices, nothing written until "Fertig"', async () => {
  const api = deckApi([trio])
  api.next(galleryPath(second), () => response([second, option]))
  api.next(galleryPath(), () => response([first]))
  showDeckApp()
  const { trigger, dialog } = await open()
  expect(dialog).toHaveAccessibleName(`Artworks für ${deck.name} ändern`)
  expect(within(dialog).getByText(/erst mit „Fertig“ gespeichert/)).toBeInTheDocument()
  const headers = [header(dialog, 'Commander', 'First'), header(dialog, 'Commander', 'Second'), header(dialog, 'Companion', 'Obosh')]
  for (const item of headers) expect(item).toHaveAttribute('aria-expanded', 'false')
  expect(within(dialog).getAllByRole('heading', { level: 3 }).map(item => item.textContent)).toEqual(['CommanderFirst', 'CommanderSecond', 'CompanionObosh'])
  expect(api.fetchMock.mock.calls.some(([url]) => url.includes('/artworks'))).toBe(false)
  fireEvent.click(headers[1])
  expect(headers[1]).toHaveAttribute('aria-expanded', 'true')
  const choice = await within(dialog).findByRole('button', { name: /Illustration 2, Seite 2 von Back Artist auswählen/ })
  fireEvent.click(headers[0])
  expect(headers[0]).toHaveAttribute('aria-expanded', 'true')
  expect(headers[1]).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(headers[1])
  fireEvent.click(choice)
  await waitFor(() => expect(headers[1]).toHaveAttribute('aria-expanded', 'false'))
  for (const item of headers) expect(item).toHaveAttribute('aria-expanded', 'false')
  await waitFor(() => expect(headers[1]).toHaveFocus())
  expect(headers[1]).toHaveAccessibleName('Commander · geändert Second')
  expect(api.writes()).toHaveLength(0)
  // Choosing the saved artwork again removes the pending change for that card.
  fireEvent.click(headers[1])
  fireEvent.click(within(dialog).getByRole('button', { name: /^Illustration 1 / }))
  await waitFor(() => expect(header(dialog, 'Commander', 'Second')).toHaveAccessibleName('Commander Second'))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(api.writes()).toHaveLength(0)
})

test.each(['Abbrechen', 'Escape'])('multiple artworks: %s discards every pending choice without a request', async how => {
  const api = deckApi([pair])
  api.next(galleryPath(), () => response([first, option]))
  showDeckApp()
  const { trigger, dialog } = await open()
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  if (how === 'Escape') fireEvent.keyDown(dialog, { key: 'Escape' })
  else fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(api.writes()).toHaveLength(0)
  expect(api.state.decks[0]).toEqual(pair)
})

test('multiple artworks: "Fertig" writes only the changed cards one after another, then updates the list and closes', async () => {
  const api = deckApi([trio])
  api.next(galleryPath(), () => response([first, option]))
  api.next(`/api/scryfall/cards/${companion.scryfallCardId}/artworks`, () => response([companion, companionOption]))
  const firstWrite = deferred<Response>()
  api.next(writePath(1), () => firstWrite.promise, 'PUT')
  const afterFirst = withArt(trio)
  const afterBoth: Deck = { ...afterFirst, companion: { ...companion, ...companionOption, selectionRef: { scryfallCardId: companionOption.scryfallCardId } } }
  api.next(companionPath, () => response(afterBoth), 'PUT')
  showDeckApp()
  const { trigger, dialog } = await open()
  await pickIn(dialog, 'Companion', 'Obosh', /Illustration 2 von Companion Artist/)
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  expect(await within(dialog).findByRole('status')).toHaveTextContent('Artworks werden gespeichert')
  for (const name of ['Fertig', 'Abbrechen']) expect(within(dialog).getByRole('button', { name })).toBeDisabled()
  expect(header(dialog, 'Commander', 'Second')).toBeDisabled()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await waitFor(() => expect(api.writes()).toHaveLength(1))
  await act(async () => firstWrite.resolve(response(afterFirst)))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api.writes().map(([url]) => url)).toEqual([writePath(1), companionPath])
  expect(JSON.parse(api.writes()[0][1]!.body as string)).toEqual({ scryfallCardId: option.scryfallCardId, artworkFaceIndex: 1 })
  expect(JSON.parse(api.writes()[1][1]!.body as string)).toEqual({ scryfallCardId: companionOption.scryfallCardId })
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(await screen.findByRole('img', { name: 'Illustration für First', hidden: true })).toHaveAttribute('src', option.artCropUrl)
  expect(await screen.findByRole('img', { name: 'Illustration für Obosh', hidden: true })).toHaveAttribute('src', companionOption.artCropUrl)
})

test('multiple artworks: a partial failure keeps saved cards, names the unsaved card and "Fertig" retries only the rest', async () => {
  const api = deckApi([pair])
  api.next(galleryPath(), () => response([first, option]))
  api.next(galleryPath(second), () => response([second, { ...option, scryfallCardId: uid(304) }]))
  const afterFirst = withArt(pair)
  api.next(writePath(1), () => response(afterFirst), 'PUT')
  api.next(writePath(2), () => response({ detail: 'Scryfall unavailable' }, 503), 'PUT')
  showDeckApp()
  const { dialog } = await open()
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  await pickIn(dialog, 'Commander', 'Second', /Illustration 2, Seite 2/)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Scryfall unavailable Nicht gespeichert: Second.')
  expect(header(dialog, 'Commander', 'First')).toHaveAccessibleName('Commander First')
  expect(header(dialog, 'Commander', 'Second')).toHaveAccessibleName('Commander · geändert Second')
  expect(screen.getAllByRole('img', { name: 'Illustration für First', hidden: true }).map(img => img.getAttribute('src'))).toContain(option.artCropUrl)
  const final = withArt(afterFirst, 2, { ...option, scryfallCardId: uid(304) })
  api.next(writePath(2), () => response(final), 'PUT')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api.writes().map(([url]) => url)).toEqual([writePath(1), writePath(2), writePath(2)])
})

test.each([true, false])('multiple artworks: an uncertain write reconciles; a choice the server holds counts as saved (committed=%s)', async committed => {
  const api = deckApi([pair])
  api.next(galleryPath(), () => response([first, option]))
  api.next(writePath(1), () => Promise.reject(new TypeError('Network lost')), 'PUT')
  showDeckApp()
  const { dialog } = await open()
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  api.next('/api/decks', () => Promise.reject(new Error('Still offline')))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Speicherergebnis ist unklar')
  for (const name of ['Fertig', 'Abbrechen']) expect(within(dialog).getByRole('button', { name })).toBeDisabled()
  api.state.decks = [committed ? withArt(pair) : pair]
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gespeicherten Stand prüfen' }))
  if (committed) await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  else {
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Stand wurde geprüft. Nicht gespeichert: First.')
    expect(within(dialog).getByRole('button', { name: 'Fertig' })).toBeEnabled()
    expect(header(dialog, 'Commander', 'First')).toHaveAccessibleName('Commander · geändert First')
  }
  expect(api.writes()).toHaveLength(1)
})

test('multiple artworks: an authoritative conflict offers only closing', async () => {
  const api = deckApi([pair])
  api.next(galleryPath(), () => response([first, option]))
  api.next(writePath(1), () => Promise.reject(new TypeError('Response lost')), 'PUT')
  showDeckApp()
  const { dialog } = await open()
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  api.next('/api/decks', () => response([{ ...pair, commanders: [first] }]))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Deckliste ist aktualisiert')
  expect(within(dialog).queryByRole('button', { name: 'Fertig' })).not.toBeInTheDocument()
  expect(header(dialog, 'Commander', 'First')).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api.writes()).toHaveLength(1)
})

test('multiple artworks: an expired session during "Fertig" hands over to sign-in', async () => {
  const api = deckApi([pair])
  api.next(galleryPath(), () => response([first, option]))
  api.next(writePath(1), () => response({}, 401), 'PUT')
  showDeckApp()
  const { dialog } = await open()
  await pickIn(dialog, 'Commander', 'First', /Illustration 2, Seite 2/)
  api.state.user = null
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  expect(api.writes()).toHaveLength(1)
})

function loadImage(image: HTMLElement) {
  Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } })
  fireEvent.load(image)
}

test('framing a saved illustration is independent of discovery, waits for confirmation and survives a rejected save', async () => {
  const api = deckApi([solo])
  api.next(galleryPath(), () => response({}, 503))
  showDeckApp()
  const { dialog } = await open()
  const adjust = within(dialog).getByRole('button', { name: 'Ausschnitt anpassen' })
  expect(adjust).toBeDisabled()
  loadImage(within(dialog).getByRole('img'))
  expect(adjust).toBeEnabled()
  fireEvent.click(adjust)
  const crop = await screen.findByRole('dialog', { name: 'Ausschnitt anpassen' })
  loadImage(within(crop).getByRole('img'))
  fireEvent.click(within(crop).getByRole('button', { name: 'Bild nach unten verschieben' }))
  fireEvent.click(within(crop).getByRole('button', { name: 'Vergrößern' }))
  fireEvent.click(within(crop).getByRole('button', { name: 'Übernehmen' }))
  expect(api.writes()).toHaveLength(0)
  const confirm = within(dialog).getByRole('button', { name: 'Fertig' })
  api.next(writePath(), () => response({ detail: 'Save failed' }, 503), 'PUT')
  fireEvent.click(confirm)
  expect(await within(dialog).findByText('Save failed')).toBeVisible()
  const framing = { artworkPositionX: 0.5, artworkPositionY: 0.45, artworkZoom: 1.1 }
  api.next(writePath(), () => response({ ...solo, commanders: [{ ...first, ...framing }] }), 'PUT')
  fireEvent.click(confirm)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.writes().map(([, init]) => JSON.parse(init!.body as string))).toEqual(
    Array(2).fill({ scryfallCardId: first.scryfallCardId, ...framing }))
})

test('the adjustment action stays disabled when the saved image fails', async () => {
  const api = deckApi([solo])
  api.next(galleryPath(), () => response([]))
  showDeckApp()
  const { dialog } = await open()
  fireEvent.error(within(dialog).getByRole('img'))
  expect(within(dialog).getByRole('button', { name: 'Ausschnitt anpassen' })).toBeDisabled()
  expect(within(dialog).getByRole('img')).toHaveAccessibleName('Keine Illustration für First verfügbar')
})

test('switching illustration faces starts centered and leaves the other saved slots alone', async () => {
  const framed = { ...first, artworkFaceIndex: 0, artworkPositionX: 0.1, artworkPositionY: 0.7, artworkZoom: 2 }
  const front = { ...trio, commanders: [framed, second] }
  const back = { ...option, scryfallCardId: first.scryfallCardId }
  const api = deckApi([front])
  api.next(galleryPath(), () => response([framed, back]))
  showDeckApp()
  const { dialog } = await open()
  await pickIn(dialog, 'Commander', first.name, /Illustration 2, Seite 2/)
  const reset = { artworkPositionX: 0.5, artworkPositionY: 0.5, artworkZoom: 1 }
  api.next(writePath(), () => response(withArt(front, 1, { ...back, ...reset })), 'PUT')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fertig' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.writes().map(([path]) => path)).toEqual([writePath()])
  expect(JSON.parse(api.writes()[0][1]!.body as string)).toEqual({ scryfallCardId: first.scryfallCardId, artworkFaceIndex: 1, ...reset })
})
