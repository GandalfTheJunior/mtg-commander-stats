import type { ButtonHTMLAttributes, MouseEvent, ReactElement, Ref } from 'react'
import { useId } from 'react'
import { keyframes } from '@emotion/react'
import Box from '@mui/material/Box'
import { useTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'
import { Link, type LinkProps } from 'react-router'

/**
 * Wax-seal button (#387), approved for the game editor's add-player and save actions (#388),
 * with a caption and the stamp animation for the parchment dialogs' main actions (#456, #457, #462),
 * and for the selected create, invite and game-recording entry actions (#471), where
 * `WaxSealLink` renders the same seal as a real router link. The look follows the Lounge
 * prototype (#160) without any dependency on Playground code. Colors: `palette.wax`.
 */

export type WaxSealSymbol = 'addPlayer' | 'save' | 'copy' | 'share' | 'create' | 'recordGame' | 'repeatGame' | 'quickProfile' | 'plus' | 'check' | 'leave' | 'trash' | 'recheck' | 'pencil' | 'archive' | 'cancel' | 'key' | 'play'

/** #471: page-heading and card actions use the compact seal, prominent page actions the larger one. */
export const SEAL_COMPACT = 52
export const SEAL_PROMINENT = 80

export type WaxSealButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  symbol: WaxSealSymbol
  /** Accessible name; the seal shows no visible text. */
  label: string
  /** Shows a non-text progress indication and blocks activation. */
  busy?: boolean
  /** Rendered width of the seal graphic in CSS pixels. */
  size?: number
  /** Short visible caption below the seal (#456); without it the seal is icon-only. */
  caption?: string
  /** Presses the seal on like a stamp once, after this many milliseconds (#456); skipped under reduced motion. */
  stampDelay?: number
  /**
   * While busy, keep the button focusable (`aria-disabled` instead of `disabled`) so focus can
   * return to it, and drop activations (#471, the invitation trigger's focus restoration).
   */
  focusableWhileBusy?: boolean
  /** The underlying button, e.g. to return focus to the seal that opened a dialog (#522). */
  ref?: Ref<HTMLButtonElement>
}

export type WaxSealLinkProps = Omit<LinkProps, 'children' | 'aria-label'> & Pick<WaxSealButtonProps, 'symbol' | 'label' | 'size' | 'caption'>

const spin = keyframes({ to: { transform: 'rotate(360deg)' } })
/** #456: the seal comes down larger with a raised shadow, squashes briefly and rests flat. */
export const STAMP_DURATION = 260
/** The share of the stamp after which the seal is fully opaque. */
const STAMP_OPAQUE = 0.35
const stamp = (shadow: string) => keyframes({
  '0%': { opacity: 0, transform: 'translateY(-14px) scale(1.35)', filter: `drop-shadow(-9px 18px 10px ${shadow})` },
  [`${STAMP_OPAQUE * 100}%`]: { opacity: 1 },
  '72%': { transform: 'translateY(1px) scale(.93)', filter: `drop-shadow(-1px 2px 1px ${shadow})` },
  '100%': { opacity: 1, transform: 'none', filter: `drop-shadow(-3px 5px 3px ${shadow})` },
})
const appear = keyframes({ from: { opacity: 0 } })
/** #509: a seal is not hit by the pointer until its stamp has brought it fully onto the paper. */
const untouchable = keyframes({ from: { pointerEvents: 'none' }, to: { pointerEvents: 'none' } })

const inactive = ':disabled, &[aria-disabled="true"]'

function sealSx(wax: Theme['palette']['wax'], caption: string | undefined, stampDelay: number | undefined): SystemStyleObject<Theme> {
  return {
    appearance: 'none', border: 0, bgcolor: 'transparent', color: wax.relief, p: 0.5, m: 0, maxWidth: '100%',
    display: 'inline-grid', placeItems: 'center', alignContent: 'start', minWidth: 44, minHeight: 44, borderRadius: caption ? 2 : '50%',
    cursor: 'pointer', textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
    '& .wax-seal': { display: 'block', overflow: 'visible', filter: `drop-shadow(-3px 5px 3px ${wax.dropShadow})`, transition: 'transform 130ms ease-out, filter 130ms ease-out' },
    '&:not(:disabled, [aria-disabled="true"]):hover .wax-seal, &:focus-visible .wax-seal': { filter: `brightness(1.13) drop-shadow(-3px 5px 3px ${wax.dropShadow})` },
    '&:not(:disabled, [aria-disabled="true"]):active .wax-seal': { transform: 'translateY(2px) scale(.97)', filter: `brightness(.94) drop-shadow(-1px 2px 1px ${wax.dropShadow})` },
    '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
    [`&${inactive}`]: { cursor: 'default' },
    '&:disabled:not([data-busy]) .wax-seal': { filter: 'saturate(.2) brightness(.62)' },
    '& .wax-busy': { display: 'none', transformOrigin: '60px 59px' },
    '&[data-busy] .wax-busy': { display: 'block', animation: `${spin} 1.1s linear infinite` },
    '&[data-busy] .wax-symbol': { opacity: 0.55 },
    // #471: captions wrap between words only, also inside containers that break long words.
    '& .wax-caption': { color: 'text.primary', font: 'inherit', fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.3, mt: 0.25, textAlign: 'center',
      maxWidth: '100%', overflowWrap: 'normal', wordBreak: 'normal', hyphens: 'manual' },
    // #462: keep the busy caption legible despite the global disabled-button fade.
    ...(caption && { '&[data-busy]': { opacity: 1 } }),
    ...(stampDelay !== undefined && {
      animation: `${untouchable} ${stampDelay + STAMP_DURATION * STAMP_OPAQUE}ms`,
      '& > .wax-seal': { animation: `${stamp(wax.dropShadow)} ${STAMP_DURATION}ms cubic-bezier(.55, 0, .7, .4) ${stampDelay}ms backwards` },
      '& > .wax-caption': { animation: `${appear} 120ms ease-out ${stampDelay + STAMP_DURATION * 0.6}ms backwards` },
    }),
    '@media (prefers-reduced-motion: reduce)': {
      '&, & .wax-seal, & .wax-caption': { animation: 'none' },
      '& .wax-seal': { transition: 'none' },
      '&:not(:disabled, [aria-disabled="true"]):active .wax-seal': { transform: 'none' },
      // Static busy state: a full dotted ring instead of a rotating arc.
      '&[data-busy] .wax-busy': { animation: 'none', strokeDasharray: '2 7' },
    },
    // #471: the seal keeps its own colours, so it stays recognisable; captions and focus follow the system colours.
    '@media (forced-colors: active)': {
      '& .wax-seal': { forcedColorAdjust: 'none' },
      '&:focus-visible': { outlineColor: 'Highlight' },
    },
  }
}

export function WaxSealButton({ symbol, label, busy = false, size = 72, caption, stampDelay, focusableWhileBusy = false, disabled, type = 'button', onClick, ...props }: WaxSealButtonProps) {
  const { wax } = useTheme().palette
  const softBusy = busy && focusableWhileBusy
  return <Box component="button" type={type} {...props} aria-label={label} aria-busy={busy || undefined}
    disabled={disabled || (busy && !focusableWhileBusy)} aria-disabled={softBusy || props['aria-disabled']} data-busy={busy || undefined}
    onClick={(event: MouseEvent<HTMLButtonElement>) => {
      if (softBusy) { event.preventDefault(); return }
      onClick?.(event)
    }}
    sx={sealSx(wax, caption, stampDelay)}>
    <SealGraphic symbol={symbol} size={size} />
    {caption && <span className="wax-caption" aria-hidden="true">{caption}</span>}
  </Box>
}

/**
 * The same seal as a real router link (#471): modifier-click, opening in a new tab and the
 * editor's navigation guard keep working. Named by `label`; the caption is visual only.
 */
export function WaxSealLink({ symbol, label, size = 72, caption, ...props }: WaxSealLinkProps) {
  const { wax } = useTheme().palette
  return <Box component={Link} {...props} aria-label={label} sx={sealSx(wax, caption, undefined)}>
    <SealGraphic symbol={symbol} size={size} />
    {caption && <span className="wax-caption" aria-hidden="true">{caption}</span>}
  </Box>
}

function SealGraphic({ symbol, size }: { symbol: WaxSealSymbol; size: number }) {
  const id = useId()
  const { wax } = useTheme().palette
  return <svg className="wax-seal" width={size} height={size * 128 / 120} viewBox="0 0 120 128" aria-hidden="true" focusable="false">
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
      {symbols[symbol]}
    </g>
    <circle className="wax-busy" cx="60" cy="59" r="43" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"
      strokeDasharray="70 200" />
  </svg>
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

/** Two overlapping sheets: the front one whole, the back one peeking out at the upper left. */
function CopySymbol() {
  return <>
    <path d="M52 47 H74 Q78 47 78 51 V75 Q78 79 74 79 H52 Q48 79 48 75 V51 Q48 47 52 47 Z" />
    <path d="M40 67 V43 Q40 39 44 39 H66" />
  </>
}

/** An open box with an arrow rising out of it. */
function ShareSymbol() {
  return <>
    <path d="M60 64 V34 M50 44 L60 34 L70 44" />
    <path d="M51 53 H46 Q42 53 42 57 V78 Q42 82 46 82 H74 Q78 82 78 78 V57 Q78 53 74 53 H69" />
  </>
}

/** A bold "+", as the former icon buttons of the create actions (#471). */
function CreateSymbol() {
  return <path d="M60 39 V79 M40 59 H80" strokeWidth="5" />
}

/** A quill writing a short line: recording a game (#471). */
function RecordGameSymbol() {
  return <>
    <path d="M83 33 C68 37 55 49 50 69 C63 66 77 55 83 33 Z" />
    <path d="M50 69 L43 79 M66 47 L50 69" />
    <path d="M57 82 H79" />
  </>
}

/** Two arrows chasing each other in a circle: another game with the same players (#471). */
function RepeatGameSymbol() {
  return <>
    <path d="M41 55 A19 19 0 0 1 76 47 M77 35 V48 H64" />
    <path d="M79 63 A19 19 0 0 1 44 71 M43 83 V70 H56" />
  </>
}

/** A person, like the add-player relief, with a small lightning bolt for the quick profile (#471). */
function QuickProfileSymbol() {
  return <>
    <circle cx="53" cy="50" r="9" />
    <path d="M35 80 C35 69 43 63 53 63 C63 63 71 69 71 80" />
    <path d="M84 28 L76 40 H84 L76 52" />
  </>
}

/** A plain "+" (#457: create, new link). */
function PlusSymbol() {
  return <path d="M60 38 V80 M39 59 H81" />
}

/** A check mark (#457: confirm, understood, accept). */
function CheckSymbol() {
  return <path d="M40 60 L54 74 L81 45" />
}

/** A door ajar with an arrow leaving through it (#457: leave the playgroup). */
function LeaveSymbol() {
  return <>
    <path d="M62 40 H46 Q42 40 42 44 V76 Q42 80 46 80 H62" />
    <path d="M56 60 H82 M74 52 L82 60 L74 68" />
  </>
}

/** A trash can with lid, handle and two ribs (#457: remove, delete, revoke). */
function TrashSymbol() {
  return <>
    <path d="M40 45 H80 M53 45 V40 Q53 37 56 37 H64 Q67 37 67 40 V45" />
    <path d="M45 45 L48 78 Q48.5 81 51.5 81 H68.5 Q71.5 81 72 78 L75 45" />
    <path d="M55 54 V72 M65 54 V72" />
  </>
}

/** A circular arrow (#457: check the state again). */
function RecheckSymbol() {
  return <>
    <path d="M79 52 A20 20 0 1 0 80 64" />
    <path d="M81 38 V52 H67" />
  </>
}

/** A pencil lying diagonally, tip at the lower left, with its ferrule line (#462). */
function PencilSymbol() {
  return <>
    <path d="M41 79 L44 67 L69 42 Q73 38 77 42 L79 44 Q83 48 79 52 L54 77 Z" />
    <path d="M64 47 L74 57 M44 67 L54 77" />
  </>
}

/** An archive box: a lid over a box with a handle slot (#462). */
function ArchiveSymbol() {
  return <>
    <path d="M41 37 H79 Q82 37 82 40 V46 Q82 49 79 49 H41 Q38 49 38 46 V40 Q38 37 41 37 Z" />
    <path d="M42 49 V78 Q42 81 45 81 H75 Q78 81 78 78 V49" />
    <path d="M53 60 H67" />
  </>
}

/** A key lying diagonally: ring bow at the upper left, shaft with two bits towards the lower right (#490: sign in). */
function KeySymbol() {
  return <>
    <circle cx="47" cy="47" r="11" />
    <path d="M55 55 L81 81 M75 75 L69 81 M68 68 L63 73" />
  </>
}

/** A triangle pointing right (#581: start a game now). */
function PlaySymbol() {
  return <path d="M49 38 L80 59 L49 80 Z" />
}

const symbols: Record<WaxSealSymbol, ReactElement> = {
  addPlayer: <AddPlayerSymbol />, save: <SaveSymbol />, copy: <CopySymbol />, share: <ShareSymbol />,
  create: <CreateSymbol />, recordGame: <RecordGameSymbol />, repeatGame: <RepeatGameSymbol />, quickProfile: <QuickProfileSymbol />,
  plus: <PlusSymbol />, check: <CheckSymbol />, leave: <LeaveSymbol />, trash: <TrashSymbol />, recheck: <RecheckSymbol />,
  pencil: <PencilSymbol />, archive: <ArchiveSymbol />, cancel: <path d="M45 44 L75 74 M75 44 L45 74" />,
  key: <KeySymbol />, play: <PlaySymbol />,
}
