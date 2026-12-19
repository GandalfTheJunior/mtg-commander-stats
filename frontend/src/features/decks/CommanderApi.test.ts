import { afterEach, expect, test, vi } from 'vitest'
import { commandersFrom, companionFrom, searchCommanders } from './api'
import { savedCommander } from '../../test/commanderFixtures'
import { response } from '../../test/gameFixtures'

afterEach(() => vi.unstubAllGlobals())

test('partner lookup transmits the full gameplay reference without serializing authoritative identity or capabilities', async () => {
  const card = { ...savedCommander('Face'), thumbnailUrl: null }
  const fetchMock = vi.fn(async () => response([card])); vi.stubGlobal('fetch', fetchMock)
  const controller = new AbortController()
  await searchCommanders('English & name', controller.signal, { ...card.selectionRef, gameplayFaceIndex: 1 })
  expect(fetchMock).toHaveBeenCalledWith(`/api/scryfall/commanders?q=English%20%26%20name&partnerOf=${card.scryfallCardId}&partnerGameplayFaceIndex=1`,
    { credentials: 'same-origin', signal: controller.signal })
})

test.each([undefined, null, {}, { roles: 'PARTNER', partnerWith: [], variants: [] }, { roles: [], partnerWith: [], variants: [1] }])('malformed pairing metadata cannot become selectable (%j)', async pairing => {
  vi.stubGlobal('fetch', vi.fn(async () => response([{ ...savedCommander(), pairing, thumbnailUrl: null }])))
  await expect(searchCommanders('name')).rejects.toThrow('pairing metadata')
})

test('older deck snapshots remain valid and invalid framing triples are rejected for either slot', () => {
  const card = savedCommander()
  expect(commandersFrom([card])[0]).toEqual(card)
  const frame = { artworkPositionX: 0, artworkPositionY: 1, artworkZoom: 3 }
  expect(companionFrom({ ...card, ...frame })).toMatchObject(frame)
  expect(commandersFrom([{ ...card, ...frame }])[0]).toMatchObject(frame)
  for (const invalid of [{ artworkZoom: 1 }, { ...frame, artworkZoom: 3.01 }, { ...frame, artworkPositionY: -1 },
    { ...frame, artworkPositionX: null }, { ...frame, artworkPositionX: '0' }, { ...frame, artworkZoom: NaN }]) {
    expect(() => commandersFrom([{ ...card, ...invalid }])).toThrow('framing')
    expect(() => companionFrom({ ...card, ...invalid })).toThrow('framing')
  }
})
