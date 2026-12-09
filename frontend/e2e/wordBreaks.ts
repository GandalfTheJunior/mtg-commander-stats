import { expect, type Locator, type Page } from '@playwright/test'

export interface MidWordBreak { word: string, text: string }

/**
 * Lists every visible word inside `root` (default: the whole page) whose glyphs render on more
 * than one line, i.e. words broken between letters (#449). A word is a run of letters and digits,
 * so ordinary break opportunities at spaces, hyphens, dashes or punctuation such as "…" are not
 * reported. `allowOverlong` skips words that are wider
 * than the whole line of their column, which user-provided content may break as a last resort.
 */
export async function midWordBreaks(target: Page | Locator, { allowOverlong = true } = {}): Promise<MidWordBreak[]> {
  const root = 'locator' in target && typeof (target as Page).goto === 'function'
    ? (target as Page).locator('body') : target as Locator
  return root.evaluate((element, allow) => {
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
        if (allow) {
          measure.style.font = style.font
          measure.style.letterSpacing = style.letterSpacing
          measure.textContent = match[0]
          // The line the word may use: the nearest block that is not itself a shrinkable flex item,
          // so a row that squeezes its text below the word's width still counts as a defect.
          let block: Element = parent
          const squeezable = (el: Element) => getComputedStyle(el).display.startsWith('inline')
            || (!!el.parentElement && getComputedStyle(el.parentElement).display.endsWith('flex')
              && getComputedStyle(el.parentElement).flexDirection.startsWith('row'))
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
  }, allowOverlong)
}

/** Fails when any word that fits its line is nevertheless broken between letters (#449). */
export async function expectNoMidWordBreaks(target: Page | Locator) {
  expect(await midWordBreaks(target)).toEqual([])
}
