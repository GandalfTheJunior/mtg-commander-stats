import type { ElementType, ReactNode, Ref } from 'react'
import { Box, Card } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { bronzeTheme } from '../../theme/theme'
import { BRONZE_TILE, bronzeTexture, plateOffset } from './bronzeSx'

export type BronzePlateProps = {
  component?: ElementType
  /** Varies the texture phase between cards; any stable string such as the card's route. */
  seed: string
  children: ReactNode
  /** Padding of the recessed field in theme spacing units; links and buttons that fill the field bring their own. */
  p?: number
  /** The plate is the element that moves in the reports' row animation. */
  ref?: Ref<HTMLElement>
  [data: `data-${string}` | `aria-${string}`]: string | number | undefined
}

/**
 * Matte bronze plate of the statistics teasers, spotlight, chooser and reports (#446): a slightly
 * raised rim frames a shallow recessed field that holds the content. The content is rendered with
 * `bronzeTheme`, so text is engraved in dark patina and seals and channels become enamel in bronze.
 */
export function BronzePlate({ seed, children, p = 0, component = 'div', ref, ...props }: BronzePlateProps) {
  const { x, y } = plateOffset(seed)
  return <ThemeProvider theme={bronzeTheme}>
    <Card data-bronze-plate="" {...props} component={component} ref={ref as Ref<HTMLDivElement>} sx={theme => {
      const bronze = theme.palette.bronze
      return {
        display: 'flex', minWidth: 0, p: '5px', color: 'text.primary', borderRadius: '10px',
        border: '1px solid', borderColor: bronze.rimShade,
        // Soft, broad light only (a highlight from the upper left and a matte horizontal sheen band, as on
        // brushed metal); no specular gloss, and nothing darker than the texture, so the ink keeps its contrast.
        background: `linear-gradient(115deg, ${bronze.wash}, transparent 55%), linear-gradient(178deg, transparent 22%, ${bronze.wash} 42%, transparent 64%), ${bronzeTexture(bronze)} ${-x}px ${-y}px / ${BRONZE_TILE}px ${BRONZE_TILE}px repeat ${bronze.surface}`,
        // Raised rim: worn light on the upper left, shaded lower right; a short flat shadow onto the wall.
        boxShadow: `inset 1px 1px 0 ${bronze.rimLight}, inset -1px -1px 0 ${bronze.rimShade}, 0 3px 6px rgb(0 0 0 / .35)`,
        textShadow: `0 1px 0 ${bronze.engraveLight}`,
        '@media (forced-colors: active)': { background: 'Canvas', borderColor: 'CanvasText', boxShadow: 'none', textShadow: 'none' },
      }
    }}>
      <Box data-bronze-field="" sx={theme => ({
        flex: 1, minWidth: 0, p, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: '6px',
        boxShadow: `inset 1px 1px 2px ${theme.palette.bronze.recess}, inset -1px -1px 0 ${theme.palette.bronze.engraveLight}`,
        '@media (forced-colors: active)': { boxShadow: 'none' },
      })}>{children}</Box>
    </Card>
  </ThemeProvider>
}
