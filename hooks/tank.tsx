// The tank for a terminal, which draws no SVG: fish made of characters. It runs on the
// terminal itself, so the swimming redraws neither the pane nor the rows under it.
import type { ClientSurface } from 'claude-code'

import type { Fish } from '../types'

/** A fish as this tank needs it; the stuck ones come first and have a `sign`. */
export type TextFish = Pick<Fish, 'mode' | 'name' | 'sign' | 'lane' | 'isChild' | 'isSmall'> & { color: string }
export type TankProps = { fish: TextFish[]; columns: number; rows: number }

/** The surface, and under it the line, the hooked fish, its name and its sign. */
const STUCK_ROWS = 5
/** Room for the stuck, one row of fish with their names, and the sand. */
export const LEAST_ROWS = STUCK_ROWS + 3
const NAME_WIDTH = 20
const TICK_MS = 200

const bodyOf = (fish: TextFish, eye: string, isLeft: boolean) => {
  if (fish.isSmall && !fish.sign) return isLeft ? '<><' : '><>'
  const scales = fish.isChild ? 1 : 3
  return isLeft ? `<${eye}${')'.repeat(scales)}><` : `><${'('.repeat(scales)}${eye}>`
}

export default function Tank({ fish, columns, rows }: TankProps, surface: ClientSurface<number>) {
  const { Box, Text } = surface.elements
  const tick = surface.state ?? 0
  // An empty tank holds still, and so does one that nobody looks at.
  if (surface.state === undefined && fish.length) {
    surface.setState(0)
    surface.every(TICK_MS, () => {
      if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState((surface.state ?? 0) + 1)
    })
  }

  const at = (left: number, top: number, text: string, color: string, width?: number) => (
    <Box position="absolute" left={left} top={top} width={width}>
      <Text color={color} wrap="truncate-end">
        {text}
      </Text>
    </Box>
  )
  const across = (pattern: string, shift = 0) =>
    Array.from({ length: columns }, (_, x) => pattern[(x + shift) % pattern.length]).join('')

  // shortcut: stuck fish that do not fit side by side are left out; the rows below name
  // them all. Give them a second line once people run that many.
  const stuck = fish.filter(one => one.sign)
  const slots = Math.max(1, Math.floor(columns / 26))
  const shown = stuck.slice(0, slots)
  const slotWidth = Math.floor(columns / Math.min(slots, Math.max(1, shown.length)))

  return (
    // The sea is painted, as the colors are too light for a light terminal.
    <Box position="relative" overflow="hidden" width={columns} height={rows} backgroundColor="#0b2a45">
      {at(0, 0, across('~~~~-~~~---~~-', Math.floor(tick / 4)), '#4aa3d8')}
      {[0.06, 0.45, 0.9].flatMap((part, plant) =>
        [0, 1, 2].map(up =>
          at(Math.floor(columns * part), rows - 2 - up, (up + plant + (tick >> 3)) % 2 ? '(' : ')', '#3f9b5f'),
        ),
      )}
      {[0.3, 0.72].map((part, stream) => {
        const up = ((tick >> 1) + stream * 5) % (rows - 2)
        return at(Math.floor(columns * part), rows - 2 - up, up > 3 ? 'o' : '.', '#7cc4e8')
      })}
      {at(0, rows - 1, across('..,.:..,...:,.'), '#b08d6e')}
      {fish.filter(one => !one.sign).flatMap(swimmer)}
      {shown.flatMap(stuckFish)}
    </Box>
  )

  function swimmer(one: TextFish) {
    const body = bodyOf(one, "'", false)
    const span = Math.max(1, columns - body.length)
    // A share of the lap, whatever its length: 0.58 keeps those in one row from covering each other.
    const step = (tick + Math.floor(((one.lane * 0.58) % 1) * 2 * span)) % (2 * span)
    const isLeft = step >= span
    const left = isLeft ? 2 * span - step : step
    // Below the stuck, if any: two rows for a fish and its name, one for a small fish.
    const highest = shown.length ? STUCK_ROWS : 1
    const height = one.isSmall ? 1 : 2
    const count = Math.floor((rows - 1 - highest) / height)
    const top = highest + (one.lane % count) * height
    const isLeaving = one.mode !== 'working'
    const drawn = [at(left, top, bodyOf(one, isLeaving ? '-' : "'", isLeft), one.color)]
    if (one.isSmall || isLeaving) return drawn
    const nameLeft = Math.max(0, Math.min(left, columns - Math.min(NAME_WIDTH, one.name.length)))
    return [...drawn, at(nameLeft, top + 1, one.name, '#8fa3b0', Math.min(NAME_WIDTH, columns - nameLeft))]
  }

  function stuckFish(one: TextFish, index: number) {
    const left = index * slotWidth
    const isHooked = one.mode === 'waiting'
    // One hangs and sways on its line, the other turns round and round under its stars.
    const sway = isHooked ? (tick >> 2) % 2 : 0
    const isLeft = !isHooked && (tick >> 1) % 2 === 1
    const body = bodyOf(one, isHooked ? 'o' : 'x', isLeft)
    return [
      at(left + sway, 1, isHooked ? `${' '.repeat(body.length - 1)}|` : isLeft ? '*   *' : '  *   *', one.color),
      at(left + sway, 2, body, one.color),
      at(left, 3, one.name, one.color, slotWidth - 1),
      at(left, 4, one.sign, one.color, slotWidth - 1),
    ]
  }
}
