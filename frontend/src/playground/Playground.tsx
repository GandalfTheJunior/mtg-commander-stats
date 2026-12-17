import { useState } from 'react'
import { Lounge } from './Lounge'
import { ManaStatistics } from './ManaStatistics'
import { HallOfFame } from './HallOfFame'
import { CommanderArt } from './CommanderArt'
import { Astrolabe } from './astrolabe/Astrolabe'
import { Alchemy } from './alchemy/Alchemy'

const experiments = [
  ['Die Lounge', Lounge],
  ['Die Farben des Manas', ManaStatistics],
  ['Commander-Rahmen', CommanderArt],
  ['Die Ruhmeshalle', HallOfFame],
  ['Astrolabium', Astrolabe],
  ['Alchemie', Alchemy],
] as const

export function Playground() {
  const [view, setView] = useState(location.hash === '#alchemie' ? experiments.length - 1 : 0)
  const Experiment = experiments[view][1]
  return (
    <>
      <nav className="playground-nav" aria-label="Playground-Experimente">
        {experiments.map(([name], index) => (
          <button key={name} aria-pressed={view === index} onClick={() => setView(index)}>
            {name}
          </button>
        ))}
      </nav>
      <Experiment />
    </>
  )
}
