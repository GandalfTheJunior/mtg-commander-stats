import type { Theme } from '@mui/material/styles'

/**
 * Maple wood inlay formerly used for the text lying on the game editor's wood table (#409): pale maple
 * letters set flush into the walnut (marquetry), with a fine lengthwise grain, a faint varnish
 * sheen and a thin dark joint around each letter, no shadow, because the inlay is part of the
 * table surface. Drawn with CSS gradients and inline SVG noise clipped to the letters; no
 * images. Colours come from `palette.inlay`.
 *
 * Superseded on 2026-12-08: the editor text now sits on parchment sheets. Retained for reference
 * only, without a production consumer; a new use needs PO approval.
 */

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))

/** Lengthwise grain: noise stretched along the x axis, coloured `colour` where `alpha` keeps it. */
function grain(colour: string, seed: number, alpha: string) {
  const [r, g, b] = rgb(colour)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><filter id="f" x="0" y="0" width="100%" height="100%">'
    + `<feTurbulence type="fractalNoise" baseFrequency="0.008 0.5" numOctaves="3" seed="${seed}" stitchTiles="stitch"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${alpha}"/>`
    + '</filter><rect width="100%" height="100%" filter="url(#f)"/></svg>'
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / 400px 120px repeat`
}

/** Inlaid text: bold serif maple letters. Use for headings and the group name. */
export const inlaid = (theme: Theme) => {
  const { light, base, grain: lines, joint } = theme.palette.inlay
  return {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: 700,
    color: base,
    '@supports ((background-clip: text) or (-webkit-background-clip: text))': {
      color: 'transparent',
      background: [
        // Darker late-wood lines and lighter streaks between them.
        grain(lines, 7, '-3.2 0 0 0 1.75'),
        grain(light, 13, '3 0 0 0 -1.45'),
        `linear-gradient(170deg, ${light}cc, transparent 45%)`,
        `linear-gradient(${base}, ${base})`,
      ].join(', '),
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
    },
    // A thin joint all around the letters, without blur: the inlay is cut into the table.
    filter: [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([x, y]) => `drop-shadow(${x}px ${y}px 0 ${joint})`).join(' '),
    '@media (forced-colors: active)': { color: 'CanvasText', background: 'none', filter: 'none' },
  }
}

/** Small inlaid text (overline, count, hints): the same inlay in the regular weight. */
export const inlaidSmall = (theme: Theme) => ({ ...inlaid(theme), fontWeight: 400 })
