/** History state for a switch between views of one page, such as the playgroup tabs: the shell keeps the
 * scroll position and leaves keyboard focus on the control that switched the view. */
export const inPageNavigation = { inPage: true } as const

export const isInPageNavigation = (state: unknown) =>
  typeof state === 'object' && state !== null && (state as { inPage?: unknown }).inPage === true
