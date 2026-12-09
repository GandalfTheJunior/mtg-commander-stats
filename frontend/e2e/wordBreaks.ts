import { expect, type Locator, type Page } from '@playwright/test'

export interface MidWordBreak { word: string, text: string }

/**
 * Lists every visible word inside `root` (default: the whole page) whose glyphs render on more
 * than one line, i.e. words broken between letters (#449). A word is a run of letters and digits,
 * so ordinary break opportunities at spaces, hyphens, dashes or punctuation such as "…" are not
 * reported. Detection is strict: fixed interface text never qualifies for an exception. Only a word
 * that belongs to one of the given `userText` strings (user-provided content such as a group name)
 * and is wider than the whole line of its column may break, as a last resort.
 */
export async function midWordBreaks(target: Page | Locator, { userText = [] as string[] } = {}): Promise<MidWordBreak[]> {
  const root = 'locator' in target && typeof (target as Page).goto === 'function'
    ? (target as Page).locator('body') : target as Locator
  return root.evaluate((element, userText) => {
    const found: { word: string, text: string }[] = []
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const measure = document.createElement('span')
    measure.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0'
    document.body.append(measure)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement
      if (!parent || !parent.getClientRects().length) continue
      const style = getComputedStyle(parent)
      if (style.visibility !== 'visible') continue
      for (const match of node.textContent!.matchAll(/[\p{L}\p{N}]{2,}/gu)) {
        const range = document.createRange()
        range.setStart(node, match.index)
        range.setEnd(node, match.index + match[0].length)
        const tops = [...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))
        if (new Set(tops.map(top => Math.round(top / 2))).size <= 1) continue
        if (userText.some(text => text.includes(match[0]))) {
          measure.style.font = style.font
          measure.style.letterSpacing = style.letterSpacing
          measure.textContent = match[0]
          // The line the word may use: the nearest block that is not itself a non-growing flex item in a row,
          // so a row that squeezes its text below the word's width still counts as a defect. A growing
          // item (flex: 1) already takes all the room its row leaves, so its width is the line.
          let block: Element = parent
          const squeezable = (el: Element) => getComputedStyle(el).display.startsWith('inline')
            || (!!el.parentElement && getComputedStyle(el.parentElement).display.endsWith('flex')
              && getComputedStyle(el.parentElement).flexDirection.startsWith('row') && getComputedStyle(el).flexGrow === '0')
          while (block.parentElement && squeezable(block)) block = block.parentElement
          const box = getComputedStyle(block)
          const line = block.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight)
          if (measure.getBoundingClientRect().width > line + 0.5) continue
        }
        found.push({ word: match[0], text: (parent.textContent ?? '').trim().slice(0, 80) })
      }
    }
    measure.remove()
    return found
  }, userText)
}

/**
 * Fails when any word is broken between letters (#449), except overlong words of the given
 * user-provided strings, which may break when they are wider than their whole line.
 */
export async function expectNoMidWordBreaks(target: Page | Locator, userText: string[] = []) {
  expect(await midWordBreaks(target, { userText })).toEqual([])
}

export interface ClippedText { text: string, overflow: number }

/**
 * Lists visible text that extends past the box of its nearest clipping ancestor (overflow other
 * than `visible`) or past the viewport, e.g. an unbroken long name that widened its grid track
 * instead of wrapping inside the card (#449). Intentional scroll containers and visually hidden
 * text (1px clip boxes) are ignored.
 */
export async function clippedText(target: Page | Locator): Promise<ClippedText[]> {
  const root = 'locator' in target && typeof (target as Page).goto === 'function'
    ? (target as Page).locator('body') : target as Locator
  return root.evaluate(element => {
    const found: { text: string, overflow: number }[] = []
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement
      if (!parent || !node.textContent!.trim() || !parent.getClientRects().length) continue
      if (getComputedStyle(parent).visibility !== 'visible') continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const text = range.getBoundingClientRect()
      if (!text.width) continue
      let left = 0
      let right = document.documentElement.clientWidth
      let hidden = false
      for (let box = parent as Element | null; box; box = box.parentElement) {
        const style = getComputedStyle(box)
        if (style.overflowX === 'visible') continue
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') { hidden = true; break } // Scrolls on purpose.
        const rect = box.getBoundingClientRect()
        if (rect.width <= 1 || rect.height <= 1) { hidden = true; break } // Visually hidden text.
        left = Math.max(left, rect.left)
        right = Math.min(right, rect.right)
        break
      }
      if (hidden) continue
      const overflow = Math.max(left - text.left, text.right - right)
      if (overflow > 1) found.push({ text: node.textContent!.trim().slice(0, 80), overflow: Math.round(overflow) })
    }
    return found
  })
}

/** Fails when visible text is clipped by its container or the viewport instead of wrapping (#449). */
export async function expectNoClippedText(target: Page | Locator) {
  expect(await clippedText(target)).toEqual([])
}
