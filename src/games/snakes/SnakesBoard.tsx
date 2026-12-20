import { memo, useMemo, type CSSProperties } from 'react'
import { Crown, Shield, Skull } from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { AnimeCutIn, type AnimeCutInEvent } from '../chess/AnimeCutIn'
import { toPersianDigits } from '../chess/utils'
import {
  getBoustrophedonDisplayTiles,
  getSnakeBezier,
  LADDER_BY_BASE,
  LADDERS,
  SNAKE_BY_HEAD,
  SNAKES,
  SPECIAL_TILES,
  tileToRowCol,
  tileToSvgCenter,
} from './boardConfig'
import {
  SNAKES_TOKEN_PALETTES,
  type ActiveTrap,
  type SnakesPlayer,
} from './types'

interface SnakesBoardProps {
  boardPx: number
  visualTheme: VisualTheme
  players: SnakesPlayer[]
  displayPositions: Record<string, number>
  displayCoordsOverride?: Record<string, { x: number; y: number }>
  hoppingPlayerId: string | null
  activePlayerId: string | null
  traps: ActiveTrap[]
  trapTargeting: boolean
  shakeState: { key: number; kind: 'card' | 'clash' }
  slashVfx: { key: number; tile: number; color: 'crimson' | 'cyan' } | null
  cutInEvent: AnimeCutInEvent | null
  impactFlashKey: number
  onTilePress: (tile: number) => void
}

const SLASH_SPARKS = [
  { x: -24, y: -18, rot: -35, color: '#F43F5E' },
  { x: 24, y: -20, rot: 40, color: '#FAFAFA' },
  { x: -28, y: 8, rot: 12, color: '#8B5CF6' },
  { x: 28, y: 10, rot: -18, color: '#22D3EE' },
  { x: -12, y: -26, rot: -72, color: '#FAFAFA' },
  { x: 14, y: 24, rot: 68, color: '#F59E0B' },
] as const

function getStackOffset(indexInGroup: number, groupSize: number): { dx: number; dy: number } {
  if (groupSize <= 1) return { dx: 0, dy: 0 }
  if (groupSize === 2) {
    return indexInGroup === 0 ? { dx: -0.2, dy: -0.06 } : { dx: 0.2, dy: 0.06 }
  }
  if (groupSize === 3) {
    if (indexInGroup === 0) return { dx: 0, dy: -0.2 }
    return indexInGroup === 1 ? { dx: -0.2, dy: 0.16 } : { dx: 0.2, dy: 0.16 }
  }
  const slots = [
    { dx: -0.2, dy: -0.2 },
    { dx: 0.2, dy: -0.2 },
    { dx: -0.2, dy: 0.2 },
    { dx: 0.2, dy: 0.2 },
  ]
  return slots[indexInGroup % 4]
}

export const SnakesBoard = memo(function SnakesBoard({
  boardPx,
  visualTheme,
  players,
  displayPositions,
  displayCoordsOverride,
  hoppingPlayerId,
  activePlayerId,
  traps,
  trapTargeting,
  shakeState,
  slashVfx,
  cutInEvent,
  impactFlashKey,
  onTilePress,
}: SnakesBoardProps) {
  const isAnime = visualTheme === 'anime'
  const tilePx = boardPx / 10
  const displayTiles = useMemo(() => getBoustrophedonDisplayTiles(), [])

  const trapByTile = useMemo(() => {
    const map = new Map<number, ActiveTrap>()
    for (const t of traps) map.set(t.tile, t)
    return map
  }, [traps])

  // Group players by current display tile for neat 2x2 stacking
  const stackMap = useMemo(() => {
    const groups = new Map<number, string[]>()
    for (const p of players) {
      if (displayCoordsOverride?.[p.id]) continue
      const tile = displayPositions[p.id] ?? p.position
      const arr = groups.get(tile)
      if (arr) arr.push(p.id)
      else groups.set(tile, [p.id])
    }
    return groups
  }, [players, displayPositions, displayCoordsOverride])

  const snakeGeometries = useMemo(
    () => SNAKES.map((s) => ({ ...s, bez: getSnakeBezier(s.from, s.to) })),
    [],
  )

  const ladderGeometries = useMemo(
    () =>
      LADDERS.map((l) => {
        const a = tileToSvgCenter(l.from)
        const b = tileToSvgCenter(l.to)
        const dx = b.x - a.x
        const dy = b.y - a.y
        const len = Math.hypot(dx, dy) || 1
        const nx = (-dy / len) * 14
        const ny = (dx / len) * 14
        const rungs = Math.max(4, Math.floor(len / 56))
        return { ...l, a, b, nx, ny, rungs }
      }),
    [],
  )

  const shakeClass =
    shakeState.key > 0
      ? shakeState.kind === 'clash'
        ? 'animate-clash-shake'
        : 'animate-board-shake'
      : ''

  return (
    <div
      className="relative flex w-full shrink-0 items-center justify-center"
      style={{ height: `${boardPx}px` }}
    >
      <div
        key={shakeState.key > 0 ? `snakes-shake-${shakeState.key}` : 'snakes-static'}
        style={{
          width: `${boardPx}px`,
          height: `${boardPx}px`,
          borderColor: isAnime ? '#8B5CF6' : '#27272A',
        }}
        className={`anime-board-frame relative overflow-hidden rounded-xl border-2 bg-[#0E0E12] shadow-2xl ${shakeClass}`}
      >
        {/* 10×10 Boustrophedon Tile Grid (strictly LTR) */}
        <div
          dir="ltr"
          className="grid h-full w-full grid-cols-10 grid-rows-10 select-none"
        >
          {displayTiles.map((tile) => {
            const { row, col } = tileToRowCol(tile)
            const light = (row + col) % 2 === 0
            const isStart = tile === 1
            const isFinish = tile === 100
            const isLadderBase = LADDER_BY_BASE.has(tile)
            const isSnakeHead = SNAKE_BY_HEAD.has(tile)
            const trap = trapByTile.get(tile)
            const canPlantTrap =
              trapTargeting &&
              tile >= 2 &&
              tile <= 99 &&
              !SPECIAL_TILES.has(tile) &&
              !trap

            const baseBg = isAnime
              ? light
                ? '#1F1833'
                : '#100C1E'
              : light
                ? '#1F232C'
                : '#13161C'

            return (
              <button
                key={tile}
                type="button"
                disabled={!trapTargeting}
                onClick={() => onTilePress(tile)}
                aria-label={`خانه ${tile}`}
                style={{
                  backgroundColor: isFinish
                    ? isAnime
                      ? '#311E0C'
                      : '#2D220D'
                    : isStart
                      ? isAnime
                        ? '#102924'
                        : '#0D261F'
                      : baseBg,
                  touchAction: 'manipulation',
                }}
                className="relative flex flex-col items-start justify-start overflow-hidden border-[0.5px] border-zinc-800/45 p-0.5 focus:outline-none disabled:cursor-default"
              >
                {/* Special Tile Accent Glow */}
                {isLadderBase && (
                  <span
                    className={`pointer-events-none absolute inset-0 ${
                      isAnime
                        ? 'bg-violet-500/14 ring-1 ring-inset ring-violet-400/45'
                        : 'bg-emerald-500/14 ring-1 ring-inset ring-emerald-400/40'
                    }`}
                  />
                )}
                {isSnakeHead && (
                  <span
                    className={`pointer-events-none absolute inset-0 ${
                      isAnime
                        ? 'bg-rose-500/16 ring-1 ring-inset ring-rose-500/50'
                        : 'bg-red-500/14 ring-1 ring-inset ring-red-400/40'
                    }`}
                  />
                )}
                {isFinish && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-amber-500/15 ring-1 ring-inset ring-amber-400/70">
                    <Crown className="h-[52%] w-[52%] text-amber-300 opacity-85" />
                  </span>
                )}

                {/* Active Ambush Trap */}
                {trap && (
                  <span className="animate-trap-pulse pointer-events-none absolute inset-0 flex items-center justify-center bg-amber-500/20 ring-2 ring-inset ring-amber-400/80">
                    <Skull className="h-[46%] w-[46%] text-amber-300" />
                  </span>
                )}

                {/* Trap Placement Target Highlight */}
                {canPlantTrap && (
                  <span className="animate-card-glow pointer-events-none absolute inset-0 z-20 bg-amber-400/16 ring-1 ring-inset ring-amber-400/85" />
                )}
                {trapTargeting && !canPlantTrap && (
                  <span className="pointer-events-none absolute inset-0 z-10 bg-black/40" />
                )}

                {/* Persian Tile Number */}
                <span
                  className={`tabular-nums-fa pointer-events-none relative z-10 text-[9px] font-bold leading-none sm:text-[10px] ${
                    isFinish
                      ? 'text-amber-300'
                      : isStart
                        ? 'text-emerald-300'
                        : isSnakeHead
                          ? 'text-rose-300'
                          : isLadderBase
                            ? isAnime
                              ? 'text-violet-200'
                              : 'text-emerald-200'
                            : 'text-zinc-500'
                  }`}
                >
                  {toPersianDigits(tile)}
                </span>
              </button>
            )
          })}
        </div>

        {/* Vector SVG Ladders & Curved Bezier Snakes Overlay */}
        <svg
          viewBox="0 0 1000 1000"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          aria-hidden="true"
        >
          {/* LADDERS */}
          {ladderGeometries.map((l) => {
            const railColor = l.isMega
              ? isAnime
                ? '#38BDF8'
                : '#34D399'
              : isAnime
                ? '#A78BFA'
                : '#10B981'
            const rungColor = l.isMega
              ? '#E0F2FE'
              : isAnime
                ? '#DDD6FE'
                : '#A7F3D0'
            return (
              <g key={`lad-${l.from}`} opacity={l.isMega ? 0.92 : 0.84}>
                {/* Shadow stroke under rails for crisp legibility */}
                <line
                  x1={l.a.x + l.nx}
                  y1={l.a.y + l.ny}
                  x2={l.b.x + l.nx}
                  y2={l.b.y + l.ny}
                  stroke="#050509"
                  strokeWidth={l.isMega ? 18 : 14}
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <line
                  x1={l.a.x - l.nx}
                  y1={l.a.y - l.ny}
                  x2={l.b.x - l.nx}
                  y2={l.b.y - l.ny}
                  stroke="#050509"
                  strokeWidth={l.isMega ? 18 : 14}
                  strokeLinecap="round"
                  opacity="0.72"
                />
                {/* Rungs */}
                {Array.from({ length: l.rungs }, (_, i) => {
                  const t = (i + 1) / (l.rungs + 1)
                  const rx = l.a.x + (l.b.x - l.a.x) * t
                  const ry = l.a.y + (l.b.y - l.a.y) * t
                  return (
                    <line
                      key={i}
                      x1={rx + l.nx}
                      y1={ry + l.ny}
                      x2={rx - l.nx}
                      y2={ry - l.ny}
                      stroke={rungColor}
                      strokeWidth={l.isMega ? 9 : 7}
                      strokeLinecap="round"
                    />
                  )
                })}
                {/* Twin Rails */}
                <line
                  x1={l.a.x + l.nx}
                  y1={l.a.y + l.ny}
                  x2={l.b.x + l.nx}
                  y2={l.b.y + l.ny}
                  stroke={railColor}
                  strokeWidth={l.isMega ? 10 : 8}
                  strokeLinecap="round"
                />
                <line
                  x1={l.a.x - l.nx}
                  y1={l.a.y - l.ny}
                  x2={l.b.x - l.nx}
                  y2={l.b.y - l.ny}
                  stroke={railColor}
                  strokeWidth={l.isMega ? 10 : 8}
                  strokeLinecap="round"
                />
                {/* Base indicator dot */}
                <circle
                  cx={l.a.x}
                  cy={l.a.y}
                  r="8"
                  fill={railColor}
                  opacity="0.9"
                />
              </g>
            )
          })}

          {/* SNAKES */}
          {snakeGeometries.map((s) => {
            const bodyOuter = s.isBoss
              ? isAnime
                ? '#4C0519'
                : '#450A0A'
              : '#18181B'
            const bodyMain = s.isBoss
              ? '#F43F5E'
              : isAnime
                ? '#C026D3'
                : '#EF4444'
            const stripe = s.isBoss
              ? '#FDE047'
              : isAnime
                ? '#F0ABFC'
                : '#FCA5A5'
            const h = s.bez.head
            return (
              <g key={`snk-${s.from}`} opacity={s.isBoss ? 0.96 : 0.88}>
                {/* Thick outline */}
                <path
                  d={s.bez.d}
                  fill="none"
                  stroke={bodyOuter}
                  strokeWidth={s.isBoss ? 30 : 23}
                  strokeLinecap="round"
                />
                {/* Main body */}
                <path
                  d={s.bez.d}
                  fill="none"
                  stroke={bodyMain}
                  strokeWidth={s.isBoss ? 18 : 13}
                  strokeLinecap="round"
                />
                {/* Tactile scale stripes */}
                <path
                  d={s.bez.d}
                  fill="none"
                  stroke={stripe}
                  strokeWidth={s.isBoss ? 5 : 4}
                  strokeDasharray="10 18"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                {/* Tail tip */}
                <circle
                  cx={s.bez.tail.x}
                  cy={s.bez.tail.y}
                  r={s.isBoss ? 8 : 6}
                  fill={bodyMain}
                />
                {/* Head + Glowing Eyes & Fangs */}
                <g transform={`translate(${h.x}, ${h.y})`}>
                  <circle
                    r={s.isBoss ? 22 : 17}
                    fill={bodyOuter}
                    stroke={bodyMain}
                    strokeWidth="4"
                  />
                  {/* Fangs */}
                  <path
                    d="M -6 14 L -4 23 L -1 15 M 6 14 L 4 23 L 1 15"
                    fill="#FAFAFA"
                    opacity="0.92"
                  />
                  {/* Glowing Eyes */}
                  <circle
                    cx="-7"
                    cy="-2"
                    r={s.isBoss ? 4.4 : 3.5}
                    fill={s.isBoss ? '#FEF08A' : '#FAFAFA'}
                  />
                  <circle
                    cx="7"
                    cy="-2"
                    r={s.isBoss ? 4.4 : 3.5}
                    fill={s.isBoss ? '#FEF08A' : '#FAFAFA'}
                  />
                  <circle cx="-7" cy="-2" r="1.8" fill="#09090B" />
                  <circle cx="7" cy="-2" r="1.8" fill="#09090B" />
                </g>
              </g>
            )
          })}
        </svg>

        {/* GPU-Positioned Players Token Layer */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {players.map((p) => {
            const pal = SNAKES_TOKEN_PALETTES[p.colorId]
            const isActive = activePlayerId === p.id
            const isHopping = hoppingPlayerId === p.id
            const override = displayCoordsOverride?.[p.id]

            let xPx: number
            let yPx: number
            if (override) {
              xPx = (override.x / 1000) * boardPx
              yPx = (override.y / 1000) * boardPx
            } else {
              const tile = displayPositions[p.id] ?? p.position
              const { row, col } = tileToRowCol(tile)
              const group = stackMap.get(tile) ?? [p.id]
              const idxInGroup = Math.max(0, group.indexOf(p.id))
              const off = getStackOffset(idxInGroup, group.length)
              xPx = (col + 0.5 + off.dx) * tilePx
              yPx = (row + 0.5 + off.dy) * tilePx
            }

            const tokenSize = Math.max(16, Math.round(tilePx * 0.56))

            return (
              <div
                key={p.id}
                style={{
                  width: `${tokenSize}px`,
                  height: `${tokenSize}px`,
                  transform: `translate3d(${xPx - tokenSize / 2}px, ${
                    yPx - tokenSize / 2
                  }px, 0)`,
                  transition: override
                    ? 'transform 95ms linear'
                    : 'transform 115ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
                className={`absolute left-0 top-0 ${isActive ? 'z-30' : 'z-20'}`}
              >
                <div
                  style={{
                    backgroundColor: pal.fill,
                    borderColor: isActive ? '#FAFAFA' : pal.rim,
                  }}
                  className={`relative flex h-full w-full items-center justify-center rounded-full border-2 shadow-[0_3px_8px_rgba(0,0,0,0.65)] ${
                    isHopping ? 'animate-token-hop' : ''
                  } ${
                    isActive
                      ? 'ring-2 ring-white/55'
                      : ''
                  }`}
                >
                  <span className="h-[34%] w-[34%] rounded-full bg-white/80" />
                  {p.hasShield && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-zinc-950 bg-cyan-400 text-zinc-950">
                      <Shield className="h-2.5 w-2.5 stroke-[2.8]" />
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Slash / Shield-Slay VFX on Tile */}
        {slashVfx && (() => {
          const { row, col } = tileToRowCol(slashVfx.tile)
          const cx = (col + 0.5) * tilePx
          const cy = (row + 0.5) * tilePx
          const isCyan = slashVfx.color === 'cyan'
          return (
            <div
              key={`snakes-slash-${slashVfx.key}`}
              style={{
                left: `${cx - tilePx * 0.7}px`,
                top: `${cy - tilePx * 0.7}px`,
                width: `${tilePx * 1.4}px`,
                height: `${tilePx * 1.4}px`,
              }}
              className="pointer-events-none absolute z-40 flex items-center justify-center"
            >
              <span
                className={`animate-clash-ring absolute h-[90%] w-[90%] rounded-full border-[3px] ${
                  isCyan ? 'border-cyan-300' : 'border-rose-500'
                }`}
              />
              <span
                className={`animate-katana-slash absolute h-[5px] w-[145%] rounded-full bg-gradient-to-r from-transparent ${
                  isCyan
                    ? 'via-white to-cyan-400'
                    : 'via-white to-rose-500'
                }`}
              />
              {SLASH_SPARKS.map((sp, i) => (
                <span
                  key={i}
                  style={
                    {
                      '--spark-x': `${sp.x}px`,
                      '--spark-y': `${sp.y}px`,
                      '--spark-rot': `${sp.rot}deg`,
                      backgroundColor: sp.color,
                    } as CSSProperties
                  }
                  className="animate-black-flash-bolt absolute h-[3px] w-[10px]"
                />
              ))}
            </div>
          )
        })()}

        {/* Manga Impact Frame (~65ms flash in Anime theme) */}
        {isAnime && impactFlashKey > 0 && (
          <div
            key={`snakes-impact-${impactFlashKey}`}
            aria-hidden="true"
            className="animate-impact-frame pointer-events-none absolute inset-0 z-50 border-[6px] border-[#07070C] bg-[#FAFAFA]/80 mix-blend-difference"
          />
        )}

        {/* Diagonal Manga Speed-Line Cut-In Banner */}
        {isAnime && <AnimeCutIn event={cutInEvent} />}
      </div>
    </div>
  )
})
