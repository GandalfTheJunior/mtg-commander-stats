import { memo } from 'react'
import { mouth, scene, vialX } from './geometry'

const brass = 'url(#lab-brass)'

// Original glyphs: simple alchemical-looking marks, not any existing emblem.
const glyphs = [
  'M-4 3 0 -4 4 3Z',
  'M0 -4A4 4 0 1 0 0.1 -4M0 -1V1',
  'M-4 -3 0 4 4 -3ZM-3 0H3',
  'M-3 -4A4 4 0 1 1 -3 4A3 3 0 1 0 -3 -4',
  'M0 -4V4M-3 -1H3M-2 4H2',
]

export const LabBack = memo(function LabBack() {
  const bodyFront = `M${mouth.x - mouth.rx} ${mouth.y}C96 300 134 328 180 328C226 328 264 300 ${mouth.x + mouth.rx} ${mouth.y}`
  return (
    <svg className="lab-art" aria-hidden="true" viewBox={`0 0 ${scene.width} ${scene.height}`}>
      <defs>
        <linearGradient id="lab-brass" x1="0" x2=".68" y2="1">
          {['#885132', '#bf8750', '#f8dfa3', '#d89e59', '#8f582e', '#ebc47a', '#ffe4a0', '#99643b', '#c99453'].map(
            (color, i) => (
              <stop key={color} offset={i / 8} stopColor={color} />
            ),
          )}
        </linearGradient>
        <radialGradient id="lab-iron" cx=".38" cy=".25" r=".9">
          <stop stopColor="#6b3544" />
          <stop offset=".45" stopColor="#3c1b27" />
          <stop offset="1" stopColor="#140a10" />
        </radialGradient>
        <radialGradient id="lab-embers">
          <stop stopColor="#ffcf73" />
          <stop offset=".35" stopColor="#ff8a2a" stopOpacity=".75" />
          <stop offset="1" stopColor="#c8401a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lab-candle">
          <stop stopColor="#ffbf68" stopOpacity=".3" />
          <stop offset="1" stopColor="#ffbf68" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lab-shelf" y2="1">
          <stop stopColor="#5a2d36" />
          <stop offset="1" stopColor="#2a141b" />
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="92" rx="190" ry="92" fill="url(#lab-candle)" />
      {/* Rack: two brass posts, a rail and a lacquered shelf. */}
      {[8, 352].map((x) => (
        <rect key={x} x={x - 3} y="58" width="6" height="96" rx="3" fill={brass} stroke="#3a1c16" strokeWidth=".6" />
      ))}
      <rect x="5" y="69" width="350" height="5" rx="2.5" fill={brass} stroke="#3a1c16" strokeWidth=".6" />
      <rect x="2" y="146" width="356" height="11" rx="3" fill="url(#lab-shelf)" stroke="#d6a868" strokeWidth=".8" />
      <path d="M4 147.5H356" stroke="#ffe0a6" strokeOpacity=".5" />
      {/* Embers glow beneath the cauldron. */}
      <ellipse className="lab-embers" cx="180" cy="334" rx="96" ry="14" fill="url(#lab-embers)" />
      {/* Cauldron body, the back rim and the dark interior. */}
      <path d={bodyFront + 'Z'} fill="url(#lab-iron)" stroke="#1a0c10" strokeWidth="1.2" />
      <path d="M106 271Q180 304 254 271" fill="none" stroke={brass} strokeWidth="5" />
      <path d="M106 271Q180 304 254 271" fill="none" stroke="#2a1208" strokeWidth=".6" transform="translate(0 2.6)" />
      <g className="lab-runes" fill="none" stroke="#ffd98c" strokeWidth="1.1" strokeLinecap="round">
        {glyphs.map((d, i) => {
          const x = 124 + i * 28
          const y = 269 - 0.0016 * (x - 180) ** 2
          return <path key={d} d={d} transform={`translate(${x} ${y})`} />
        })}
      </g>
      {[
        [mouth.x - mouth.rx - 2, 252],
        [mouth.x + mouth.rx + 2, 252],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="8" fill="none" stroke={brass} strokeWidth="3.2" />
      ))}
      {[
        [132, 318],
        [228, 318],
      ].map(([x, y]) => (
        <path key={x} d={`M${x - 7} ${y}L${x - 5} ${y + 16}H${x + 5}L${x + 7} ${y}Z`} fill={brass} stroke="#3a1c16" />
      ))}
      <ellipse cx={mouth.x} cy={mouth.y} rx={mouth.rx} ry={mouth.ry} fill="#12080c" />
      <path
        d={`M${mouth.x - mouth.rx} ${mouth.y}A${mouth.rx} ${mouth.ry} 0 0 1 ${mouth.x + mouth.rx} ${mouth.y}`}
        fill="none"
        stroke={brass}
        strokeWidth="6"
      />
    </svg>
  )
})

export const LabFront = memo(function LabFront() {
  return (
    <svg className="lab-art" aria-hidden="true" viewBox={`0 0 ${scene.width} ${scene.height}`}>
      {vialX.map((x) => (
        <path
          key={x}
          d={`M${x - 17} 71.5A17 4.2 0 0 0 ${x + 17} 71.5`}
          fill="none"
          stroke={brass}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      ))}
      <path
        d={`M${mouth.x - mouth.rx} ${mouth.y}A${mouth.rx} ${mouth.ry} 0 0 0 ${mouth.x + mouth.rx} ${mouth.y}`}
        fill="none"
        stroke={brass}
        strokeWidth="6.5"
      />
      <path
        d={`M${mouth.x - mouth.rx + 4} ${mouth.y + 3.4}A${mouth.rx - 4} ${mouth.ry - 2} 0 0 0 ${mouth.x + mouth.rx - 4} ${mouth.y + 3.4}`}
        fill="none"
        stroke="#fff0c0"
        strokeOpacity=".45"
        strokeWidth=".9"
      />
    </svg>
  )
})

/** The transmutation circle that appears while a parchment is held. */
export const RuneCircle = memo(function RuneCircle() {
  const marks = Array.from({ length: 24 }, (_, i) => i)
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      <circle r="94" fill="none" stroke="#ffd98c" strokeWidth="1.6" />
      <circle r="86" fill="none" stroke="#ffd98c" strokeWidth=".7" strokeDasharray="2 5" />
      <circle r="58" fill="none" stroke="#ffd98c" strokeWidth="1.1" />
      <path d="M0 -86 74.5 43 -74.5 43Z M0 86 74.5 -43 -74.5 -43Z" fill="none" stroke="#ffd98c" strokeWidth=".8" />
      {marks.map((i) => (
        <path
          key={i}
          d={i % 4 === 0 ? 'M0 -94V-80' : 'M0 -94V-89'}
          transform={`rotate(${i * 15})`}
          stroke="#ffe7b0"
          strokeWidth={i % 4 === 0 ? 1.6 : 0.8}
        />
      ))}
      {glyphs.concat(glyphs[0]).map((d, i) => (
        <path
          key={i}
          d={d}
          transform={`rotate(${i * 60 + 30}) translate(0 -72) scale(1.3)`}
          fill="none"
          stroke="#fff0c6"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
})

export function FlaskIcon() {
  return (
    <svg width="24" height="28" viewBox="0 0 24 28" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M9 2h6M10 2v8L3.5 22a3 3 0 0 0 2.6 4.5h11.8a3 3 0 0 0 2.6-4.5L14 10V2" strokeWidth="1.5" />
      <path d="M6 18.5h12" strokeWidth="1" />
      <circle cx="11" cy="21.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="15" cy="23" r=".9" fill="currentColor" stroke="none" />
    </svg>
  )
}
