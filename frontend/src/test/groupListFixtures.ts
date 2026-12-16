/** `GET /api/groups` entries for test servers: the summary with the list's member and game counts (#538). */
export function listEntries<T extends { id: string; name: string; role: string }>(...groups: T[]) {
  return groups.map(({ id, name, role }) => ({ id, name, role, memberCount: 4, gameCount: 0 }))
}
