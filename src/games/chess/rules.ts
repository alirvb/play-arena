import type { Chess, Color, Move, Square } from 'chess.js'
import type {
  GameMode,
  GameOverInfo,
  TacticalCardType,
  TacticalState,
} from './types'
import { coordsToSquare, otherColor, squareToCoords } from './utils'

export function createInitialTacticalState(): TacticalState {
  return {
    inventory: {
      w: { shield: true, freeze: true, blockade: true },
      b: { shield: true, freeze: true, blockade: true },
    },
    cardUsedThisTurn: false,
    shields: [],
    freezes: [],
    blockades: [],
  }
}

export function cloneTacticalState(state: TacticalState): TacticalState {
  return {
    inventory: {
      w: { ...state.inventory.w },
      b: { ...state.inventory.b },
    },
    cardUsedThisTurn: state.cardUsedThisTurn,
    shields: state.shields.map((s) => ({ ...s })),
    freezes: state.freezes.map((f) => ({ ...f })),
    blockades: state.blockades.map((b) => ({ ...b })),
  }
}

export function getEnPassantVictimSquare(move: Move): Square | null {
  if (!move.flags.includes('e')) return null
  return `${move.to[0]}${move.from[1]}` as Square
}

/**
 * Filter legal moves according to active Tactical Card effects.
 * Preserves legal check escapes and prevents fake stalemates whenever
 * chess.js reports at least one legal move.
 */
export function getEffectiveLegalMoves(
  chess: Chess,
  mode: GameMode,
  tactical: TacticalState,
): Move[] {
  const raw = chess.moves({ verbose: true })
  if (mode !== 'cards' || raw.length === 0) {
    return raw
  }

  const turn = chess.turn()
  const shieldedSquares = new Set<Square>(
    tactical.shields.filter((s) => s.activeFor === turn).map((s) => s.square),
  )
  const frozenSquares = new Set<Square>(
    tactical.freezes
      .filter((f) => f.targetColor === turn)
      .map((f) => f.square),
  )
  const blockedSquares = new Set<Square>(
    tactical.blockades
      .filter((b) => b.remainingHalfMoves > 0)
      .map((b) => b.square),
  )

  if (
    shieldedSquares.size === 0 &&
    frozenSquares.size === 0 &&
    blockedSquares.size === 0
  ) {
    return raw
  }

  const passesShield = (m: Move): boolean => {
    if (shieldedSquares.size === 0) return true
    if (m.captured && shieldedSquares.has(m.to)) return false
    const epVictim = getEnPassantVictimSquare(m)
    if (epVictim && shieldedSquares.has(epVictim)) return false
    return true
  }

  const passesFreeze = (m: Move): boolean => {
    if (frozenSquares.size === 0) return true
    return !frozenSquares.has(m.from)
  }

  const passesBlockade = (m: Move): boolean => {
    if (blockedSquares.size === 0) return true
    return !blockedSquares.has(m.to)
  }

  const fullFiltered = raw.filter(
    (m) => passesShield(m) && passesFreeze(m) && passesBlockade(m),
  )
  if (fullFiltered.length > 0) return fullFiltered

  // Safety relaxation so cards never force illegal checkmate or artificial stalemate
  const relaxBlockade = raw.filter((m) => passesShield(m) && passesFreeze(m))
  if (relaxBlockade.length > 0) return relaxBlockade

  const relaxFreeze = raw.filter((m) => passesShield(m) && passesBlockade(m))
  if (relaxFreeze.length > 0) return relaxFreeze

  const relaxShield = raw.filter((m) => passesFreeze(m) && passesBlockade(m))
  if (relaxShield.length > 0) return relaxShield

  const onlyShield = raw.filter((m) => passesShield(m))
  if (onlyShield.length > 0) return onlyShield

  return raw
}

export function getValidCardTargets(
  chess: Chess,
  card: TacticalCardType,
  actorColor: Color,
  tactical: TacticalState,
): Square[] {
  if (
    tactical.cardUsedThisTurn ||
    !tactical.inventory[actorColor][card]
  ) {
    return []
  }

  const board = chess.board()
  const targets: Square[] = []

  if (card === 'shield') {
    const existing = new Set(tactical.shields.map((s) => s.square))
    for (const row of board) {
      for (const piece of row) {
        if (
          piece &&
          piece.color === actorColor &&
          piece.type !== 'k' &&
          !existing.has(piece.square)
        ) {
          targets.push(piece.square)
        }
      }
    }
    return targets
  }

  if (card === 'freeze') {
    const enemy = otherColor(actorColor)
    const existing = new Set(tactical.freezes.map((f) => f.square))
    for (const row of board) {
      for (const piece of row) {
        if (
          piece &&
          piece.color === enemy &&
          piece.type !== 'k' &&
          !existing.has(piece.square)
        ) {
          targets.push(piece.square)
        }
      }
    }
    return targets
  }

  // Blockade: any empty square without an active blockade
  const existing = new Set(tactical.blockades.map((b) => b.square))
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = coordsToSquare(f, 7 - r)
      if (sq && !board[r][f] && !existing.has(sq)) {
        targets.push(sq)
      }
    }
  }
  return targets
}

export function applyCardEffect(
  tactical: TacticalState,
  card: TacticalCardType,
  target: Square,
  actorColor: Color,
): TacticalState {
  const next = cloneTacticalState(tactical)
  next.inventory[actorColor][card] = false
  next.cardUsedThisTurn = true

  if (card === 'shield') {
    next.shields.push({
      square: target,
      owner: actorColor,
      activeFor: otherColor(actorColor),
    })
  } else if (card === 'freeze') {
    next.freezes.push({
      square: target,
      targetColor: otherColor(actorColor),
      placedBy: actorColor,
    })
  } else {
    next.blockades.push({
      square: target,
      remainingHalfMoves: 2,
      placedBy: actorColor,
    })
  }

  return next
}

export function advanceTacticalAfterMove(
  tactical: TacticalState,
  moverColor: Color,
): TacticalState {
  return {
    inventory: {
      w: { ...tactical.inventory.w },
      b: { ...tactical.inventory.b },
    },
    cardUsedThisTurn: false,
    shields: tactical.shields.filter((s) => s.activeFor !== moverColor),
    freezes: tactical.freezes.filter((f) => f.targetColor !== moverColor),
    blockades: tactical.blockades
      .map((b) => ({
        ...b,
        remainingHalfMoves: b.remainingHalfMoves - 1,
      }))
      .filter((b) => b.remainingHalfMoves > 0),
  }
}

/**
 * Compute Fog of War visible squares for the given viewer color:
 * - Every square occupied by the viewer's own pieces
 * - Every square reachable/attacked by the viewer's pieces
 * - Immediate diagonal capture squares for pawns (even if empty)
 */
export function getFogVisibleSquares(
  chess: Chess,
  viewerColor: Color,
): Set<Square> {
  const visible = new Set<Square>()
  const board = chess.board()

  const pieceAt = (file: number, rank: number) => {
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return undefined
    return board[7 - rank][file]
  }

  const addRay = (
    startFile: number,
    startRank: number,
    df: number,
    dr: number,
  ) => {
    let f = startFile + df
    let r = startRank + dr
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const sq = coordsToSquare(f, r)
      if (!sq) break
      visible.add(sq)
      if (pieceAt(f, r) !== null) break
      f += df
      r += dr
    }
  }

  const knightOffsets = [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ] as const

  const bishopDirs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const

  const rookDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col]
      if (!piece || piece.color !== viewerColor) continue
      visible.add(piece.square)

      const { file, rank } = squareToCoords(piece.square)

      switch (piece.type) {
        case 'p': {
          const dir = viewerColor === 'w' ? 1 : -1
          const startRank = viewerColor === 'w' ? 1 : 6

          // Immediate forward square(s) if empty
          const oneF = coordsToSquare(file, rank + dir)
          if (oneF && pieceAt(file, rank + dir) === null) {
            visible.add(oneF)
            if (rank === startRank) {
              const twoF = coordsToSquare(file, rank + dir * 2)
              if (twoF && pieceAt(file, rank + dir * 2) === null) {
                visible.add(twoF)
              }
            }
          }

          // Immediate diagonal attack/capture squares (even if empty)
          const leftDiag = coordsToSquare(file - 1, rank + dir)
          const rightDiag = coordsToSquare(file + 1, rank + dir)
          if (leftDiag) visible.add(leftDiag)
          if (rightDiag) visible.add(rightDiag)
          break
        }

        case 'n': {
          for (const [df, dr] of knightOffsets) {
            const sq = coordsToSquare(file + df, rank + dr)
            if (sq) visible.add(sq)
          }
          break
        }

        case 'b': {
          for (const [df, dr] of bishopDirs) {
            addRay(file, rank, df, dr)
          }
          break
        }

        case 'r': {
          for (const [df, dr] of rookDirs) {
            addRay(file, rank, df, dr)
          }
          break
        }

        case 'q': {
          for (const [df, dr] of bishopDirs) {
            addRay(file, rank, df, dr)
          }
          for (const [df, dr] of rookDirs) {
            addRay(file, rank, df, dr)
          }
          break
        }

        case 'k': {
          for (let df = -1; df <= 1; df++) {
            for (let dr = -1; dr <= 1; dr++) {
              if (df === 0 && dr === 0) continue
              const sq = coordsToSquare(file + df, rank + dr)
              if (sq) visible.add(sq)
            }
          }
          break
        }
      }
    }
  }

  // Also ensure any legal move destination (e.g., castling target) is revealed
  if (chess.turn() === viewerColor) {
    for (const move of chess.moves({ verbose: true })) {
      visible.add(move.to)
    }
  }

  return visible
}

export function getGameOverInfo(
  chess: Chess,
  totalMoves: number,
): GameOverInfo | null {
  if (!chess.isGameOver()) return null

  if (chess.isCheckmate()) {
    const winner = otherColor(chess.turn())
    return {
      winner,
      reason: 'checkmate',
      reasonLabel: 'کیش و مات',
      totalMoves,
    }
  }

  if (chess.isStalemate()) {
    return {
      winner: null,
      reason: 'stalemate',
      reasonLabel: 'پات',
      totalMoves,
    }
  }

  if (chess.isThreefoldRepetition()) {
    return {
      winner: null,
      reason: 'repetition',
      reasonLabel: 'تساوی (تکرار سه‌باره)',
      totalMoves,
    }
  }

  if (chess.isInsufficientMaterial()) {
    return {
      winner: null,
      reason: 'insufficient',
      reasonLabel: 'تساوی (مهره ناکافی)',
      totalMoves,
    }
  }

  if (chess.isDrawByFiftyMoves()) {
    return {
      winner: null,
      reason: 'fifty-move',
      reasonLabel: 'تساوی (قانون ۵۰ حرکت)',
      totalMoves,
    }
  }

  return {
    winner: null,
    reason: 'draw',
    reasonLabel: 'تساوی',
    totalMoves,
  }
}
