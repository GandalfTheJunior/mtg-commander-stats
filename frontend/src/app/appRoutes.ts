// This allowlist also bounds destinations retained across authentication.
const id = '[^/?#]+'
const gameId = '(?!(?:new|running)(?:/|$))[^/?#]+'
const protectedPaths = [
  /^\/dashboard$/, // #433: redirects to /playgroups
  /^\/playgroups$/,
  new RegExp(`^/decks(?:/new|/${id}/edit)?$`, 'i'),
  new RegExp(`^/playgroups/${id}(?:/(?:games(?:/new|/running/${id}(?:/result)?|/${gameId}(?:/edit)?)?|statistics(?:/reports(?:/(?:players|decks|starting-seats|mana-colors|game-duration))?)?|members(?:/${id}/decks(?:/new)?)?))?$`, 'i'),
]
export const isProtectedPath = (path: string) => protectedPaths.some(pattern => pattern.test(path))
export const isPublicPath = (path: string) => /^\/(?:invite|claim)\/[^/?#]+$/.test(path)
export const returnDestination = (path: string) => isProtectedPath(path) || isPublicPath(path) ? path : '/playgroups'
