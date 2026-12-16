/** `GET /api/groups` entries for synthetic APIs: the summary with the list's member and game counts (#538). */
export function listEntries<T extends { id: string; name: string; role: string }>(groups: T[], counts = { memberCount: 4, gameCount: 0 }) {
  return groups.map(({ id, name, role }) => ({ id, name, role, ...counts }))
}
