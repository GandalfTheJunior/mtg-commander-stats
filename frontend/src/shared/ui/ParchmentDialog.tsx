import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import Dialog, { type DialogProps } from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import { ThemeProvider, type SxProps, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { rollingParchmentPaper } from './parchmentPaper'
import { closedRollTop, holdClosed, inkHeldAtRest, inkIn, inkOut, paintDown, paintUp, rollTrackSx, sealOff, sheetDown, sheetUp, topRollSx, vanish, verticalWindow, waitPrepared } from './parchmentUnroll'
import { sealActionsSx } from './parchmentDialogSx'
import { WaxSealButton, type WaxSealButtonProps } from './WaxSealButton'
import { INK_FADE, REVEALED_AT_REST, RevealedAt, useStampDelay } from './dialogStamp'

export { INK_FADE }

/** The unroll of the members menu and the initial player cards (#507); dialogs follow their own sequence (#509). */
export const UNROLL_DURATION = 450
/**
 * The longest a dialog whose content is still being prepared (`pending`) waits, invisible behind the dimming backdrop,
 * before its closed roll appears anyway. Content ready by then is in place before the sheet takes its bounds, so the
 * sheet unrolls straight to its final size.
 */
export const PREPARE_LIMIT = 500
/** #509: the dimming backdrop and the closed roll at the bottom, shown before the sheet starts to travel. */
export const CLOSED_HOLD = 100
/** #509: 550 ms of travel and 100 ms of settling of the blank sheet. */
export const TRAVEL_DURATION = 650
/** #548: the blank sheet rolls up in 450 ms. */
export const ROLL_UP_DURATION = 450
/** #509: a revealed dialog fades its content, then rolls down, then leaves. */
export const CLOSE_DURATION = INK_FADE + ROLL_UP_DURATION
/**
 * #548: the roll-up starts briskly, keeps its pace for about two thirds of the way and then decelerates until the roll
 * reaches the bottom edge, so its last frames move only a few pixels instead of ending at full speed.
 */
export const ROLL_UP_EASING = 'cubic-bezier(.5, .55, .65, 1)'
const rollSelector = '& > [data-roll-track] > [data-parchment-roll]'
const ink = '& > :not([data-roll-track])'
// #543: the paper's paint, which moves against the sheet so that the paper stays still while the roll travels.
const paint = '&::before, &::after'
/** #543: a sheet whose roll is not at rest on its top edge: closed at the bottom, travelling or rolling down. */
const rolling = '&:is([data-phase="waiting"], [data-phase="closed"], [data-phase="travel"], [data-rolling-up])'

/**
 * #509: every ordinary opening runs `closed` (a closed roll at the bottom) → `travel` (the blank sheet unrolls and
 * settles) → `reveal` (the content fades in) → `open`. Under reduced motion a dialog opens at `open`, and so it does
 * where the opening cannot follow its animations: without the Web Animations API (jsdom has none).
 */
type Phase = 'waiting' | 'closed' | 'travel' | 'reveal' | 'open'
const hidden = (phase: Phase) => phase === 'waiting' || phase === 'closed' || phase === 'travel'
const followsAnimations = () => typeof document.getAnimations === 'function'

const paperSx = (theme: Theme) => {
  const paper = rollingParchmentPaper(theme)
  return {
    position: 'relative', isolation: 'isolate', overflow: 'visible', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    '&::after': { ...paper['&::after'], zIndex: -2 },
    '& > [data-roll-track]': rollTrackSx,
    [rollSelector]: { ...topRollSx, left: -1, right: -1, overflow: 'clip' },
    // Blank until settled: nothing shows through or takes the pointer.
    '&[data-phase="waiting"], &[data-phase="closed"], &[data-phase="travel"]': { [ink]: { opacity: 0, pointerEvents: 'none' } },
    // Fading in, it is not yet hit by the pointer either (#509: nothing activates before it shows).
    '&[data-phase="reveal"]': { [ink]: { pointerEvents: 'none' } },
    '&[data-phase="waiting"]': { opacity: 0 },
    '@media (forced-colors: active)': { '&::before, & > [data-roll-track] > [data-parchment-roll]': { display: 'none' }, '&::after': { borderColor: 'CanvasText' } },
  } as const
}

const coveredSx = { '& ~ [data-parchment-dialog] > .MuiBackdrop-root': { backgroundColor: 'rgba(0, 0, 0, .25)' } } as const

/** The motion of every phase; under reduced motion a dialog opens at rest and none of it applies. */
const motionSx = {
  // #543: while the roll is not at rest, the sheet carries it on its bottom edge and shows the paper only behind it.
  // Closed, the sheet stands in its own place; it then moves up by transform alone while its paint moves down, so the
  // paper stays still. Its blank content rides along unseen.
  [rolling]: { clipPath: verticalWindow, [rollSelector]: { top: closedRollTop } },
  '&[data-phase="waiting"]': { animation: `${waitPrepared} ${PREPARE_LIMIT}ms` },
  '&[data-phase="closed"]': { animation: `${holdClosed} ${CLOSED_HOLD}ms` },
  '&[data-phase="travel"]': {
    animation: `${sheetUp} ${TRAVEL_DURATION}ms both`,
    [paint]: { animation: `${paintUp} ${TRAVEL_DURATION}ms both` },
  },
  '&[data-phase="reveal"]': { [ink]: { animation: `${inkIn} ${INK_FADE}ms ease-out both` } },
  '&[data-rolling-up]': {
    animation: `${sheetDown} ${ROLL_UP_DURATION}ms ${ROLL_UP_EASING} var(--roll-delay, 0ms) both`,
    [paint]: { animation: `${paintDown} ${ROLL_UP_DURATION}ms ${ROLL_UP_EASING} var(--roll-delay, 0ms) both` },
  },
  // A revealed sheet first lifts its seals and fades its content; a sheet still blank rolls down at once.
  '&[data-rolling-up]:is([data-phase="reveal"], [data-phase="open"])': {
    '--roll-delay': `${INK_FADE}ms`,
    [ink]: { ...inkHeldAtRest, animation: `${inkOut} ${INK_FADE}ms ease-in forwards` },
    '& .wax-seal': { animation: `${sealOff} ${INK_FADE}ms ease-in forwards` },
  },
  // #548: a covered sheet closing beneath another one rests still and disappears at once when that sheet starts to roll up.
  '&[data-vanishing]': { animation: `${vanish} 1ms var(--vanish-delay, 0ms) forwards` },
  '&[data-vanishing="revealed"]': { '--vanish-delay': `${INK_FADE}ms` },
} as const

/**
 * Drives the sheet through its phases once the paper exists (#509) and reverses an interrupted close (#507).
 * Read the outgoing animation only on reversal, before switching keyframes; the sheet and its paint share its lifetime.
 */
function DialogRoll({ open, vanishes, phase, onPhase }: { open: boolean; vanishes: boolean; phase: Phase; onPhase: (phase: Phase) => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const paper = () => ref.current!.parentElement!.parentElement!
  const rollsUp = !open && !vanishes
  useLayoutEffect(() => {
    const sheet = paper()
    if (sheet.hasAttribute('data-rolling-up') === rollsUp) return
    // #548: everything is read before anything is written, so the close forces at most one style and layout pass, and
    // only what the roll-up needs is read: a sheet at rest has no running ink fade and its roll is where it rests.
    const writes: [ElementCSSInlineStyle, string, string | null][] = []
    if (rollsUp) {
      // Ink still fading in and seals not yet stamped leave from where they are instead of jumping back to fully visible.
      const ink = Array.from(sheet.children).filter(child => !child.hasAttribute('data-roll-track')) as HTMLElement[]
      for (const element of ink) {
        writes.push([element, '--fade-from', phase === 'reveal' ? getComputedStyle(element).opacity || '1' : null])
      }
      for (const seal of Array.from(sheet.querySelectorAll<HTMLElement | SVGElement>('.wax-seal'))) {
        const style = getComputedStyle(seal)
        writes.push([seal, '--fade-from', style.opacity || '1'], [seal, '--seal-from', style.transform || 'none'])
      }
    }
    // #543: a sheet whose roll is not at rest leaves from where it and its paint are.
    const moving = sheet.matches('[data-rolling-up], [data-phase="waiting"], [data-phase="closed"], [data-phase="travel"]')
    writes.push([sheet, '--roll-offset', moving ? getComputedStyle(sheet).transform || 'none' : null],
      [sheet, '--paint-offset', moving ? getComputedStyle(sheet, '::after').transform || 'none' : null])
    // #543: the content fading out on a revealed sheet stays where it rests while the sheet stands lifted (`inkHeldAtRest`).
    // #548: its height is kept current while it is revealed; measured here only where that cannot be observed.
    if (rollsUp && !hidden(phase) && !sheet.style.getPropertyValue('--travel')) {
      writes.push([sheet, '--travel', `${sheet.getBoundingClientRect().height}px`])
    }
    for (const [element, property, value] of writes) {
      if (value === null) element.style.removeProperty(property)
      else element.style.setProperty(property, value)
    }
    sheet.toggleAttribute('data-rolling-up', rollsUp)
    // The phase is read when the sheet starts or stops rolling up, not followed while it rolls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollsUp])
  // #548: the revealed sheet's height follows its size after each layout, so starting the roll-up forces no layout.
  const revealed = open && !hidden(phase)
  useEffect(() => {
    if (!revealed || typeof ResizeObserver === 'undefined') return
    const sheet = paper()
    const observer = new ResizeObserver(([entry]) => {
      // Unrounded border-box height: the sheet's own transform percentages use its fractional size.
      const height = entry.borderBoxSize?.[0]?.blockSize ?? sheet.getBoundingClientRect().height
      sheet.style.setProperty('--travel', `${height}px`)
    })
    observer.observe(sheet)
    return () => observer.disconnect()
  }, [revealed])
  // Keep the bounds the sheet had when its closed roll appeared until it has settled: content that arrives meanwhile is
  // laid out inside them and cannot resize, restart or skip the unroll. The settled sheet takes its content's size.
  // While it still waits for its content, the invisible sheet follows the content's size.
  const locked = phase === 'closed' || phase === 'travel'
  useLayoutEffect(() => {
    const sheet = paper()
    if (!locked) {
      for (const property of ['box-sizing', 'width', 'height', 'max-width', 'max-height']) sheet.style.removeProperty(property)
      return
    }
    if (sheet.style.height) return
    const { width, height } = sheet.getBoundingClientRect()
    // Border-box bounds: the sheet's own maximum sizes apply to its content box and must not shrink them.
    sheet.style.setProperty('box-sizing', 'border-box')
    for (const [property, value] of [['width', width], ['height', height], ['max-width', width], ['max-height', height]] as const) {
      sheet.style.setProperty(property, `${value}px`)
    }
  }, [locked])
  useEffect(() => {
    if (!open || phase === 'open') return
    // Each phase ends with its own CSS animation on the real document timeline: the closed roll's hold (it starts once
    // the browser renders it), the sheet's travel, the content fade. So a slow frame cannot cut a phase short, and a
    // test's fake clock cannot stall one. The timer only covers an animation that never reports its end (no
    // animation support, or none started).
    const sheet = paper()
    const [animation, next, duration] = phase === 'waiting' ? [waitPrepared.name, 'closed', PREPARE_LIMIT] as const
      : phase === 'closed' ? [holdClosed.name, 'travel', CLOSED_HOLD] as const
      : phase === 'travel' ? [sheetUp.name, 'reveal', TRAVEL_DURATION] as const : [inkIn.name, 'open', INK_FADE] as const
    const targets = phase === 'reveal' ? Array.from(sheet.children).filter(child => !child.hasAttribute('data-roll-track')) : [sheet]
    const ended = (event: AnimationEvent) => {
      if (event.animationName === animation && targets.includes(event.target as Element)) onPhase(next)
    }
    sheet.addEventListener('animationend', ended)
    const timer = window.setTimeout(() => {
      if (!targets.some(target => target.getAnimations?.().some(running => running.playState !== 'finished'))) onPhase(next)
    }, duration + 100)
    return () => { sheet.removeEventListener('animationend', ended); window.clearTimeout(timer) }
  }, [open, phase, onPhase])
  return <span data-roll-track=""><span ref={ref} data-parchment-roll="" aria-hidden="true" /></span>
}

const textEntry = 'input:not([type=button], [type=checkbox], [type=radio], [type=submit], [type=reset]), textarea, [contenteditable="true"]'

/** #509: a seal that has not been stamped on yet (still transparent while it waits for or starts its stamp). */
function unstampedSeal(target: EventTarget | null) {
  const seal = target instanceof Element ? target.closest('button, a')?.querySelector(':scope > .wax-seal') : null
  return seal ? Number(getComputedStyle(seal).opacity || 1) < 1 : false
}

/** #509: Enter and Space activate the focused control; typing a space into a text field does not. */
function activates(event: KeyboardEvent) {
  return event.key === 'Enter' || (event.key === ' ' && !(event.target as Element).matches(textEntry))
}

function swallow(event: KeyboardEvent | MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
}

export type ParchmentDialogProps = Omit<DialogProps, 'slotProps' | 'transitionDuration' | 'TransitionComponent'> & {
  /** Keep an open sheet at rest beneath another dialog without accepting input. */
  covered?: boolean
  /** Extra styles for the sheet (the dialog paper), such as margins and size. */
  paperSx?: SxProps<Theme>
  /** Called once the dialog has fully left after closing, so the owner can unmount it. */
  onExited?: () => void
  /** Called once the dialog has opened, for example to move the initial focus (#462). */
  onEntered?: () => void
  /**
   * The content is still being prepared, for example while a list loads: an opening waits invisibly, at most
   * `PREPARE_LIMIT`, so the sheet unrolls to the size of the prepared content instead of changing size once settled.
   */
  pending?: boolean
  /**
   * #548: this covered sheet closes together with the sheet covering it, which was `blank` or `revealed` when they
   * closed. It does not roll up: it rests still beneath that sheet and disappears at once as that sheet starts to roll
   * up (after its content fade if it was revealed); its backdrop fades until that sheet has left. Read when the dialog
   * closes.
   */
  closesUnder?: 'blank' | 'revealed'
  /** Called while the dialog is open whenever its content starts or stops showing, for example for `closesUnder`. */
  onRevealedChange?: (revealed: boolean) => void
}

/**
 * A dialog on a parchment sheet with the rolled edge on top (#480). Each opening (#509) dims the page and shows a
 * closed roll at the bottom, unrolls the blank sheet upwards, lets it settle and only then fades in the content; seals
 * are stamped after that. On close the seals lift off and the content fades before the blank sheet rolls back down,
 * then the dialog disappears (keep it mounted with `open={false}` until `onExited`). Closing during the opening rolls
 * the blank sheet down from where it is. Under reduced motion it appears and leaves at once. Content uses
 * `parchmentTheme` (dark ink). Focus handling, Escape and backdrop closing are the MUI dialog's own; the dialog is
 * named and focused from the start; until its content rests and its seals are stamped on, no click, Enter or Space
 * activates anything in it. A covered sheet closing together with the sheet above it disappears beneath it instead
 * of rolling up (`closesUnder`, #548).
 * While the sheet rolls up it is no longer modal (#462): the page is exposed to assistive technology again and the
 * owner may move the focus back at once, while the closing dialog is hidden, its sheet inert and further close
 * requests ignored, so a stale click, Escape or backdrop click can never repeat the action that closed it. The fading
 * backdrop still takes pointer input until the dialog has left.
 */
export function ParchmentDialog({ paperSx: extra, covered = false, pending = false, closesUnder, onRevealedChange, onExited, onEntered, onClose, children, ...props }: ParchmentDialogProps) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const atRest = reducedMotion || !followsAnimations()
  const inert = !props.open || covered
  // #462: each opening gets its own content. #509: a closed dialog that is still rolling down reverses from where
  // it is instead of starting from the closed roll again.
  const [opening, setOpening] = useState<{ open: boolean; count: number; present: boolean; under?: 'blank' | 'revealed' }>(
    { open: props.open, count: 0, present: props.open })
  const [phase, setPhase] = useState<Phase>(props.open && !atRest ? pending ? 'waiting' : 'closed' : 'open')
  const [revealedAt, setRevealedAt] = useState<number | null>(props.open && atRest ? REVEALED_AT_REST : null)
  if (opening.open !== props.open) {
    setOpening({ open: props.open, count: opening.count + (props.open ? 1 : 0), present: opening.present || props.open,
      under: props.open ? undefined : closesUnder })
    if (props.open) {
      setPhase(atRest ? 'open' : opening.present ? 'travel' : pending ? 'waiting' : 'closed')
      setRevealedAt(atRest ? REVEALED_AT_REST : null)
    }
  } else if (reducedMotion && phase !== 'open') {
    setPhase('open')
    setRevealedAt(REVEALED_AT_REST)
  } else if (phase === 'waiting' && !pending) setPhase('closed')
  const [advance] = useState(() => (next: Phase) => {
    setPhase(next)
    if (next === 'reveal') setRevealedAt(performance.now())
  })
  const revealed = !hidden(phase)
  useEffect(() => { if (props.open) onRevealedChange?.(revealed) }, [props.open, revealed, onRevealedChange])
  const under = props.open ? undefined : opening.under
  // #548: a sheet vanishing beneath another leaves when that sheet has rolled up.
  const closeDuration = reducedMotion ? 0 : (under ? under === 'revealed' : revealed) ? CLOSE_DURATION : ROLL_UP_DURATION
  // #509: nothing is activated before it is visible: not during the opening or the content fade, nor a seal before its
  // stamp. This also covers clicks dispatched straight to a control, which skip the hit test. Escape still closes.
  const unready = (target: EventTarget | null) => phase !== 'open' || unstampedSeal(target)
  return <ThemeProvider theme={parchmentTheme}>
    <Dialog {...props} data-parchment-dialog="" onClose={(event, reason) => { if (!inert) onClose?.(event, reason) }}
      // #509: a sheet covered by a later parchment dialog stays still beneath it and is only slightly dimmed.
      sx={covered ? coveredSx : undefined}
      // #462: on closing the dialog stops being modal at once (the page is no longer hidden from assistive technology
      // and focus may return), while the sheet itself rolls up hidden and inert.
      closeAfterTransition={false}
      // The sheet appears at once and unrolls; only the backdrop fades. On closing the sheet stays opaque while it
      // rolls up (a step at the very end) and the backdrop fades out alongside.
      transitionDuration={reducedMotion ? 0 : { enter: 0, exit: closeDuration }}
      slotProps={{
        transition: { easing: { exit: 'step-end' }, onEntered, onExited: () => { setOpening(current => current.open ? current : { ...current, present: false }); onExited?.() } },
        backdrop: { transitionDuration: reducedMotion ? 0 : { enter: CLOSED_HOLD, exit: closeDuration } },
        paper: {
          inert, 'aria-hidden': inert || undefined, 'data-phase': phase, 'data-vanishing': under,
          onKeyDownCapture: (event: KeyboardEvent) => { if (activates(event) && unready(event.target)) swallow(event) },
          onKeyUpCapture: (event: KeyboardEvent) => { if (activates(event) && unready(event.target)) swallow(event) },
          // Also guard synthetic clicks dispatched directly to a stale or hidden control.
          onClickCapture: (event: MouseEvent) => { if (inert || unready(event.target)) swallow(event) },
          sx: [paperSx, reducedMotion ? null : motionSx, ...(Array.isArray(extra) ? extra : [extra])],
        } as object,
      }}>
      <DialogRoll open={props.open} vanishes={under !== undefined} phase={phase} onPhase={advance} />
      <RevealedAt.Provider value={revealedAt}>
        <Opening key={opening.count}>{children}</Opening>
      </RevealedAt.Provider>
    </Dialog>
  </ThemeProvider>
}

/** Mounts with each opening's content (keyed per opening), so every opening stamps its seals afresh. */
function Opening({ children }: { children: ReactNode }) {
  return children
}

/**
 * A wax seal for a parchment dialog's main action (#457, #462): stamped on once per opening after the content has
 * appeared (#509). `stampOffset` staggers a second seal. The caption defaults to the accessible name.
 */
export function DialogSeal({ caption, stampOffset = 0, ...props }: Omit<WaxSealButtonProps, 'stampDelay' | 'caption'> & { caption?: string; stampOffset?: number }) {
  return <WaxSealButton {...props} caption={caption ?? props.label} stampDelay={useStampDelay(stampOffset)} />
}

/** #462: the centred seal with the dialog's secondary actions as full-width ink buttons below it (#457 layout). */
export function DialogSealActions({ seal, children }: { seal: ReactNode; children: ReactNode }) {
  return <DialogActions disableSpacing sx={sealActionsSx}>
    {seal}
    {children}
  </DialogActions>
}
