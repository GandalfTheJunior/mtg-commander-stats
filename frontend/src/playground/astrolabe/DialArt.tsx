import { memo } from 'react'

const brass = 'url(#astro-brass)'
const indices = (count: number) => Array.from({ length: count }, (_, i) => i)
const rotate = (angle: number) => 'rotate(' + angle + ' 180 180)'
function point(r: number, turns: number) {
  const rad = 2 * Math.PI * turns
  return [(180 + r * Math.sin(rad)).toFixed(2), (180 - r * Math.cos(rad)).toFixed(2)].join(',')
}
function Gear({ teeth, radius, inner }: { teeth: number; radius: number; inner: number }) {
  const depth = inner > radius ? -3.8 : 3.8
  const edge = indices(teeth).flatMap((i) =>
    [-0.32, -0.18, 0.18, 0.32].map((x) => point(radius + (Math.abs(x) < 0.2 ? depth : -depth), (i + x) / teeth)),
  )
  const d =
    'M' +
    edge.join('L') +
    'Z M' +
    (180 - inner) +
    ',180a' +
    inner +
    ',' +
    inner +
    ' 0 1 1 ' +
    2 * inner +
    ',0a' +
    inner +
    ',' +
    inner +
    ' 0 1 1 ' +
    -2 * inner +
    ',0Z'
  return (
    <g fillRule="evenodd">
      <path transform="translate(0 1.6)" fill="#633518" stroke="#1b1011" d={d} />
      <path fill={brass} stroke="#fcdc9b" strokeWidth=".45" d={d} />
    </g>
  )
}
function Ring({
  r,
  color = brass,
  width = 1,
  fill = 'none',
}: {
  r: number
  color?: string
  width?: number
  fill?: string
}) {
  return <circle cx="180" cy="180" r={r} fill={fill} stroke={color} strokeWidth={width} />
}
function Spark({ y }: { y: number }) {
  return <path transform={'translate(180 ' + y + ')'} d="M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7Z" fill="#ffe2a2" />
}

// The pitch diameter fills one button. Neighbours mesh half a tooth out of phase.
export const SelectorGear = memo(function SelectorGear({ reverse }: { reverse: boolean }) {
  return (
    <svg viewBox="0 0 360 360" aria-hidden="true">
      <g transform="translate(180 180) scale(4.5) translate(-180 -180)">
        <g data-ratio={reverse ? -1.5 : 1.5}>
          <g transform={rotate(reverse ? 11.25 : 0)}>
            <Gear teeth={16} radius={40} inner={32} />
            <Ring r={31} width={2} fill="#321b21" />
            {indices(8).map((i) => (
              <circle key={i} cx="180" cy="146" r="1.45" transform={rotate(i * 45)} fill="#522b1b" />
            ))}
          </g>
        </g>
      </g>
    </svg>
  )
})

export const GearPlate = memo(function GearPlate() {
  return (
    <svg className="full" aria-hidden="true" viewBox="0 0 360 360">
      <defs>
        <linearGradient id="astro-brass" x1="0" x2=".68" y2="1">
          {['#885132', '#bf8750', '#f8dfa3', '#d89e59', '#8f582e', '#ebc47a', '#ffe4a0', '#99643b', '#c99453'].map(
            (color, i) => (
              <stop key={color} offset={i / 8} stopColor={color} />
            ),
          )}
        </linearGradient>
        <radialGradient id="astro-lacquer">
          <stop stopColor="#663040" />
          <stop offset=".68" stopColor="#421d2c" />
          <stop offset="1" stopColor="#26111b" />
        </radialGradient>
        <radialGradient id="astro-lamp">
          <stop stopColor="#ffb434" stopOpacity=".85" />
          <stop offset="1" stopColor="#ffbf5d" stopOpacity="0" />
        </radialGradient>
        <g id="astro-pinion" transform={rotate(15)}>
          <Gear teeth={12} radius={22.29} inner={14} />
          <Ring r={15} width={2} fill="#43242a" />
          {indices(6).map((i) => (
            <path key={i} d={'M180 180L' + point(16, i / 6)} stroke={brass} strokeWidth="4" />
          ))}
          <Ring r={7} color="#4d2718" fill={brass} />
          <path d="M176 184l8 -8" stroke="#573021" strokeWidth="2" />
        </g>
      </defs>
      <Ring r={171} fill="#291618" />
      <Ring r={168} color="#764735" width={2} />
      <Ring r={162} />
      <Ring r={141} color="#190f13" width={33} />
      <Ring r={124} color="#673929" />
      <Ring r={145} color="#673929" />
      <g data-ratio="1">
        <Gear teeth={84} radius={156} inner={162} />
        {indices(120).map((i) => (
          <path
            key={i}
            d={i % 5 === 0 ? 'M180 18v-6' : 'M180 15v-3'}
            transform={rotate(i * 3)}
            stroke={i % 5 === 0 ? '#ffe4a3' : '#c89158'}
            strokeWidth={i % 5 === 0 ? 1.8 : 1}
          />
        ))}
      </g>
      <g data-ratio="-1.4">
        <Gear teeth={60} radius={111.43} inner={101} />
        <Ring r={106} color="#7c4830" />
        {indices(30).map((i) => (
          <circle key={i} transform={rotate(i * 12)} cx="180" cy="75" r="1.25" fill="#4a2120" />
        ))}
      </g>
      {indices(4).map((i) => (
        <g key={i} transform={rotate(i * 90)}>
          <g transform="translate(94.55 -94.55)">
            <g data-ratio="7">
              <use href="#astro-pinion" />
            </g>
          </g>
          <path d="M169 24 171 8Q180 -2 189 8L191 24 185 40 180 45 175 40Z" fill={brass} stroke="#34191c" />
          <path d="M180 11 187 20 180 39 173 20Z" fill="#4b2024" />
          <Spark y={23} />
          <circle cx="180" cy="10" r="2.5" stroke="#351713" fill={brass} />
          <g transform={rotate(45)}>
            <path d="M180 4 189 15 180 23 171 15Z" fill="#592838" stroke="#deb071" />
            <Spark y={14} />
          </g>
        </g>
      ))}
    </svg>
  )
})

export function Medal({ games, seat }: { games: number[]; seat: number }) {
  return (
    <svg className="full" aria-hidden="true" viewBox="0 0 360 360">
      <Ring r={102} width={2.3} fill="#211315" />
      <Ring r={98} color="#a8754a" />
      <Ring r={77} width={1.8} fill="url(#astro-lacquer)" />
      <Ring r={73} color="#946145" />
      <g data-ratio="-.75">
        {indices(12).map((i) => (
          <path
            key={i}
            transform={rotate(i * 30)}
            d="M152 114Q180 132 208 114"
            fill="none"
            stroke="#e9b468"
            strokeWidth=".65"
            opacity=".32"
          />
        ))}
        {indices(4).map((i) => (
          <g key={i} transform={rotate(90 * i)}>
            <Spark y={115} />
          </g>
        ))}
      </g>
      {games.map((winner, i) => (
        <g key={i} transform={rotate((i * 360) / games.length)}>
          {winner === 0 ? (
            <circle cx="180" cy="92" r="4.4" stroke="#fff1d2" fill="none" strokeWidth="1.6" />
          ) : winner === seat ? (
            <>
              <circle cx="180" cy="92" r="16" fill="url(#astro-lamp)" />
              <path d="M180 83.5 185.7 92 180 100.5 174.3 92Z" fill="#ffa943" />
              <path fill="#fff3ba" d="M180 83.5V92H174.3Z M180 92H185.7L180 100.5Z" />
              <path d="M180 92 185.7 92 180 83.5Z" fill="#ffda77" />
            </>
          ) : (
            <>
              <path d="M180 85.5 184.7 92 180 98.5 175.3 92Z" fill="#ae7d83" />
              <path d="M180 85.5V92H175.3Z" fill="#f3c6b7" />
            </>
          )}
        </g>
      ))}
    </svg>
  )
}
