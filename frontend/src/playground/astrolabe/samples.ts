// Oldest first. Digits are winning seats, 0 means a draw.
const results: Record<number, string> = {
  2: '12112122',
  3: '31221232123121321301',
  4: '41423142143014234124134214312444',
  5: '251152241152',
  6: '42461532434102541324',
}
const names = ['Mira', 'Jonas', 'Lea', 'Finn', 'Nora', 'Ben']

export function sample(size: number) {
  const games = Array.from(results[size].slice(-20), Number)
  const seats = Array.from({ length: size }, (_, index) => {
    const wins = games.filter((seat) => seat === index + 1).length
    const counts = new Map<string, number>()
    games.forEach((seat, game) => {
      if (seat !== index + 1) return
      const name = names[(game + index) % names.length]
      counts.set(name, (counts.get(name) ?? 0) + 1)
    })
    return {
      wins,
      rate: ((100 * wins) / games.length).toLocaleString('de-DE', { maximumFractionDigits: 2 }),
      winners: [...counts].sort((a, b) => b[1] - a[1]),
    }
  })
  return { games, seats }
}
