import { createTheme } from '@mui/material/styles'
import type { CSSProperties } from 'react'

declare module '@mui/material/styles' {
  interface TypeBackground {
    raised: string
  }
  interface Palette {
    mana: Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C', string>
    parchment: Parchment
    wax: Wax
    wood: Wood
    stone: Stone
    marble: Marble
    felt: Felt
    inlay: Inlay
    statistics: StatisticsMotion
    bronze: Bronze
    interaction: {
      border: string
      focus: string
      hover: string
      pressed: string
      primaryHover: string
    }
  }
  interface PaletteOptions {
    mana?: Palette['mana']
    parchment?: Parchment
    wax?: Wax
    wood?: Wood
    stone?: Stone
    marble?: Marble
    felt?: Felt
    inlay?: Inlay
    statistics?: StatisticsMotion
    bronze?: Bronze
    interaction?: Palette['interaction']
  }
  interface TypographyVariants {
    wordmark: CSSProperties
    numeric: CSSProperties
  }
  interface TypographyVariantsOptions {
    wordmark?: CSSProperties
    numeric?: CSSProperties
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    wordmark: true
    numeric: true
  }
}

/**
 * Light parchment foreground surface, approved for the game editor's player cards (#382),
 * flat sheets (#418), and playgroup, game and deck list cards (#415).
 * `edge`/`rim` paint the torn border behind the grain; `wash`/`washPressed` are translucent
 * ink overlays for hover and press that keep the grain visible. The remaining entries
 * feed `parchmentTheme`.
 */
export type Parchment = {
  surface: string
  edge: string
  rim: string
  raised: string
  ink: string
  inkSecondary: string
  accent: string
  accentHover: string
  accentPressed: string
  burgundy: string
  burgundyHover: string
  error: string
  success: string
  border: string
  focus: string
  hover: string
  pressed: string
  wash: string
  washPressed: string
  disabled: string
  disabledBackground: string
}

const parchment: Parchment = {
  surface: '#EDD091',
  edge: '#C89646',
  rim: '#9B703D',
  raised: '#D9B874',
  ink: '#2E2014',
  inkSecondary: '#4E3822',
  accent: '#5C3A14',
  accentHover: '#6B4719',
  accentPressed: '#4A2E10',
  burgundy: '#6E2C40',
  burgundyHover: '#561F31',
  error: '#7E1B17',
  success: '#29491C',
  border: '#6E4B2A',
  focus: '#582C1C',
  hover: '#E0BD78',
  pressed: '#D3AD66',
  wash: 'rgb(46 32 20 / 0.06)',
  washPressed: 'rgb(46 32 20 / 0.1)',
  disabled: '#5F4E3A',
  disabledBackground: '#E6C98A',
}

/**
 * Burgundy wax seal (#387/#388), approved only for the game editor's add-player and save actions.
 * `rim*` stops shade the irregular rim and drips, `core*` the embossed centre, `relief` the symbol.
 * `dropShadow` carries its own alpha.
 */
export type Wax = {
  rimHighlight: string
  rimLight: string
  rimDeep: string
  rimMid: string
  rimShadow: string
  rimWarm: string
  outline: string
  bezel: string
  bezelEdge: string
  coreLight: string
  coreDeep: string
  coreEdge: string
  innerRing: string
  relief: string
  reliefShadow: string
  dropShadow: string
}

const wax: Wax = {
  rimHighlight: '#F58B77',
  rimLight: '#A7273E',
  rimDeep: '#580D20',
  rimMid: '#9C2336',
  rimShadow: '#3E0A17',
  rimWarm: '#D85C53',
  outline: '#3B0915',
  bezel: '#430B19',
  bezelEdge: '#ED8B70',
  coreLight: '#902336',
  coreDeep: '#500E20',
  coreEdge: '#BA4850',
  innerRing: '#E1A16E',
  relief: '#F1CB8E',
  reliefShadow: '#310713',
  dropShadow: '#10060BB3',
}

/**
 * Walnut table behind the game editor page (#392), approved for that page only.
 * `base` shows until the texture has loaded; `glaze` (with alpha) darkens the texture evenly.
 */
export type Wood = {
  base: string
  glaze: string
}

const wood: Wood = {
  base: '#46281C',
  glaze: '#160B0814',
}

/**
 * Stone wall behind the playgroups list and every tab of a group's page
 * (#421), approved for those screens only. Adopted from the Lounge experiment (#158)
 * without its scene gradient, lit by its firelight (#451).
 * `tones` colour the stone faces in turn; `joint` fills the mortar between them (and shows
 * until the wall is drawn), `jointLine` outlines it. `sheen`/`shade` light each face from the
 * upper left, `facet`/`crack` draw chipped planes, `rim` and `edgeLight` the warm resting
 * light on the edges, `shadow`/`edgeShadow` the shadows cast to the upper left. `glaze`
 * (with alpha) darkens the whole wall evenly. `fireGlow` and `emberGlow` colour the two warm
 * glows of the off-screen fireplace (#451), whose flicker also drives the edge light.
 */
export type Stone = {
  tones: readonly string[]
  joint: string
  jointLine: string
  sheen: string
  shade: string
  facet: string
  crack: string
  rim: string
  edgeLight: string
  shadow: string
  edgeShadow: string
  glaze: string
  fireGlow: string
  emberGlow: string
}

const stone: Stone = {
  tones: ['#453B34', '#4B4037', '#403934', '#51443A', '#473C36', '#49413A'],
  joint: '#1B1E22',
  jointLine: '#34363A',
  sheen: '#EEE1C5',
  shade: '#100D10',
  facet: '#C9B99D',
  crack: '#171418',
  rim: '#B8A18A',
  edgeLight: '#F3C080',
  shadow: '#171B21',
  edgeShadow: '#151A21',
  glaze: '#19171B70',
  fireGlow: '#FFAE478C',
  emberGlow: '#F47B3466',
}

/**
 * Historical cream-marble reference (#395), superseded in the game editor by parchment sheets (#418).
 * `light`/`base`/`shade` shade the stone from the lit upper left; `vein`/`fineVein`/`cloud` draw
 * its pattern; `highlight`/`groove` cut the frame. Controls sit in dark `well`s with `wellText`;
 * `engraving` colours the serif headings, `focus` the focus outline and `error` messages on the stone.
 */
export type Marble = {
  light: string
  base: string
  shade: string
  vein: string
  fineVein: string
  cloud: string
  highlight: string
  groove: string
  engraving: string
  well: string
  wellText: string
  focus: string
  error: string
}

const marble: Marble = {
  light: '#F6EFE6',
  base: '#E7DACB',
  shade: '#CDBBA8',
  vein: '#B0864A',
  fineVein: '#8E7560',
  cloud: '#B8A08A',
  highlight: '#FFFBF4',
  groove: '#8C7660',
  engraving: '#33261B',
  well: '#2B2722',
  wellText: '#F4EBDF',
  focus: '#2B2722',
  error: '#7E1B17',
}

/**
 * Burgundy wool felt with an embroidered wordmark, approved only for the app header and the
 * main navigation. `base` is the even cloth colour, `fibre`/`shadow` colour the light and dark
 * fibre grain (`shadow` also the shadows and text shadows); `hover` lightens a hovered navigation
 * destination, `pressed` darkens the current one; `braid`, `braidLight` and `braidShade` colour
 * the woven gold band between header and navigation on wider screens; `thread`, `threadLight`,
 * `threadShade` and `threadGap` fill the cream satin-stitch threads of the wordmark (each at
 * least 3:1 on the cloth); `threadEdge` draws only the thin letter outline.
 */
export type Felt = {
  base: string
  fibre: string
  shadow: string
  hover: string
  pressed: string
  braid: string
  braidLight: string
  braidShade: string
  thread: string
  threadLight: string
  threadShade: string
  threadGap: string
  threadEdge: string
}

const felt: Felt = {
  base: '#5A1422',
  fibre: '#FFFFFF',
  shadow: '#1C0306',
  hover: '#FFFFFF0A',
  pressed: '#1C030666',
  braid: '#B8944F',
  braidLight: '#E4CB8E',
  braidShade: '#6E5124',
  thread: '#F4EBDF',
  threadLight: '#FFF9F0',
  threadShade: '#D9C8AF',
  threadGap: '#D2BFA3',
  threadEdge: '#BFAA8C',
}

/**
 * Maple wood inlay (#409), superseded on 2026-12-08 by parchment sheets in the game editor and
 * retained for reference only, without a production consumer; a new use needs PO approval.
 * `base` is the pale maple of the letters (also the fallback text colour), `light` its lighter
 * streaks and varnish sheen, `grain` the darker late-wood lines; `joint` (with alpha) draws the
 * thin dark joint between inlay and walnut.
 */
export type Inlay = {
  light: string
  base: string
  grain: string
  joint: string
}

const inlay: Inlay = {
  light: '#F4E4C6',
  base: '#E2C79B',
  grain: '#A57A47',
  joint: '#120805B3',
}

/**
 * Mana liquid channels and seals of the four statistics reports (#411), adopted from the
 * Playground's "Die Farben des Manas". `channel*` draw the recessed track on the dark cards,
 * `liquid*` the neutral brass fill of player and seat rows, `blackLiquid*` the readable
 * stand-in for Mana black (whose swatch equals the page background); `blackFillDeep` is the lower
 * end of its fill, which equals `blackLiquidDeep` (the black seal) on the dark cards and is
 * lighter on bronze, where the groove beside it is lighter. `gloss`, `shade` and
 * `bubble` are the translucent highlights on every liquid; `seal*` the neutral seals and their ink
 * (`sealNeutralInk` on the neutral seal, `sealInk` on light Mana seals). `edgeLight` is the light
 * lower lip of a groove or seal setting; it stays transparent on the dark cards and only
 * `bronzeTheme` shows it.
 */
export type StatisticsMotion = {
  channel: string
  channelDeep: string
  channelEdge: string
  liquid: string
  liquidDeep: string
  blackLiquid: string
  blackLiquidDeep: string
  blackFillDeep: string
  gloss: string
  shade: string
  bubble: string
  seal: string
  sealEdge: string
  sealInk: string
  sealInkOnDark: string
  sealNeutralInk: string
  edgeLight: string
}

const statistics: StatisticsMotion = {
  channel: '#3A2B22',
  channelDeep: '#1C1411',
  channelEdge: '#9C7A4E',
  liquid: '#E5C990',
  liquidDeep: '#B48B4C',
  blackLiquid: '#9E89A8',
  blackLiquidDeep: '#5B4766',
  blackFillDeep: '#5B4766',
  gloss: '#FFFFFF66',
  shade: '#00000033',
  bubble: '#FFFFFF99',
  seal: '#DBB977',
  sealEdge: '#927041',
  sealInk: '#261C18',
  sealInkOnDark: '#F3DFC7',
  sealNeutralInk: '#261C18',
  edgeLight: '#00000000',
}

/**
 * Matte bronze plates of the statistics landing teasers, the overview spotlight, the report
 * chooser and the four reports (#446), approved for those cards only. `surface` is the plate
 * colour under the drawn texture: `brush` lightens the fine horizontal brushing, `patina` darkens
 * brushing and cloudy mottling. `rimLight`/`rimShade` light the raised rim, `recess` shades the
 * shallow field and the engraved lines, whose light lower edge is `engraveLight`. `wash`/`pressed`
 * are the translucent hover and press sheens of buttons (both lighten, so the ink keeps its
 * contrast). `ink`/`inkSecondary` engrave the text (WCAG AA against the darkest patina point,
 * see the theme guidance); `focus` is the focus outline. `statistics` replaces the
 * channel and seal colours on the plates: dark milled grooves, so every enamel fill stands off
 * them; a dark patina enamel for the neutral seal and a patina-brown enamel for neutral fills
 * (a fill as dark as the seal would vanish in the groove). Mana colours keep their swatches.
 */
export type Bronze = {
  surface: string
  brush: string
  patina: string
  rimLight: string
  rimShade: string
  recess: string
  engraveLight: string
  wash: string
  pressed: string
  ink: string
  inkSecondary: string
  focus: string
  disabled: string
  statistics: StatisticsMotion
}

const bronze: Bronze = {
  surface: '#B8875F',
  brush: '#FFE2C2',
  patina: '#3E2312',
  rimLight: '#E8C59C',
  rimShade: '#5A3820',
  recess: '#5A382080',
  engraveLight: '#FFE9CC73',
  wash: '#FFE9CC24',
  pressed: '#FFE9CC14',
  ink: '#140A04',
  inkSecondary: '#180D06',
  focus: '#140A04',
  disabled: '#4E3522',
  statistics: {
    ...statistics,
    channel: '#33221A',
    channelDeep: '#1E130C',
    channelEdge: '#5E3F28',
    // Light enough at their lower, shaded end to keep 3:1 against the groove beside them (#446).
    liquid: '#B0825A',
    liquidDeep: '#A47650',
    blackFillDeep: '#8B7598',
    shade: '#0000001A',
    gloss: '#FFFFFF4D',
    seal: '#4A3222',
    sealEdge: '#CFA274',
    sealNeutralInk: '#F3DFC7',
    edgeLight: '#FFE9CC80',
  },
}

// Keep product colors here. Screens consume semantic theme tokens through sx.
export const appTheme = createTheme({
  palette: {
    mode: 'dark',
    mana: { W: '#F4EBDF', U: '#8DBBFF', B: '#19171B', R: '#FF9C90', G: '#A6CFAB', C: '#A7ADB5' },
    parchment,
    wax,
    wood,
    stone,
    marble,
    felt,
    inlay,
    statistics,
    bronze,
    contrastThreshold: 4.5,
    background: { default: '#19171B', paper: '#29242A', raised: '#342A31' },
    primary: { main: '#854358', light: '#C98C9F', dark: '#71364A', contrastText: '#F4EBDF' },
    secondary: { main: '#DBB977', light: '#E5C990', dark: '#C6A05E', contrastText: '#19171B' },
    success: { main: '#A6CFAB', light: '#C1DFC4', dark: '#8BB990', contrastText: '#19171B' },
    warning: { main: '#E6C17E', light: '#F0D5A2', dark: '#CCAA67', contrastText: '#19171B' },
    error: { main: '#FFB4AB', light: '#FFDAD5', dark: '#E59B93', contrastText: '#19171B' },
    info: { main: '#AFC8F5', light: '#D4E2FC', dark: '#94AFDC', contrastText: '#19171B' },
    text: { primary: '#F4EBDF', secondary: '#CDBFB3', disabled: '#AA96A1' },
    divider: '#5B4B54', // Decorative only; never a control boundary.
    action: { disabled: '#AA96A1', disabledBackground: '#342A31' },
    interaction: {
      border: '#AA96A1',
      focus: '#DBB977',
      hover: '#342A31',
      pressed: '#392C35',
      primaryHover: '#96516A',
    },
  },
  spacing: 8,
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: 16,
    body1: { fontSize: '1rem', lineHeight: 1.5 },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    button: { fontSize: '1rem', fontWeight: 600, textTransform: 'none' },
    wordmark: { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '2rem', fontWeight: 500, lineHeight: 1.2 },
    numeric: { fontSize: '1rem', lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' },
  },
  components: {
    MuiTypography: {
      defaultProps: { variantMapping: { wordmark: 'span', numeric: 'span' } },
    },
    MuiDialog: {
      defaultProps: { scroll: 'body' },
      styleOverrides: {
        paper: ({ theme }) => ({
          overflowWrap: 'break-word',
          '&:focus': { outline: `2px solid ${theme.palette.interaction.focus}`, outlineOffset: 2 },
        }),
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundImage: 'none', // No implicit dark elevation tint.
          borderRadius: theme.shape.borderRadius,
        }),
      },
    },
    MuiCard: { styleOverrides: { root: { borderRadius: 16 } } },
    MuiButton: {
      defaultProps: { disableElevation: true, disableRipple: true },
      styleOverrides: {
        root: ({ theme, ownerState }) => {
          const colorName = ownerState.color ?? 'primary'
          // Let MUI preserve its inherited foreground and neutral variant fills.
          const color = colorName === 'inherit' ? null : theme.palette[colorName]
          const foreground = colorName === 'primary' ? color?.light : color?.main
          const contained = ownerState.variant === 'contained'
          return {
            minHeight: 48,
            minWidth: 48,
            padding: theme.spacing(1, 2),
            overflowWrap: 'break-word',
            ...(color && {
              border: `1px solid ${contained ? color.light : 'transparent'}`,
              ...(contained ? {
                color: color.contrastText,
                backgroundColor: color.main,
                '&:hover': {
                  backgroundColor: colorName === 'primary'
                    ? theme.palette.interaction.primaryHover : color.light,
                },
                '&:active': { backgroundColor: color.dark },
              } : {
                color: foreground,
                ...(ownerState.variant === 'outlined' && { borderColor: foreground }),
                '&:hover': { backgroundColor: theme.palette.interaction.hover, borderColor: foreground },
                '&:active': { backgroundColor: theme.palette.interaction.pressed },
              }),
            }),
            '&[aria-pressed="true"]': {
              boxShadow: 'inset 0 0 0 2px currentColor',
              textDecoration: 'underline',
              textUnderlineOffset: '0.2em',
            },
            '&.Mui-focusVisible, &:focus-visible': {
              outline: `3px solid ${theme.palette.interaction.focus}`,
              outlineOffset: 3,
            },
            '&.Mui-disabled': {
              color: theme.palette.text.disabled,
              backgroundColor: theme.palette.action.disabledBackground,
              borderColor: theme.palette.interaction.border,
              opacity: 1, // Defeat legacy button:disabled opacity, for readable text.
            },
          }
        },
      },
    },
    MuiAlert: {
      // #353: an action shares the row with the message. On narrow phones the shrinking action
      // column broke button labels between letters; when space runs out, the action now wraps
      // below the message instead. Alerts without an action keep MUI's single-row layout.
      styleOverrides: {
        root: ({ ownerState }) => ownerState.action ? { flexWrap: 'wrap' } : {},
        message: ({ ownerState }) => ownerState.action ? { flex: '1 1 12rem' } : {},
        action: { flexShrink: 0, maxWidth: '100%' },
      },
    },
    MuiTextField: { defaultProps: { variant: 'outlined' } },
    MuiInputLabel: {
      styleOverrides: {
        root: ({ theme }) => ({
          display: 'block',
          color: theme.palette.text.secondary,
          '&.Mui-focused': { color: theme.palette.interaction.focus },
          '&.Mui-error': { color: theme.palette.error.main },
          '&.Mui-disabled': { color: theme.palette.text.disabled },
        }),
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          minHeight: 48,
          backgroundColor: theme.palette.background.paper,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.interaction.border },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.text.primary },
          '&.Mui-focused': { outline: `2px solid ${theme.palette.interaction.focus}`, outlineOffset: 2 },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.interaction.focus },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.error.main, borderWidth: 2 },
          '&.Mui-disabled': { backgroundColor: theme.palette.background.raised },
          '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.interaction.border },
        }),
        input: ({ theme }) => ({
          minWidth: 0,
          '&:focus': { outline: 'none' }, // Remove only this MUI input's legacy focus reset.
          '&.Mui-disabled': { WebkitTextFillColor: theme.palette.text.disabled, opacity: 1 },
          // Overrides the legacy global `input[readonly]` light fill (index.css), which made read-only fields
          // (e.g. invitation links) cream text on a near-white background; the root keeps the themed paper surface.
          '&[readonly]': { backgroundColor: 'transparent' },
        }),
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontSize: '0.875rem',
          '&.Mui-disabled': { color: theme.palette.text.disabled },
        }),
      },
    },
  },
})

/**
 * Nested theme for content painted on parchment. The shared component overrides read
 * their colors from the palette, so buttons, inputs, text and focus outlines switch to
 * dark ink without component-specific color rules.
 */
export const parchmentTheme = createTheme(appTheme, {
  palette: {
    mode: 'light',
    background: { default: parchment.surface, paper: parchment.surface, raised: parchment.raised },
    primary: { main: parchment.burgundy, light: parchment.burgundy, dark: parchment.accentPressed, contrastText: '#F4EBDF' },
    secondary: { main: parchment.accent, light: parchment.accentHover, dark: parchment.accentPressed, contrastText: '#F4EBDF' },
    error: { main: parchment.error, light: parchment.error, dark: parchment.error, contrastText: '#F4EBDF' },
    success: { main: parchment.success, light: parchment.success, dark: parchment.success, contrastText: '#F4EBDF' },
    text: { primary: parchment.ink, secondary: parchment.inkSecondary, disabled: parchment.disabled },
    divider: parchment.rim,
    // Overlays are replaced too: the merge does not recompute the dark theme's white `hover`/`focus`/`selected`.
    action: {
      active: parchment.ink, hover: parchment.hover, focus: parchment.pressed, selected: parchment.pressed,
      disabled: parchment.disabled, disabledBackground: parchment.disabledBackground,
    },
    interaction: {
      border: parchment.border,
      focus: parchment.focus,
      hover: parchment.hover,
      pressed: parchment.pressed,
      // A darker burgundy, so a contained primary button visibly reacts to hover on the light sheet (#415).
      primaryHover: parchment.burgundyHover,
    },
  },
})

/**
 * Nested theme for the bronze statistics plates (#446): engraved dark ink, engraved dividers,
 * a dark focus outline and the bronze channel and seal colours. Only `BronzePlate` provides it.
 */
export const bronzeTheme = createTheme(appTheme, {
  palette: {
    mode: 'light',
    background: { default: bronze.surface, paper: bronze.surface, raised: bronze.surface },
    // The overview's "Alle Spielerstatistiken ansehen" link uses `secondary`; the gold accent would vanish on bronze.
    secondary: { main: bronze.ink, light: bronze.ink, dark: bronze.ink, contrastText: bronze.surface },
    text: { primary: bronze.ink, secondary: bronze.inkSecondary, disabled: bronze.disabled },
    divider: bronze.rimShade,
    action: { active: bronze.ink, hover: bronze.wash, focus: bronze.pressed, selected: bronze.pressed, disabled: bronze.disabled, disabledBackground: bronze.pressed },
    interaction: { border: bronze.inkSecondary, focus: bronze.focus, hover: bronze.wash, pressed: bronze.pressed, primaryHover: appTheme.palette.interaction.primaryHover },
    statistics: bronze.statistics,
  },
  components: {
    MuiButton: {
      // The plate's buttons (sorting, "Kennung anzeigen") answer like the plate's links (#446): a short
      // sheen on hover, immediate under reduced motion, and a press that sinks into the bronze. A variant
      // that matches every button is applied after the shared root override, which it extends.
      variants: [{
        props: {},
        style: {
          transition: 'background-color 150ms ease-out, box-shadow 150ms ease-out',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          '&:active': { backgroundColor: bronze.pressed, boxShadow: `inset 0 2px 5px ${bronze.recess}`, transition: 'none' },
        },
      }],
    },
  },
})
