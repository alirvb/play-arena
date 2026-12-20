/**
 * 10×10 Boustrophedon board configuration (tiles 1..100).
 * 7 ladders + 7 snakes — all 28 endpoints strictly unique, zero overlaps, zero loops.
 */

export interface LadderDef {
  from: number
  to: number
  isMega?: boolean
}

export interface SnakeDef {
  from: number // Head (higher tile)
  to: number // Tail (lower tile)
  isBoss?: boolean
}

export const LADDERS: readonly LadderDef[] = [
  { from: 4, to: 25 },
  { from: 13, to: 34 },
  { from: 21, to: 42 },
  { from: 28, to: 74, isMega: true },
  { from: 51, to: 67 },
  { from: 63, to: 81 },
  { from: 71, to: 92 },
] as const

export const SNAKES: readonly SnakeDef[] = [
  { from: 17, to: 7 },
  { from: 32, to: 10 },
  { from: 46, to: 24 },
  { from: 62, to: 19 },
  { from: 78, to: 57 },
  { from: 95, to: 56 },
  { from: 98, to: 79, isBoss: true },
] as const

export const LADDER_BY_BASE = new Map<number, LadderDef>(
  LADDERS.map((l) => [l.from, l]),
)
export const SNAKE_BY_HEAD = new Map<number, SnakeDef>(
  SNAKES.map((s) => [s.from, s]),
)

export const SPECIAL_TILES = new Set<number>([
  ...LADDERS.map((l) => l.from),
  ...SNAKES.map((s) => s.from),
])

/**
 * Convert tile number (1..100) to visual grid coordinates (row 0 = top, col 0 = left)
 * with strictly authentic Boustrophedon ordering in LTR:
 *   Row 9 (bottom): 1 -> 10
 *   Row 8:         20 <- 11
 *   ...
 *   Row 0 (top):  100 <- 91
 */
export function tileToRowCol(tile: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(100, tile))
  const zero = clamped - 1
  const rowFromBottom = Math.floor(zero / 10)
  const offset = zero % 10
  const row = 9 - rowFromBottom
  const col = rowFromBottom % 2 === 0 ? offset : 9 - offset
  return { row, col }
}

/**
 * Convert tile center to normalized SVG coordinates inside viewBox="0 0 1000 1000".
 */
export function tileToSvgCenter(tile: number): { x: number; y: number } {
  const { row, col } = tileToRowCol(tile)
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  }
}

/**
 * Ordered list of 100 tiles in visual CSS grid order (row 0 left-to-right .. row 9 left-to-right).
 */
export function getBoustrophedonDisplayTiles(): number[] {
  const list: number[] = []
  for (let row = 0; row < 10; row++) {
    const rowFromBottom = 9 - row
    if (rowFromBottom % 2 === 1) {
      // Top-most row (row 0, rowFromBottom 9): 100 down to 91
      const start = (rowFromBottom + 1) * 10
      for (let c = 0; c < 10; c++) list.push(start - c)
    } else {
      // Bottom-most row (row 9, rowFromBottom 0): 1 up to 10
      const start = rowFromBottom * 10 + 1
      for (let c = 0; c < 10; c++) list.push(start + c)
    }
  }
  return list
}

/**
 * Compute deterministic smooth S-curve cubic-Bezier control points between snake head & tail.
 */
export function getSnakeBezier(fromTile: number, toTile: number) {
  const head = tileToSvgCenter(fromTile)
  const tail = tileToSvgCenter(toTile)
  const dx = tail.x - head.x
  const dy = tail.y - head.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const bend = Math.min(130, Math.max(58, len * 0.28))
  const sign = (fromTile + toTile) % 2 === 0 ? 1 : -1

  const c1x = head.x + dx * 0.3 + nx * bend * sign
  const c1y = head.y + dy * 0.3 + ny * bend * sign
  const c2x = head.x + dx * 0.72 - nx * bend * sign
  const c2y = head.y + dy * 0.72 - ny * bend * sign

  return {
    head,
    tail,
    c1: { x: c1x, y: c1y },
    c2: { x: c2x, y: c2y },
    d: `M ${head.x} ${head.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.x} ${tail.y}`,
  }
}

export function sampleCubicBezier(
  bez: ReturnType<typeof getSnakeBezier>,
  t: number,
): { x: number; y: number } {
  const mt = 1 - t
  return {
    x:
      mt * mt * mt * bez.head.x +
      3 * mt * mt * t * bez.c1.x +
      3 * mt * t * t * bez.c2.x +
      t * t * t * bez.tail.x,
    y:
      mt * mt * mt * bez.head.y +
      3 * mt * mt * t * bez.c1.y +
      3 * mt * t * t * bez.c2.y +
      t * t * t * bez.tail.y,
  }
}
