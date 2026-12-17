import { memo, useId, type CSSProperties } from 'react'
import { appTheme } from '../../theme/theme'
import type { manaColors } from '../manaData'

type Color = typeof manaColors[number]
const inks = {
  W: ['#fffbd1', '#ffbe3d', '#a35408'],
  U: ['#88faff', '#009aff', '#0926aa'],
  B: ['#e7b0ff', '#933df3', '#240839'],
  R: ['#ffcc7c', '#ff3721', '#980423'],
  G: ['#c5ff9b', '#14de80', '#03624e'],
  C: ['#ffffff', '#b4cfe2', '#515675'],
}

const signs = {
  W: <><circle r="5" />{Array.from({ length: 10 }, (_, i) => <path key={i} d="M-1.6-6 0-11 1.6-6Z" transform={`rotate(${i * 36})`} />)}</>,
  U: <path fillRule="evenodd" d="M2-11C0-5-7-2-7 3a7 7 0 0 0 14 0C7-2 2-4 2-11M-5 2q2 5 6 5-6 1-6-5"/>,
  B: <path fillRule="evenodd" d="M-4 9V5C-12 3-10-9 0-9S12 3 4 5V9H2V6H1V9H-1V6H-2V9ZM-2 0q-5-5-5 0t5 0M2 0q5-5 5 0T2 0M0 1-1 4H1Z"/>,
  R: <path d="M-2 10C-12 6-7-3-3-6q-1 5 1 5 5-5 0-10Q6-8 5-1L8-4Q11 7 2 10 5 6 1 1-1 5-3 5q-1 2 1 5"/>,
  G: <path d="M-6 10q5-2 4-9C-12 4-11-5-6-5Q-4-10 0-10T6-5C11-5 12 4 2 1Q1 8 6 10H2L0 8-2 10Z"/>,
  C: <path fillRule="evenodd" d="M0-11 9 0 0 11-9 0ZM0-6-4 0 0 6 4 0Z"/>,
}

const glass = 'M45 25Q49 38 38 43C-9 65 9 130 51 130H69C111 130 129 65 82 43Q71 38 75 25Z'
const inner = 'M49 32Q50 42 39 47C-1 68 13 126 52 126H68C107 126 121 68 81 47Q70 42 71 32Z'

export const Flask = memo(function Flask({ color }: { color: Color }) {
  const id = useId()
  const paint = (key: string) => 'url(#' + id + key + ')'
  const [light, tint, shade] = inks[color]
  return (
    <svg className="alc-flask" aria-hidden="true" viewBox="0 0 120 140"
      style={{ '--tint': tint, '--light': light } as CSSProperties}>
      <defs>
        <clipPath id={id + 'inside'}><path d={inner} /></clipPath>
        <linearGradient id={id + 'brass'}>
          {['#6a3017','#f2a74e','#fff4ba','#c88435','#86411f','#ffd577','#693016'].map((stopColor, i) =>
            <stop key={i} offset={i / 6} stopColor={stopColor} />)}
        </linearGradient>
        <linearGradient id={id + 'glass'}>
          {['#fff2cabb','#e88d553d','#fff8da42','#28142633','#13051266','#ffc88240','#ffd793cb'].map((stopColor, i) =>
            <stop key={i} offset={i / 6} stopColor={stopColor} />)}
        </linearGradient>
        <radialGradient id={id + 'mist'} cy=".85" r=".75">
          <stop stopColor={tint} stopOpacity=".84"/><stop offset="1" stopColor={shade} stopOpacity=".08"/>
        </radialGradient>
        <radialGradient id={id + 'potion'} cy=".55" r=".57">
          <stop stopColor={light}/><stop offset=".54" stopColor={tint}/><stop offset=".91" stopColor={shade}/>
          <stop offset="1" stopColor={light}/>
        </radialGradient>
        <radialGradient id={id + 'gem'} cx=".34" cy=".2" r=".86">
          <stop stopColor={light}/><stop offset=".44" stopColor={appTheme.palette.mana[color]}/>
          <stop offset="1" stopColor={shade}/>
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="130" rx="54" ry="7" fill="#13040c" opacity=".8"/>
      <ellipse cx="60" cy="130" rx="41" ry="4" fill="none" stroke={paint('brass')} opacity=".8"/>
      <path d={glass} fill={paint('mist')} stroke="#eec58d" strokeWidth="1.25"/>
      <g clipPath={paint('inside')}>
        <g className="alc-liquid">
          <path fill={paint('potion')} />
          <path fill={light} opacity=".82" stroke="#fffadf" strokeWidth="1"/>
          <path fill="none" stroke={light} strokeWidth="2" opacity=".7"/>
        </g>
        <g className="alc-fizz" fill={light} stroke={light}>
          {Array.from({ length: 18 }, (_, i) =>
            <circle key={i} cx={24 + (i * 29) % 72} cy="126" r={i % 3 + .7}
              fillOpacity={i % 3 ? .18 : .92} strokeWidth=".8" />
          )}
        </g>
      </g>
      <path d={glass} fill={paint('glass')}/>
      <path d={inner} fill="none" stroke={light} opacity=".45"/>
      <g fill="#fff7df">
        <path opacity=".64" d="M17 81Q20 55 44 46 22 63 17 81M102 91Q106 69 84 51 108 62 102 91"/>
        <ellipse cx="31" cy="62" rx="3.2" ry="10" transform="rotate(39 31 62)" opacity=".84"/>
        <ellipse cx="22" cy="76" rx="1.8" ry="3.6" transform="rotate(16 22 76)"/>
        <path opacity=".74" d="M23 100Q34 123 61 122 32 126 23 100M87 111Q93 105 99 90 97 105 87 111"/>
      </g>
      <path d="M46 7Q60 3 74 7L71 27H49Z" fill={paint('brass')}/>
      <path d="M46 7Q60 10 74 7L71 27H49Z" fill="#6c2c14" opacity=".69"/>
      <path stroke="#421a14" opacity=".65" d="M49 9l2 5m3-4v2m3 2 2-4m3 2 1 4m4-8-1 4m4 0v2"/>
      <ellipse cx="60" cy="7" rx="14" ry="3" fill="#c98747" stroke="#ffce88"/>
      <rect x="39" y="16" width="42" height="10" rx="5" fill={paint('glass')} stroke="#ffdfac"/>
      <path d="M42 19H60M74 19H77" stroke="#fff6d8" strokeWidth="2" strokeLinecap="round"/>
      <path d="M44 27Q60 31 76 27V39Q60 43 44 39Z" fill={paint('brass')} stroke="#6b331b"/>
      <path d="M44 30Q60 34 76 30M44 36Q60 40 76 36" stroke="#49231a" fill="none"/>
      <path d="M43 32Q60 36 77 32M43 38Q60 42 77 38" stroke="#ffe29a" fill="none"/>
      <path d="M45 38Q48 53 60 59Q72 53 75 38" stroke={paint('brass')} strokeWidth="2" fill="none"/>
      <g transform="translate(60 65)">
        <path d="M0-22 8-8 20 0 8 8 0 22-8 8-20 0-8-8Z" fill={paint('brass')}/>
        <circle r="16" fill="#31131a" stroke={paint('brass')} strokeWidth="2.5"/>
        <circle r="13" fill={paint('gem')} stroke="#ffe1a3"/>
        <g fill={color === 'B' ? '#fff1c8' : '#2c1620'}>{signs[color]}</g>
      </g>
    </svg>
  )
})
