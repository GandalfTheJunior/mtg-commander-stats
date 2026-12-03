// Advance by rendered frames, rather than skipping a transition when WebKit (or a
// busy mobile main thread) leaves a long gap: one frame advances at most 32ms, so a
// stall extends wall time instead of skipping visible motion. Callers supply
// WAAPI currentTime or painted values from `elapsed` while `update` returns true.
export function startBoundedFrameClock(update: (elapsed: number) => boolean) {
  let frame = 0, previous: number | null = null, elapsed = 0
  const tick = (now: number) => {
    elapsed += previous === null ? 0 : Math.min(32, Math.max(0, now - previous))
    previous = now
    if (update(elapsed)) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
