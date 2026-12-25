import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import Box from '@mui/material/Box'
import { appTheme } from '@app/theme/theme'
import { embroidered, feltDestination, feltHeader, feltNavigation } from '@app/app/feltSx'
import { games, type Filter } from './data'
import { NavContext, Segments, useScreenFocus, type Nav } from './ui'
import { Screen } from './app'
import { notes, screens, surface } from './notes'
import './style.css'
// Responsive theme values follow the previewed app width, not the browser window.
const never = createTheme(appTheme, { breakpoints: { values: { xs: 0, sm: 90000, md: 90001, lg: 90002, xl: 90003 } } })
const always = createTheme(appTheme, { breakpoints: { values: { xs: 0, sm: 1, md: 2, lg: 3, xl: 4 } } })
const START = 'statistik'
const read = () => location.hash.slice(1) || START
const icons = {
  groups:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3m-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3m0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5m8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5',
  decks:
    'M3 7H1v14c0 1.1.9 2 2 2h12v-2H3zm16-6H7c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V3c0-1.1-.9-2-2-2m0 16H7V3h12z',
}

function Shell() {
  const [route, setRoute] = useState(read)
  const [filter, setFilter] = useState<Filter>(0),
    [device, setDevice] = useState<'phone' | 'desktop'>('phone'),
    [info, setInfo] = useState(false),
    [toast, setToast] = useState('')
  const stack = useRef<string[]>([]),
    scrolls = useRef<Record<string, number>>({}),
    restore = useRef(false),
    scroller = useRef<HTMLDivElement>(null),
    current = useRef(route),
    [wide, setWide] = useState(false)
  const show = useCallback((next: string, back: boolean) => {
    scrolls.current[current.current] = scroller.current?.scrollTop ?? 0
    restore.current = back
    current.current = next
    setToast('')
    setRoute(next)
    history.replaceState(null, '', `#${next}`)
  }, [])
  const go = useCallback(
    (next: string) => {
      if (next === current.current) return
      stack.current.push(current.current)
      show(next, false)
    },
    [show],
  )
  const back = useCallback((fallback: string) => show(stack.current.pop() ?? fallback, true), [show])
  useEffect(() => {
    const f = () => {
      if (read() !== current.current) go(read())
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [go])
  useLayoutEffect(() => {
    scroller.current!.scrollTop = restore.current ? (scrolls.current[route] ?? 0) : 0
  }, [route])
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width >= 760))
    ro.observe(scroller.current!)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [toast])
  const nav = useMemo<Nav>(() => ({ go, back, filter, setFilter, toast: setToast }), [go, back, filter])
  const main = useScreenFocus(route),
    key = games.some(g => g.id === route)
      ? 'spiel'
      : route.startsWith('spieler-')
        ? 'profil'
        : route.startsWith('deck-')
          ? 'deck'
          : route in notes
            ? route
            : START,
    note = notes[key]
  const select = (id: string) => (
    <label className="jump" htmlFor={id}>
      <span>Screen</span>
      <select id={id} value={key} onChange={e => go(screens.find(s => s.key === e.target.value)!.route)}>
        {screens.map(s => (
          <option key={s.key} value={s.key}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  )
  const details = (
    <div className="notes">
      <h2>{screens.find(s => s.key === key)!.name}</h2>
      <ul>
        {note.points.map(p => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <h3>Daten</h3>
      <p>{note.data}</p>
      <h3>Oberfläche: Pergament</h3>
      <p>{surface}</p>
    </div>
  )
  const navBar = (
    <Box
      component="nav"
      aria-label="Hauptnavigation"
      className="mainnav"
      sx={theme => ({ ...feltNavigation(theme), position: 'relative' })}
    >
      {(
        [
          ['uebersicht', 'Playgroups', icons.groups],
          ['meine', 'Decks', icons.decks],
        ] as const
      ).map(([to, label, d]) => (
        <Box
          component="button"
          key={to}
          aria-current={(route === 'meine') === (to === 'meine') ? 'page' : undefined}
          onClick={() => go(to)}
          sx={theme => feltDestination(theme)}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={d} />
          </svg>
          {label}
        </Box>
      ))}
    </Box>
  )
  return (
    <div className={`shell ${device}`}>
      <aside>
        <h1>Entwürfe für die Commander-App</h1>
        <p>Tippe dich durch die Screens.</p>
        {select('screen')}
        <div className="ctl dev">
          <span>Ansicht</span>
          <Segments
            label="Ansicht"
            value={device}
            onChange={setDevice}
            options={[
              { value: 'phone', label: 'Handy' },
              { value: 'desktop', label: 'Desktop' },
            ]}
          />
        </div>
        {details}
      </aside>
      <div className="mini">
        <span>Prototyp mit Beispieldaten</span>
        <button aria-expanded={info} onClick={() => setInfo(!info)}>
          {info ? 'Schließen' : 'Info'}
        </button>
      </div>
      {info && (
        <div className="infosheet">
          {select('screen-info')}
          {details}
        </div>
      )}
      <ThemeProvider theme={wide ? always : never}>
        <NavContext.Provider value={nav}>
          <div className={`device ${wide ? 'wide' : 'narrow'}`}>
            <div className="scroller" ref={scroller}>
              <Box component="header" sx={theme => ({ ...feltHeader(theme) })} className="felt">
                <Box
                  component="span"
                  sx={theme => ({ ...embroidered(theme), fontFamily: 'Georgia, "Times New Roman", serif' })}
                  className="wordmark"
                >
                  MTG Commander Stats
                </Box>
                <span>Jonas</span>
              </Box>
              {wide && navBar}
              <main ref={main} tabIndex={-1}>
                <Screen route={route} key={route.startsWith('spieler-') ? 'profil' : route} />
              </main>
            </div>
            {!wide && navBar}
            {toast && (
              <p className="toast" role="status">
                {toast}
              </p>
            )}
          </div>
        </NavContext.Provider>
      </ThemeProvider>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Shell />)
