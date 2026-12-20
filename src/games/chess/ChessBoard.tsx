import { memo, useMemo, type CSSProperties } from 'react'
import type { Chess, Color, Move, Square } from 'chess.js'
import { Ban, Lock, Shield } from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { AnimeCutIn, type AnimeCutInEvent } from './AnimeCutIn'
import { ChessPiece } from './pieces'
import {
  BOARD_THEMES,
  type BoardThemeId,
  type BoardViewMode,
  type GameMode,
  type LastMoveInfo,
  type TacticalCardType,
  type TacticalState,
} from './types'
import {
  getDisplaySquares,
  isLightSquare,
  squareToCoords,
  toPersianDigits,
} from './utils'

interface ChessBoardProps {
  chess: Chess
  fen: string
  boardPx: number
  orientation: Color
  themeId: BoardThemeId
  visualTheme: VisualTheme
  mode: GameMode
  viewMode: BoardViewMode
  tabletopMode: boolean
  selectedSquare: Square | null
  legalMovesForSelected: Move[]
  lastMove: LastMoveInfo | null
  checkKingSquare: Square | null
  visibleSquares: Set<Square> | null
  tactical: TacticalState
  activeCard: TacticalCardType | null
  validCardTargets: Set<Square>
  shakeState: { key: number; kind: 'card' | 'clash' }
  clashVfx: { key: number; square: Square } | null
  cutInEvent: AnimeCutInEvent | null
  impactFlashKey: number
  hideForPrivacy: boolean
  interactive: boolean
  onSquarePress: (square: Square) => void
}

const ANIME_SPARKS = [
  { x: -30, y: -22, rot: -35, color: '#F43F5E' },
  { x: 30, y: -24, rot: 40, color: '#FAFAFA' },
  { x: -34, y: 10, rot: 12, color: '#8B5CF6' },
  { x: 34, y: 12, rot: -18, color: '#F43F5E' },
  { x: -16, y: -32, rot: -72, color: '#FAFAFA' },
  { x: 18, y: 30, rot: 68, color: '#8B5CF6' },
  { x: -24, y: 28, rot: -48, color: '#F43F5E' },
  { x: 24, y: -10, rot: 22, color: '#C4B5FD' },
  { x: -8, y: 32, rot: 85, color: '#FAFAFA' },
  { x: 10, y: -30, rot: -80, color: '#8B5CF6' },
] as const

const CLASH_SPARKS = [
  { x: -24, y: -18, rot: -35, color: '#EF4444' },
  { x: 24, y: -20, rot: 40, color: '#F59E0B' },
  { x: -28, y: 8, rot: 12, color: '#FDE68A' },
  { x: 28, y: 10, rot: -18, color: '#EF4444' },
  { x: -12, y: -28, rot: -72, color: '#F59E0B' },
  { x: 14, y: 26, rot: 68, color: '#FCA5A5' },
  { x: -20, y: 24, rot: -48, color: '#F59E0B' },
  { x: 20, y: -8, rot: 22, color: '#FEF08A' },
] as const

function squareToGridPos(
  sq: Square,
  orientation: Color,
): { row: number; col: number } {
  const { file, rank } = squareToCoords(sq)
  if (orientation === 'w') {
    return { col: file, row: 7 - rank }
  }
  return { col: 7 - file, row: rank }
}

function getCastlingRookSlide(
  lastMove: LastMoveInfo | null,
): { from: Square; to: Square } | null {
  if (!lastMove?.isCastle) return null
  if (lastMove.color === 'w') {
    return lastMove.isCastle === 'k'
      ? { from: 'h1', to: 'f1' }
      : { from: 'a1', to: 'd1' }
  }
  return lastMove.isCastle === 'k'
    ? { from: 'h8', to: 'f8' }
    : { from: 'a8', to: 'd8' }
}

export const ChessBoard = memo(function ChessBoard({
  chess,
  fen,
  boardPx,
  orientation,
  themeId,
  visualTheme,
  mode,
  viewMode,
  tabletopMode,
  selectedSquare,
  legalMovesForSelected,
  lastMove,
  checkKingSquare,
  visibleSquares,
  tactical,
  activeCard,
  validCardTargets,
  shakeState,
  clashVfx,
  cutInEvent,
  impactFlashKey,
  hideForPrivacy,
  interactive,
  onSquarePress,
}: ChessBoardProps) {
  const theme = BOARD_THEMES[themeId]
  const squares = useMemo(() => getDisplaySquares(orientation), [orientation])
  const squarePx = boardPx / 8
  const is3D = viewMode === '2.5d' && !tabletopMode
  const isAnime = visualTheme === 'anime'

  const pieceMap = useMemo(() => {
    const map = new Map<
      Square,
      { type: NonNullable<ReturnType<Chess['get']>>['type']; color: Color }
    >()
    const board = chess.board()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c]
        if (piece) {
          map.set(piece.square, { type: piece.type, color: piece.color })
        }
      }
    }
    return map
    // fen guarantees recomputation when chess mutates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chess, fen])

  const moveTargetMap = useMemo(() => {
    const map = new Map<Square, Move>()
    for (const m of legalMovesForSelected) {
      if (!map.has(m.to)) {
        map.set(m.to, m)
      }
    }
    return map
  }, [legalMovesForSelected])

  const shieldMap = useMemo(() => {
    const map = new Set<Square>()
    if (mode === 'cards') {
      for (const s of tactical.shields) map.add(s.square)
    }
    return map
  }, [mode, tactical.shields])

  const freezeMap = useMemo(() => {
    const map = new Set<Square>()
    if (mode === 'cards') {
      for (const f of tactical.freezes) map.add(f.square)
    }
    return map
  }, [mode, tactical.freezes])

  const blockadeMap = useMemo(() => {
    const map = new Map<Square, number>()
    if (mode === 'cards') {
      for (const b of tactical.blockades) {
        if (b.remainingHalfMoves > 0) {
          map.set(b.square, b.remainingHalfMoves)
        }
      }
    }
    return map
  }, [mode, tactical.blockades])

  // Compute slide deltas in pixels for smooth GPU piece travel (strictly zero fog leak!)
  const slideVectors = useMemo(() => {
    const map = new Map<Square, { dx: number; dy: number; id: number }>()
    if (!lastMove || hideForPrivacy) return map

    const bothVisible =
      mode !== 'fog' ||
      !visibleSquares ||
      (visibleSquares.has(lastMove.from) && visibleSquares.has(lastMove.to))
    if (bothVisible) {
      const fromPos = squareToGridPos(lastMove.from, orientation)
      const toPos = squareToGridPos(lastMove.to, orientation)
      map.set(lastMove.to, {
        dx: (fromPos.col - toPos.col) * squarePx,
        dy: (fromPos.row - toPos.row) * squarePx,
        id: lastMove.id,
      })
    }

    const rookSlide = getCastlingRookSlide(lastMove)
    if (
      rookSlide &&
      (mode !== 'fog' ||
        !visibleSquares ||
        (visibleSquares.has(rookSlide.from) &&
          visibleSquares.has(rookSlide.to)))
    ) {
      const rFrom = squareToGridPos(rookSlide.from, orientation)
      const rTo = squareToGridPos(rookSlide.to, orientation)
      map.set(rookSlide.to, {
        dx: (rFrom.col - rTo.col) * squarePx,
        dy: (rFrom.row - rTo.row) * squarePx,
        id: lastMove.id,
      })
    }
    return map
  }, [lastMove, hideForPrivacy, mode, visibleSquares, orientation, squarePx])

  const cardRingColor =
    activeCard === 'shield'
      ? 'ring-cyan-400 bg-cyan-400/18'
      : activeCard === 'freeze'
        ? 'ring-red-500 bg-red-500/20'
        : 'ring-amber-400 bg-amber-400/20'

  const shakeClass =
    shakeState.key > 0
      ? shakeState.kind === 'clash'
        ? 'animate-clash-shake'
        : 'animate-board-shake'
      : ''

  return (
    <div
      className="relative flex w-full shrink-0 items-center justify-center"
      style={{
        height: `${boardPx + (is3D ? 10 : 0)}px`,
        perspective: is3D ? '920px' : undefined,
      }}
    >
      <div
        className="relative transition-transform duration-200 ease-out"
        style={{
          width: `${boardPx}px`,
          height: `${boardPx}px`,
          transform: is3D
            ? 'translate3d(0, -3px, 0) rotateX(20deg) scale(0.91)'
            : 'translate3d(0, 0, 0)',
          transformOrigin: 'center center',
        }}
      >
        {/* 2.5D Obsidian Board Base Slab Thickness */}
        {is3D && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[-2px] -bottom-[11px] h-[16px] rounded-b-xl border-x-2 border-b-2"
            style={{
              background: 'linear-gradient(to bottom, #18181B, #09090B)',
              borderColor: theme.border,
              boxShadow: '0 14px 28px rgba(0,0,0,0.68)',
            }}
          />
        )}

        <div
          key={shakeState.key > 0 ? `shake-${shakeState.key}` : 'board-static'}
          className={`anime-board-frame relative h-full w-full overflow-hidden rounded-xl border-2 ${
            is3D ? 'shadow-[0_6px_18px_rgba(0,0,0,0.5)]' : 'shadow-2xl'
          } ${shakeClass}`}
          style={{
            borderColor: theme.border,
            backgroundColor: theme.darkSquare,
          }}
        >
          {/* Manga Impact Frame (~65ms ultra-brief stark ink flash) */}
          {isAnime && impactFlashKey > 0 && (
            <div
              key={`impact-${impactFlashKey}`}
              aria-hidden="true"
              className="animate-impact-frame pointer-events-none absolute inset-0 z-50 border-[6px] border-[#07070C] bg-[#FAFAFA]/80 mix-blend-difference"
            />
          )}

          {/* Diagonal Manga Speed-Line Cut-In Banner */}
          {isAnime && !hideForPrivacy && <AnimeCutIn event={cutInEvent} />}
          <div
            dir="ltr"
            className="grid h-full w-full grid-cols-8 grid-rows-8 select-none"
          >
            {squares.map((sq, idx) => {
              const row = Math.floor(idx / 8)
              const col = idx % 8
              const light = isLightSquare(sq)
              const piece = pieceMap.get(sq)
              const isFogged =
                hideForPrivacy ||
                (mode === 'fog' &&
                  visibleSquares !== null &&
                  !visibleSquares.has(sq))

              const isSelected = !hideForPrivacy && selectedSquare === sq
              const legalMove = !hideForPrivacy ? moveTargetMap.get(sq) : undefined
              const isCaptureTarget = Boolean(
                legalMove && (legalMove.captured || legalMove.flags.includes('e')),
              )
              const isLastMoveFrom =
                !hideForPrivacy &&
                !isFogged &&
                lastMove?.from === sq &&
                (mode !== 'fog' ||
                  !visibleSquares ||
                  visibleSquares.has(lastMove.to))
              const isLastMoveTo =
                !hideForPrivacy && !isFogged && lastMove?.to === sq
              const isKingInCheck =
                !hideForPrivacy && checkKingSquare === sq && !isFogged

              const isShielded = !isFogged && shieldMap.has(sq)
              const isFrozen = !isFogged && freezeMap.has(sq)
              const blockadeTurns = !isFogged ? blockadeMap.get(sq) : undefined
              const isCardTarget =
                !hideForPrivacy &&
                activeCard !== null &&
                validCardTargets.has(sq)
              const isDimmedByCard =
                !hideForPrivacy &&
                activeCard !== null &&
                !validCardTargets.has(sq)

              const slideVec = !isFogged ? slideVectors.get(sq) : undefined
              const showClash =
                !hideForPrivacy &&
                !isFogged &&
                clashVfx !== null &&
                clashVfx.square === sq

              const showFile = row === 7
              const showRank = col === 0
              const rotatePiece180 =
                tabletopMode && piece?.color === 'b'

              return (
                <button
                  key={sq}
                  type="button"
                  disabled={!interactive || hideForPrivacy}
                  onClick={() => onSquarePress(sq)}
                  aria-label={sq}
                  style={{
                    backgroundColor: light ? theme.lightSquare : theme.darkSquare,
                    touchAction: 'manipulation',
                  }}
                  className="relative flex items-center justify-center overflow-visible p-0 focus:outline-none disabled:cursor-default"
                >
                  {/* Last move highlight */}
                  {(isLastMoveFrom || isLastMoveTo) && (
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{ backgroundColor: theme.lastMoveOverlay }}
                    />
                  )}

                  {/* Selected square highlight */}
                  {isSelected && (
                    <span
                      className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-amber-400/90"
                      style={{ backgroundColor: theme.selectedOverlay }}
                    />
                  )}

                  {/* King in check crimson pulse */}
                  {isKingInCheck && (
                    <span
                      className="animate-check-pulse pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.82) 0%, rgba(239,68,68,0.42) 56%, rgba(185,28,28,0.18) 100%)',
                      }}
                    />
                  )}

                  {/* Blockade hazard marker */}
                  {blockadeTurns !== undefined && (
                    <span className="blockade-stripes pointer-events-none absolute inset-0 flex items-center justify-center ring-2 ring-inset ring-amber-500/80">
                      <span className="flex flex-col items-center justify-center rounded-md bg-zinc-950/80 px-1 py-0.5 text-amber-400">
                        <Ban className="h-[34%] min-h-[14px] w-[34%] min-w-[14px]" />
                      </span>
                      <span className="tabular-nums-fa absolute right-0.5 top-0.5 rounded bg-amber-500 px-1 text-[8px] font-black leading-[11px] text-zinc-950">
                        {toPersianDigits(blockadeTurns)}
                      </span>
                    </span>
                  )}

                  {/* Shield ring aura */}
                  {isShielded && (
                    <span className="pointer-events-none absolute inset-0 bg-cyan-400/12 ring-2 ring-inset ring-cyan-400/90" />
                  )}

                  {/* Freeze ring aura */}
                  {isFrozen && (
                    <span className="pointer-events-none absolute inset-0 bg-red-500/16 ring-2 ring-inset ring-red-500/90" />
                  )}

                  {/* Fog of war overlay (enemy pieces completely hidden) */}
                  {isFogged ? (
                    <span className="fog-tile animate-fog-subtle pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="h-1 w-1 rounded-full bg-zinc-700/60" />
                    </span>
                  ) : (
                    <>
                      {/* Lightweight 2.5D contact shadow under piece */}
                      {is3D && piece && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-[8%] h-[18%] w-[64%] rounded-full bg-black/48"
                        />
                      )}

                      {/* Piece SVG with GPU smooth slide */}
                      {piece && (
                        <div
                          key={
                            slideVec
                              ? `slide-${sq}-${slideVec.id}`
                              : `static-${sq}-${piece.color}-${piece.type}`
                          }
                          style={
                            slideVec
                              ? ({
                                  '--slide-x': `${slideVec.dx}px`,
                                  '--slide-y': `${slideVec.dy}px`,
                                } as CSSProperties)
                              : undefined
                          }
                          className={`pointer-events-none relative flex h-[86%] w-[86%] items-center justify-center ${
                            slideVec
                              ? 'z-30 animate-piece-slide'
                              : 'z-10'
                          } ${isFrozen ? 'opacity-70' : ''}`}
                        >
                          <div
                            className={`h-full w-full ${
                              rotatePiece180 ? 'rotate-180' : ''
                            } ${is3D ? '-translate-y-[5%] scale-[1.05]' : ''} ${
                              isAnime && isSelected
                                ? 'anime-selected-piece'
                                : isAnime && isKingInCheck
                                  ? 'anime-check-piece'
                                  : ''
                            }`}
                          >
                            <ChessPiece type={piece.type} color={piece.color} />
                          </div>
                        </div>
                      )}

                      {/* Capture Clash VFX overlay (Katana Slash + Black Flash in Anime mode) */}
                      {showClash && clashVfx && (
                        <div
                          key={`clash-${clashVfx.key}`}
                          className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-visible"
                        >
                          {isAnime ? (
                            <>
                              <span className="animate-clash-ring absolute h-[92%] w-[92%] rounded-full border-[3px] border-[#F43F5E] shadow-[0_0_14px_rgba(139,92,246,0.9)]" />
                              <span className="animate-clash-ring absolute h-[64%] w-[64%] rounded-full border-2 border-[#8B5CF6]" />
                              {/* Razor-sharp katana slash streak */}
                              <span className="animate-katana-slash absolute h-[5px] w-[170%] rounded-full bg-gradient-to-r from-transparent via-[#FAFAFA] to-[#F43F5E] shadow-[0_0_12px_rgba(244,63,94,0.95)]" />
                              {/* Jagged Black Flash sparks */}
                              {ANIME_SPARKS.map((spark, sIdx) => (
                                <span
                                  key={sIdx}
                                  style={
                                    {
                                      '--spark-x': `${spark.x}px`,
                                      '--spark-y': `${spark.y}px`,
                                      '--spark-rot': `${spark.rot}deg`,
                                      backgroundColor: spark.color,
                                    } as CSSProperties
                                  }
                                  className="animate-black-flash-bolt absolute h-[3.5px] w-[11px] -skew-x-12"
                                />
                              ))}
                            </>
                          ) : (
                            <>
                              {/* Shockwave ring */}
                              <span className="animate-clash-ring absolute h-[86%] w-[86%] rounded-full border-[3px] border-amber-400 shadow-[0_0_12px_rgba(239,68,68,0.85)]" />
                              <span className="animate-clash-ring absolute h-[66%] w-[66%] rounded-full border-2 border-red-500" />
                              {/* Sharp diagonal blade slash */}
                              <span className="animate-clash-slash absolute h-[4px] w-[145%] rounded-full bg-gradient-to-r from-transparent via-amber-100 to-transparent shadow-[0_0_10px_rgba(239,68,68,0.95)]" />
                              {/* 8 GPU spark shards */}
                              {CLASH_SPARKS.map((spark, sIdx) => (
                                <span
                                  key={sIdx}
                                  style={
                                    {
                                      '--spark-x': `${spark.x}px`,
                                      '--spark-y': `${spark.y}px`,
                                      '--spark-rot': `${spark.rot}deg`,
                                      backgroundColor: spark.color,
                                    } as CSSProperties
                                  }
                                  className="animate-clash-spark absolute h-[3px] w-[8px] rounded-full"
                                />
                              ))}
                            </>
                          )}
                        </div>
                      )}

                      {/* Shield corner badge */}
                      {isShielded && (
                        <span className="pointer-events-none absolute right-0.5 top-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-cyan-400 text-zinc-950 shadow">
                          <Shield className="h-2.5 w-2.5 stroke-[2.6]" />
                        </span>
                      )}

                      {/* Freeze corner badge */}
                      {isFrozen && (
                        <span className="pointer-events-none absolute right-0.5 top-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 text-white shadow">
                          <Lock className="h-2.5 w-2.5 stroke-[2.6]" />
                        </span>
                      )}
                    </>
                  )}

                  {/* Legal move dot / capture ring */}
                  {legalMove && !isCaptureTarget && (
                    <span className="pointer-events-none absolute z-20 h-[27%] w-[27%] rounded-full bg-emerald-400/80 shadow-[0_0_0_1.5px_rgba(9,9,11,0.55)]" />
                  )}
                  {legalMove && isCaptureTarget && (
                    <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[3px] border-emerald-400/90 shadow-[inset_0_0_0_1px_rgba(9,9,11,0.5)]" />
                  )}

                  {/* Card targeting highlights */}
                  {isCardTarget && (
                    <span
                      className={`animate-card-glow pointer-events-none absolute inset-0 z-20 ring-2 ring-inset ${cardRingColor}`}
                    />
                  )}
                  {isDimmedByCard && (
                    <span className="pointer-events-none absolute inset-0 z-10 bg-zinc-950/38" />
                  )}

                  {/* Rank & File coordinate labels */}
                  {showRank && !isFogged && (
                    <span
                      style={{
                        color: light ? theme.coordOnLight : theme.coordOnDark,
                      }}
                      className="pointer-events-none absolute left-0.5 top-0.5 z-10 font-mono text-[8px] font-bold leading-none opacity-80"
                    >
                      {sq[1]}
                    </span>
                  )}
                  {showFile && !isFogged && (
                    <span
                      style={{
                        color: light ? theme.coordOnLight : theme.coordOnDark,
                      }}
                      className="pointer-events-none absolute bottom-0.5 right-0.5 z-10 font-mono text-[8px] font-bold leading-none opacity-80"
                    >
                      {sq[0]}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
})
