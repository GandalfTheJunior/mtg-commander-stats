import type { Theme } from '@mui/material/styles'
import paperGrain from './parchment/paper-grain.webp'
import rollTop from './parchment/paper-roll-top.svg'
import rollShaft from './parchment/paper-roll-shaft.svg'
import rollBottom from './parchment/paper-roll-bottom.svg'

// The original roll is 24×200 units, drawn 18px wide (0.75px per unit): the top cap covers
// units 0–12 (9px), the bottom cap 186–200 (10.5px), and only the shaft (11–187) stretches.
// The shaft overlaps each cap by one unit, so no seam opens at fractional heights.
export const barrelLayers = [
  `url("${rollTop}") left top / 100% 9px no-repeat`,
  `url("${rollBottom}") left bottom / 100% 10.5px no-repeat`,
  `url("${rollShaft}") left 8.25px / 100% calc(100% - 18px) no-repeat`,
].join(', ')

// Irregular paper edge from the playground parchment study (#165); the rim colour shows through the gaps.
const tornEdge = 'polygon(0 .8%, 4% 1.4%, 8% 0, 13% 1%, 19% .3%, 24% 1.2%, 31% .2%, 39% 1%, 48% 0, 57% 1.1%, 63% .4%, 72% 1%, 80% .2%, 89% 1.2%, 96% 0, 100% 1%, 99.7% 19%, 100% 35%, 99.6% 51%, 100% 68%, 99.6% 86%, 100% 99%, 95% 98.7%, 89% 100%, 82% 99%, 73% 99.6%, 66% 98.7%, 57% 100%, 49% 99%, 41% 99.7%, 33% 98.7%, 24% 100%, 16% 99%, 9% 99.8%, 3% 98.8%, 0 100%, .4% 82%, 0 68%, .4% 50%, 0 36%, .3% 17%)'

/**
 * The sheet's paint shared by cards and dialogs (#456): edge colour, rim, shadow and, in `::before`, the grain
 * clipped to the torn edge. Content must sit above `::before`; the caller arranges stacking.
 */
export function parchmentPaper(theme: Theme) {
  return {
    bgcolor: 'parchment.edge', border: '1px solid', borderColor: 'parchment.rim', borderRadius: '5px 8px 5px 7px',
    boxShadow: '-2px -2px 8px #130b0b33, 0 4px 9px rgb(0 0 0 / .28)',
    // Grain sheet below the content; a single stretched image avoids tile seams and runtime filters.
    '&::before': {
      content: '""', position: 'absolute', inset: '-1px', borderRadius: 'inherit', pointerEvents: 'none',
      clipPath: tornEdge, background: `url("${paperGrain}") center / 100% 100% no-repeat ${theme.palette.parchment.surface}`,
      boxShadow: `inset 0 0 2px ${theme.palette.parchment.rim}, inset 0 1px 1px #fff1d380`,
    },
  } as const
}

/**
 * The same paint for a sheet that rolls (#543). The sheet element carries the roll and moves; it keeps only a
 * transparent border, so its layout is unchanged. `::after` paints the edge colour, rim and shadow and `::before` the
 * grain, so both can move against the sheet and the paper stays still on screen. The caller stacks `::after` below
 * `::before` and both below the content.
 */
export function rollingParchmentPaper(theme: Theme) {
  const { bgcolor, border, borderColor, borderRadius, boxShadow, '&::before': grain } = parchmentPaper(theme)
  return {
    border, borderColor: 'transparent', borderRadius, bgcolor: 'transparent', backgroundImage: 'none', boxShadow: 'none',
    '&::before': grain,
    '&::after': { content: '""', position: 'absolute', inset: '-1px', borderRadius: 'inherit', pointerEvents: 'none', bgcolor, border, borderColor, boxShadow },
  } as const
}
