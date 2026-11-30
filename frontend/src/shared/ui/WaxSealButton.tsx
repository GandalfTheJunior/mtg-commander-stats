import type { ButtonHTMLAttributes } from 'react'
import { useId } from 'react'
import { keyframes } from '@emotion/react'
import Box from '@mui/material/Box'

/**
 * Icon-only wax-seal button: design candidate for the game editor actions (#387).
 * Not yet approved for production and not used by any screen. The look follows
 * the Lounge prototype (#160, src/playground/WaxSealButton.tsx) without its
 * visible label or any dependency on Playground code.
 *
 * The wax colors stay local until the PO approves the design; shared theme
 * tokens follow with the adoption in the game editor (#388).
 */
const wax = {
  rimHighlight: '#F58B77',
  rimLight: '#A7273E',
  rimDeep: '#580D20',
  rimMid: '#9C2336',
  rimShadow: '#3E0A17',
  rimWarm: '#D85C53',
  outline: '#3B0915',
  bezel: '#430B19',
  bezelEdge: '#ED8B70',
  coreLight: '#902336',
  coreDeep: '#500E20',
  coreEdge: '#BA4850',
  innerRing: '#E1A16E',
  relief: '#F1CB8E',
  reliefShadow: '#310713',
  dropShadow: '#10060BB3',
}

export type WaxSealSymbol = 'addPlayer' | 'save'

export type WaxSealButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  symbol: WaxSealSymbol
  /** Accessible name; the seal shows no visible text. */
  label: string
  /** Shows a non-text progress indication and blocks activation. */
  busy?: boolean
  /** Rendered width of the seal graphic in CSS pixels. */
  size?: number
}

const spin = keyframes({ to: { transform: 'rotate(360deg)' } })

export function WaxSealButton({ symbol, label, busy = false, size = 72, disabled, type = 'button', ...props }: WaxSealButtonProps) {
  const id = useId()
  return <Box component="button" type={type} {...props} aria-label={label} aria-busy={busy || undefined}
    disabled={disabled || busy} data-busy={busy || undefined}
    sx={{
      appearance: 'none', border: 0, bgcolor: 'transparent', color: wax.relief, p: 0.5, m: 0,
      display: 'inline-grid', placeItems: 'center', minWidth: 44, minHeight: 44, borderRadius: '50%',
      cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
      '& .wax-seal': { display: 'block', overflow: 'visible', filter: `drop-shadow(-3px 5px 3px ${wax.dropShadow})`, transition: 'transform 130ms ease-out, filter 130ms ease-out' },
      '&:not(:disabled):hover .wax-seal, &:focus-visible .wax-seal': { filter: `brightness(1.13) drop-shadow(-3px 5px 3px ${wax.dropShadow})` },
      '&:not(:disabled):active .wax-seal': { transform: 'translateY(2px) scale(.97)', filter: `brightness(.94) drop-shadow(-1px 2px 1px ${wax.dropShadow})` },
      '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
      '&:disabled': { cursor: 'default' },
      '&:disabled:not([data-busy]) .wax-seal': { filter: 'saturate(.2) brightness(.62)' },
      '& .wax-busy': { display: 'none', transformOrigin: '60px 59px' },
      '&[data-busy] .wax-busy': { display: 'block', animation: `${spin} 1.1s linear infinite` },
      '&[data-busy] .wax-symbol': { opacity: 0.55 },
      '@media (prefers-reduced-motion: reduce)': {
        '& .wax-seal': { transition: 'none' },
        '&:not(:disabled):active .wax-seal': { transform: 'none' },
        // Static busy state: a full dotted ring instead of a rotating arc.
        '&[data-busy] .wax-busy': { animation: 'none', strokeDasharray: '2 7' },
      },
    }}>
    <svg className="wax-seal" width={size} height={size * 128 / 120} viewBox="0 0 120 128" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-rim`} x2=".7" y2="1">
          <stop stopColor={wax.rimHighlight} /><stop offset=".12" stopColor={wax.rimLight} /><stop offset=".35" stopColor={wax.rimDeep} />
          <stop offset=".6" stopColor={wax.rimMid} /><stop offset=".8" stopColor={wax.rimShadow} /><stop offset="1" stopColor={wax.rimWarm} />
        </linearGradient>
        <radialGradient id={`${id}-core`} cx=".35" cy=".25" r=".8">
          <stop stopColor={wax.coreLight} /><stop offset="1" stopColor={wax.coreDeep} />
        </radialGradient>
      </defs>
      <path d="M91 96 Q97 104 96 112 Q95 116 99 119 Q104 123 106 117 Q107 113 102 108 L100 96 M82 103 Q86 109 83 118 Q79 125 85 125 Q92 126 89 119 L90 101" fill={`url(#${id}-rim)`} />
      <path d="M59 6 C69 3 74 11 83 12 C95 12 98 20 101 29 C103 37 112 40 111 51 C110 62 115 67 109 77 C104 85 104 95 94 99 C85 102 82 111 71 110 C62 109 55 115 46 110 C37 106 28 109 23 99 C18 91 9 88 10 77 C10 68 3 63 7 53 C11 44 8 35 17 29 C25 24 25 15 36 14 C47 14 49 6 59 6Z"
        fill={`url(#${id}-rim)`} stroke={wax.outline} strokeWidth="2" />
      <circle cx="60" cy="59" r="45" fill={wax.bezel} stroke={wax.bezelEdge} strokeOpacity=".65" />
      <circle cx="60" cy="59" r="41" fill={`url(#${id}-core)`} stroke={wax.coreEdge} strokeWidth="2" />
      <circle cx="60" cy="59" r="37" fill="none" stroke={wax.innerRing} strokeOpacity=".32" />
      <g className="wax-symbol" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
        style={{ filter: `drop-shadow(0 2px 0 ${wax.reliefShadow})` }}>
        {symbol === 'addPlayer' ? <AddPlayerSymbol /> : <SaveSymbol />}
      </g>
      <circle className="wax-busy" cx="60" cy="59" r="43" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"
        strokeDasharray="70 200" />
    </svg>
  </Box>
}

/** A person (head and shoulders) with a "+" offset to the upper right. */
function AddPlayerSymbol() {
  return <>
    <circle cx="53" cy="50" r="9" />
    <path d="M35 80 C35 69 43 63 53 63 C63 63 71 69 71 80" />
    <path d="M80 30 V46 M72 38 H88" />
  </>
}

/** A floppy disk: body with a clipped corner, metal shutter and label area. */
function SaveSymbol() {
  return <>
    <path d="M43 38 H72 L80 46 V77 Q80 80 77 80 H43 Q40 80 40 77 V41 Q40 38 43 38 Z" />
    <path d="M48 38 V50 H68 V38 M62 42 V46" />
    <path d="M47 80 V64 Q47 62 49 62 H71 Q73 62 73 64 V80" />
  </>
}
