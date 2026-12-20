import {
  Chess,
  type Color,
  type Move,
  type Square,
} from 'chess.js'
import {
  BISHOP,
  BLACK,
  EMPTY,
  FastBoard,
  FLAG_CASTLE,
  FLAG_EP,
  KNIGHT,
  PAWN,
  QUEEN,
  ROOK,
  WHITE,
  algebraicTo0x88,
  moveCaptured,
  moveFrom,
  movePromo,
  moveTo,
  sq0x88ToAlgebraic,
} from './fastEngine'
import { pickBookMove } from './openingBook'
import {
  advanceTacticalAfterMove,
  getEffectiveLegalMoves,
  getValidCardTargets,
} from './rules'
import type {
  BotDifficulty,
  GameMode,
  TacticalCardType,
  TacticalState,
} from './types'
import { coordsToSquare, otherColor, squareToCoords } from './utils'

// Tapered PeSTO piece values (index = piece type 1..6)
const MG_VALUE = [0, 82, 337, 365, 477, 1025, 0]
const EG_VALUE = [0, 94, 281, 297, 512, 936, 0]
const MVV_VALUE = [0, 100, 320, 335, 500, 950, 20_000]
const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0]

// White-perspective PSTs (index 0 = a8, index 63 = h1)
const MG_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  98, 134, 61, 95, 68, 126, 34, -11,
  -6, 7, 26, 31, 65, 56, 25, -20,
  -14, 13, 6, 21, 23, 12, 17, -23,
  -27, -2, -5, 12, 17, 6, 10, -25,
  -26, -4, -4, -10, 3, 3, 33, -12,
  -35, -1, -20, -23, -15, 24, 38, -22,
  0, 0, 0, 0, 0, 0, 0, 0,
]

const EG_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  178, 173, 158, 134, 147, 132, 165, 187,
  94, 100, 85, 67, 56, 53, 82, 84,
  32, 24, 13, 5, -2, 4, 17, 17,
  13, 9, -3, -7, -7, -8, 3, -1,
  4, 7, -6, 1, 0, -5, -1, -8,
  13, 8, 8, 10, 13, 0, 2, -7,
  0, 0, 0, 0, 0, 0, 0, 0,
]

const MG_KNIGHT = [
  -167, -89, -34, -49, 61, -97, -15, -107,
  -73, -41, 72, 36, 23, 62, 7, -17,
  -47, 60, 37, 65, 84, 129, 73, 44,
  -9, 17, 19, 53, 37, 69, 18, 22,
  -13, 4, 16, 13, 28, 19, 21, -8,
  -23, -9, 12, 10, 19, 17, 25, -16,
  -29, -53, -12, -3, -1, 18, -14, -19,
  -105, -21, -58, -33, -17, -28, -19, -23,
]

const EG_KNIGHT = [
  -58, -38, -13, -28, -31, -27, -63, -99,
  -25, -8, -25, -2, -9, -25, -24, -52,
  -24, -20, 10, 9, -1, -9, -19, -41,
  -17, 3, 22, 22, 22, 11, 8, -18,
  -18, -6, 16, 25, 16, 17, 4, -18,
  -23, -3, -1, 15, 10, -3, -20, -22,
  -42, -20, -10, -5, -2, -20, -23, -44,
  -29, -51, -23, -15, -22, -18, -50, -64,
]

const MG_BISHOP = [
  -29, 4, -82, -37, -25, -42, 7, -8,
  -26, 16, -18, -13, 30, 59, 18, -47,
  -16, 37, 43, 40, 35, 50, 37, -2,
  -4, 5, 19, 50, 37, 37, 7, -2,
  -6, 13, 13, 26, 34, 12, 10, 4,
  0, 15, 15, 15, 14, 27, 18, 10,
  4, 15, 16, 0, 7, 21, 33, 1,
  -33, -3, -14, -21, -13, -12, -39, -21,
]

const EG_BISHOP = [
  -14, -21, -11, -8, -7, -9, -17, -24,
  -8, -4, 7, -12, -3, -13, -4, -14,
  2, -8, 0, -1, -2, 6, 0, 4,
  -3, 9, 12, 9, 14, 10, 3, 2,
  -6, 3, 13, 19, 7, 10, -3, -9,
  -12, -3, 8, 10, 13, 3, -7, -15,
  -14, -18, -7, -1, 4, -9, -15, -27,
  -23, -9, -23, -5, -9, -16, -5, -17,
]

const MG_ROOK = [
  32, 42, 32, 51, 63, 9, 31, 43,
  27, 32, 58, 62, 80, 67, 26, 44,
  -5, 19, 26, 36, 17, 45, 61, 16,
  -24, -11, 7, 26, 24, 35, -8, -20,
  -36, -26, -12, -1, 9, -7, 6, -23,
  -45, -25, -16, -17, 3, 0, -5, -33,
  -44, -16, -20, -9, -1, 11, -6, -71,
  -19, -13, 1, 17, 16, 7, -37, -26,
]

const EG_ROOK = [
  13, 10, 18, 15, 12, 12, 8, 5,
  11, 13, 13, 11, -3, 3, 8, 3,
  7, 7, 7, 5, 4, -3, -5, -3,
  4, 3, 13, 1, 2, 1, -1, 2,
  3, 5, 8, 4, -5, -6, -8, -11,
  -4, 0, -5, -1, -7, -12, -8, -16,
  -6, -6, 0, 2, -9, -9, -11, -3,
  -9, 2, 3, -1, -5, -13, 4, -20,
]

const MG_QUEEN = [
  -28, 0, 29, 12, 59, 44, 43, 45,
  -24, -39, -5, 1, -16, 57, 28, 54,
  -13, -17, 7, 8, 29, 56, 47, 57,
  -27, -27, -16, -16, -1, 17, -2, 1,
  -9, -26, -9, -10, -2, -4, 3, -3,
  -14, 2, -11, -2, -5, 2, 14, 5,
  -35, -8, 11, 2, 8, 15, -3, 1,
  -1, -18, -9, 10, -15, -25, -31, -50,
]

const EG_QUEEN = [
  -9, 22, 22, 27, 27, 19, 10, 20,
  -17, 20, 32, 41, 58, 25, 30, 0,
  -20, 6, 9, 49, 47, 35, 19, 9,
  3, 22, 24, 45, 57, 40, 57, 36,
  -18, 28, 19, 47, 31, 34, 39, 23,
  -16, -27, 15, 6, 9, 17, 10, 5,
  -22, -23, -30, -16, -16, -23, -36, -32,
  -33, -28, -22, -43, -5, -32, -20, -41,
]

const MG_KING = [
  -65, 23, 16, -15, -56, -34, 2, 13,
  29, -1, -20, -7, -8, -4, -38, -29,
  -9, 24, 2, -16, -20, 6, 22, -22,
  -17, -20, -12, -27, -30, -25, -14, -36,
  -49, -1, -27, -39, -46, -44, -33, -51,
  -14, -14, -22, -46, -44, -30, -15, -27,
  1, 7, -8, -64, -43, -16, 9, 8,
  -15, 36, 12, -54, 8, -28, 24, 14,
]

const EG_KING = [
  -74, -35, -18, -18, -11, 15, 4, -17,
  -12, 17, 14, 17, 17, 38, 23, 11,
  10, 17, 23, 15, 20, 45, 44, 13,
  -8, 22, 24, 27, 26, 33, 26, 3,
  -18, -4, 21, 24, 27, 23, 9, -11,
  -19, -3, 11, 21, 23, 16, 7, -9,
  -27, -11, 4, 13, 14, 4, -5, -17,
  -53, -34, -21, -11, -28, -14, -24, -43,
]

const MG_PST = [[], MG_PAWN, MG_KNIGHT, MG_BISHOP, MG_ROOK, MG_QUEEN, MG_KING]
const EG_PST = [[], EG_PAWN, EG_KNIGHT, EG_BISHOP, EG_ROOK, EG_QUEEN, EG_KING]
const PASSED_PAWN_MG = [0, 5, 10, 18, 35, 65, 120, 0]
const PASSED_PAWN_EG = [0, 10, 18, 35, 68, 128, 210, 0]

const MATE_SCORE = 50_000
const MATE_THRESHOLD = 48_000
const MAX_PLY = 32
const DELTA_MARGIN = 975

// Power-of-2 zero-GC Transposition Table (32,768 slots — compact for mobile RAM)
const TT_SIZE = 32_768
const TT_MASK = TT_SIZE - 1
const TT_EMPTY = 0
const TT_EXACT = 1
const TT_LOWER = 2
const TT_UPPER = 3

const ttHashHi = new Int32Array(TT_SIZE)
const ttHashLo = new Int32Array(TT_SIZE)
const ttDepth = new Int8Array(TT_SIZE)
const ttFlag = new Uint8Array(TT_SIZE)
const ttScore = new Int32Array(TT_SIZE)
const ttMove = new Int32Array(TT_SIZE)

function clearTt(): void {
  ttFlag.fill(TT_EMPTY)
}

function scoreToTt(score: number, ply: number): number {
  if (score > MATE_THRESHOLD) return score + ply
  if (score < -MATE_THRESHOLD) return score - ply
  return score
}

function scoreFromTt(score: number, ply: number): number {
  if (score > MATE_THRESHOLD) return score - ply
  if (score < -MATE_THRESHOLD) return score + ply
  return score
}

// Reusable move & score buffers per ply (zero allocations during search)
const MOVE_BUFS: Int32Array[] = Array.from(
  { length: MAX_PLY + 4 },
  () => new Int32Array(256),
)
const SCORE_BUFS: Int32Array[] = Array.from(
  { length: MAX_PLY + 4 },
  () => new Int32Array(256),
)

// Reusable scratch arrays for evaluation
const wPawnCount = new Int8Array(8)
const bPawnCount = new Int8Array(8)
const wPawnMinR = new Int8Array(8) // lowest r (closest to rank 8 = 0)
const bPawnMaxR = new Int8Array(8) // highest r (closest to rank 1 = 7)
const wRookCols = new Int8Array(10)
const wRookRows = new Int8Array(10)
const bRookCols = new Int8Array(10)
const bRookRows = new Int8Array(10)

/**
 * Fast tapered Midgame/Endgame evaluation from side-to-move's perspective.
 * Zero heap allocations per node.
 */
function evaluateFast(fb: FastBoard): number {
  const b = fb.board
  let mg = 0
  let eg = 0
  let phase = 0

  let wBishops = 0
  let bBishops = 0
  let wUndeveloped = 0
  let bUndeveloped = 0
  let wQueenMoved = false
  let bQueenMoved = false
  let wRookLen = 0
  let bRookLen = 0

  wPawnCount.fill(0)
  bPawnCount.fill(0)
  wPawnMinR.fill(8)
  bPawnMaxR.fill(-1)

  for (let r = 0; r < 8; r++) {
    const base = r << 4
    for (let c = 0; c < 8; c++) {
      const p = b[base | c]
      if (p === EMPTY) continue
      const t = p & 7
      phase += PHASE_WEIGHT[t]

      if ((p & 8) === WHITE) {
        const idx = (r << 3) | c
        mg += MG_VALUE[t] + MG_PST[t][idx]
        eg += EG_VALUE[t] + EG_PST[t][idx]

        if (t === PAWN) {
          wPawnCount[c] += 1
          if (r < wPawnMinR[c]) wPawnMinR[c] = r
        } else if (t === BISHOP) {
          wBishops += 1
          if (r === 7 && (c === 2 || c === 5)) wUndeveloped += 1
        } else if (t === KNIGHT) {
          if (r === 7 && (c === 1 || c === 6)) wUndeveloped += 1
        } else if (t === ROOK) {
          wRookCols[wRookLen] = c
          wRookRows[wRookLen] = r
          wRookLen += 1
        } else if (t === QUEEN) {
          if (r !== 7 || c !== 3) wQueenMoved = true
        }
      } else {
        const idx = ((7 - r) << 3) | c
        mg -= MG_VALUE[t] + MG_PST[t][idx]
        eg -= EG_VALUE[t] + EG_PST[t][idx]

        if (t === PAWN) {
          bPawnCount[c] += 1
          if (r > bPawnMaxR[c]) bPawnMaxR[c] = r
        } else if (t === BISHOP) {
          bBishops += 1
          if (r === 0 && (c === 2 || c === 5)) bUndeveloped += 1
        } else if (t === KNIGHT) {
          if (r === 0 && (c === 1 || c === 6)) bUndeveloped += 1
        } else if (t === ROOK) {
          bRookCols[bRookLen] = c
          bRookRows[bRookLen] = r
          bRookLen += 1
        } else if (t === QUEEN) {
          if (r !== 0 || c !== 3) bQueenMoved = true
        }
      }
    }
  }

  if (phase > 24) phase = 24

  // Bishop pair
  if (wBishops >= 2) {
    mg += 32
    eg += 48
  }
  if (bBishops >= 2) {
    mg -= 32
    eg -= 48
  }

  // Pawn structure (doubled, isolated, passed)
  for (let c = 0; c < 8; c++) {
    const wc = wPawnCount[c]
    const bc = bPawnCount[c]
    if (wc > 1) {
      mg -= (wc - 1) * 14
      eg -= (wc - 1) * 18
    }
    if (bc > 1) {
      mg += (bc - 1) * 14
      eg += (bc - 1) * 18
    }
    if (wc > 0) {
      const left = c > 0 ? wPawnCount[c - 1] : 0
      const right = c < 7 ? wPawnCount[c + 1] : 0
      if (left === 0 && right === 0) {
        mg -= 14
        eg -= 18
      }
      // White advances r: 6 -> 0. Black blocks if black pawn is at br < wr (closer to rank 8).
      const wr = wPawnMinR[c]
      let passed = true
      for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc
        if (nc < 0 || nc > 7 || bPawnCount[nc] === 0) continue
        for (let rr = 0; rr < wr; rr++) {
          if (b[(rr << 4) | nc] === (BLACK | PAWN)) {
            passed = false
            break
          }
        }
        if (!passed) break
      }
      if (passed) {
        const adv = 7 - wr
        mg += PASSED_PAWN_MG[adv]
        eg += PASSED_PAWN_EG[adv]
      }
    }
    if (bc > 0) {
      const left = c > 0 ? bPawnCount[c - 1] : 0
      const right = c < 7 ? bPawnCount[c + 1] : 0
      if (left === 0 && right === 0) {
        mg += 14
        eg += 18
      }
      // Black advances r: 1 -> 7. White blocks if white pawn is at wr > br.
      const br = bPawnMaxR[c]
      let passed = true
      for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc
        if (nc < 0 || nc > 7 || wPawnCount[nc] === 0) continue
        for (let rr = br + 1; rr <= 7; rr++) {
          if (b[(rr << 4) | nc] === (WHITE | PAWN)) {
            passed = false
            break
          }
        }
        if (!passed) break
      }
      if (passed) {
        mg -= PASSED_PAWN_MG[br]
        eg -= PASSED_PAWN_EG[br]
      }
    }
  }

  // Rooks on open / semi-open files & 7th rank
  for (let i = 0; i < wRookLen; i++) {
    const c = wRookCols[i]
    const r = wRookRows[i]
    if (wPawnCount[c] === 0) {
      if (bPawnCount[c] === 0) {
        mg += 24
        eg += 16
      } else {
        mg += 12
        eg += 8
      }
    }
    if (r === 1) {
      mg += 22
      eg += 34
    }
  }
  for (let i = 0; i < bRookLen; i++) {
    const c = bRookCols[i]
    const r = bRookRows[i]
    if (bPawnCount[c] === 0) {
      if (wPawnCount[c] === 0) {
        mg -= 24
        eg -= 16
      } else {
        mg -= 12
        eg -= 8
      }
    }
    if (r === 6) {
      mg -= 22
      eg -= 34
    }
  }

  // King safety (pawn shield, open files, center exposure)
  const wkr = fb.wKingSq >> 4
  const wkc = fb.wKingSq & 7
  const bkr = fb.bKingSq >> 4
  const bkc = fb.bKingSq & 7

  if (wkr === 7 && (wkc >= 6 || wkc <= 2)) {
    mg += 26
    const sc = wkc > 0 ? wkc - 1 : 0
    const ec = wkc < 7 ? wkc + 1 : 7
    for (let c = sc; c <= ec; c++) {
      if (b[(6 << 4) | c] === (WHITE | PAWN)) mg += 16
      else if (b[(5 << 4) | c] === (WHITE | PAWN)) mg += 8
      else mg -= wPawnCount[c] === 0 && bPawnCount[c] === 0 ? 24 : 12
    }
  } else if (wkr >= 6 && wkc >= 3 && wkc <= 5 && phase >= 14) {
    mg -= 22
  }

  if (bkr === 0 && (bkc >= 6 || bkc <= 2)) {
    mg -= 26
    const sc = bkc > 0 ? bkc - 1 : 0
    const ec = bkc < 7 ? bkc + 1 : 7
    for (let c = sc; c <= ec; c++) {
      if (b[(1 << 4) | c] === (BLACK | PAWN)) mg -= 16
      else if (b[(2 << 4) | c] === (BLACK | PAWN)) mg -= 8
      else mg += wPawnCount[c] === 0 && bPawnCount[c] === 0 ? 24 : 12
    }
  } else if (bkr <= 1 && bkc >= 3 && bkc <= 5 && phase >= 14) {
    mg += 22
  }

  // Discourage early queen sorties while minors sit undeveloped
  if (wQueenMoved && wUndeveloped >= 2 && phase >= 18) mg -= wUndeveloped * 14
  if (bQueenMoved && bUndeveloped >= 2 && phase >= 18) mg += bUndeveloped * 14

  const score = ((mg * phase + eg * (24 - phase)) / 24) | 0
  return fb.side === WHITE ? score : -score
}

interface SearchCtx {
  deadline: number
  aborted: boolean
  nodes: number
  qMaxDepth: number
  allowNullMove: boolean
  maxExtensions: number
  killers0: Int32Array
  killers1: Int32Array
  history: Int32Array // side/from/to compact: 2 * 64 * 64 = 8192
  cardShieldMask: Set<number> | null // enemy squares protected on ply 1
  cardFreezeMask: Set<number> | null // ply-1 side squares frozen
  cardBlockMask: Set<number> | null // ply-1 blocked target squares
}

function sqTo64(sq: number): number {
  return ((sq >> 4) << 3) | (sq & 7)
}

function scoreMoves(
  fb: FastBoard,
  moves: Int32Array,
  scores: Int32Array,
  count: number,
  ttMoveVal: number,
  ply: number,
  ctx: SearchCtx,
): void {
  const b = fb.board
  const k0 = ply < MAX_PLY ? ctx.killers0[ply] : 0
  const k1 = ply < MAX_PLY ? ctx.killers1[ply] : 0
  const sideOffset = fb.side === WHITE ? 0 : 4096

  for (let i = 0; i < count; i++) {
    const m = moves[i]
    if (ttMoveVal && m === ttMoveVal) {
      scores[i] = 2_000_000
      continue
    }
    const promo = movePromo(m)
    const cap = moveCaptured(m)
    if (promo) {
      scores[i] = 950_000 + MVV_VALUE[promo]
      continue
    }
    if (cap) {
      const attacker = b[moveFrom(m)] & 7
      scores[i] = 500_000 + MVV_VALUE[cap & 7] * 16 - MVV_VALUE[attacker]
      continue
    }
    if (m === k0) {
      scores[i] = 300_000
      continue
    }
    if (m === k1) {
      scores[i] = 280_000
      continue
    }
    if (m & FLAG_CASTLE) {
      scores[i] = 50_000
      continue
    }
    const hIdx = sideOffset + (sqTo64(moveFrom(m)) << 6) + sqTo64(moveTo(m))
    scores[i] = ctx.history[hIdx]
  }
}

function pickNextBest(
  moves: Int32Array,
  scores: Int32Array,
  start: number,
  count: number,
): number {
  let bestIdx = start
  let bestScore = scores[start]
  for (let i = start + 1; i < count; i++) {
    if (scores[i] > bestScore) {
      bestScore = scores[i]
      bestIdx = i
    }
  }
  if (bestIdx !== start) {
    const tm = moves[start]
    moves[start] = moves[bestIdx]
    moves[bestIdx] = tm
    const ts = scores[start]
    scores[start] = scores[bestIdx]
    scores[bestIdx] = ts
  }
  return moves[start]
}

function passesPly1Cards(move: number, side: number, ctx: SearchCtx): boolean {
  const from = moveFrom(move)
  const to = moveTo(move)
  if (ctx.cardFreezeMask && ctx.cardFreezeMask.has(from)) return false
  if (ctx.cardBlockMask && ctx.cardBlockMask.has(to)) return false
  if (ctx.cardShieldMask) {
    if (moveCaptured(move) && ctx.cardShieldMask.has(to)) return false
    if (move & FLAG_EP) {
      const capSq = side === WHITE ? to + 16 : to - 16
      if (ctx.cardShieldMask.has(capSq)) return false
    }
  }
  return true
}

function checkTime(ctx: SearchCtx): boolean {
  ctx.nodes += 1
  if ((ctx.nodes & 1023) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true
  }
  return ctx.aborted
}

function quiescence(
  fb: FastBoard,
  alpha: number,
  beta: number,
  qDepth: number,
  ply: number,
  ctx: SearchCtx,
): number {
  if (checkTime(ctx)) return 0

  const inCheck = fb.inCheck()
  let standPat = -Infinity

  if (!inCheck) {
    standPat = evaluateFast(fb)
    if (standPat >= beta) return beta
    if (standPat > alpha) alpha = standPat
  }

  if (qDepth <= 0 || ply >= MAX_PLY) {
    return inCheck ? evaluateFast(fb) : standPat
  }

  const moves = MOVE_BUFS[ply]
  const scores = SCORE_BUFS[ply]
  const count = fb.generatePseudoLegal(moves, !inCheck)
  scoreMoves(fb, moves, scores, count, 0, ply, ctx)

  let legalCount = 0
  for (let i = 0; i < count; i++) {
    const m = pickNextBest(moves, scores, i, count)
    const cap = moveCaptured(m)
    const promo = movePromo(m)

    // Delta pruning when not in check
    if (
      !inCheck &&
      !promo &&
      cap &&
      standPat + MVV_VALUE[cap & 7] + DELTA_MARGIN < alpha
    ) {
      continue
    }

    if (!fb.makeMove(m)) continue
    legalCount += 1

    const score = -quiescence(fb, -beta, -alpha, qDepth - 1, ply + 1, ctx)
    fb.unmakeMove()

    if (ctx.aborted) return 0
    if (score >= beta) return beta
    if (score > alpha) alpha = score
  }

  if (inCheck && legalCount === 0) return -MATE_SCORE + ply
  return alpha
}

function negamax(
  fb: FastBoard,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  allowNull: boolean,
  extensions: number,
  usePly1Cards: boolean,
  ctx: SearchCtx,
): number {
  if (checkTime(ctx)) return 0

  if (ply > 0) {
    if (fb.halfMove >= 100 || fb.isRepetition() || fb.isInsufficientMaterial()) {
      return 0
    }
  }

  const inCheck = fb.inCheck()
  let effDepth = depth
  let nextExt = extensions
  if (inCheck && extensions < ctx.maxExtensions && ply < MAX_PLY - 4) {
    effDepth += 1
    nextExt += 1
  }

  const origAlpha = alpha
  let ttBest = 0
  const ttIdx = fb.hashLo & TT_MASK

  if (!usePly1Cards && ttFlag[ttIdx] !== TT_EMPTY) {
    if (ttHashHi[ttIdx] === fb.hashHi && ttHashLo[ttIdx] === fb.hashLo) {
      ttBest = ttMove[ttIdx]
      if (ttDepth[ttIdx] >= effDepth && ply > 0) {
        const s = scoreFromTt(ttScore[ttIdx], ply)
        const f = ttFlag[ttIdx]
        if (f === TT_EXACT) return s
        if (f === TT_LOWER && s > alpha) alpha = s
        else if (f === TT_UPPER && s < beta) beta = s
        if (alpha >= beta) return s
      }
    }
  }

  if (effDepth <= 0 || ply >= MAX_PLY) {
    return quiescence(fb, alpha, beta, ctx.qMaxDepth, ply, ctx)
  }

  // Null-Move Pruning (guarded: Hard only, depth >= 3, not in check, non-pawn pieces present, no card overrides)
  if (
    ctx.allowNullMove &&
    allowNull &&
    !inCheck &&
    !usePly1Cards &&
    ply > 0 &&
    effDepth >= 3 &&
    fb.hasNonPawnPiece(fb.side)
  ) {
    const R = effDepth >= 5 ? 3 : 2
    fb.makeNullMove()
    const score = -negamax(
      fb,
      effDepth - 1 - R,
      -beta,
      -beta + 1,
      ply + 1,
      false,
      nextExt,
      false,
      ctx,
    )
    fb.unmakeNullMove()
    if (ctx.aborted) return 0
    if (score >= beta && score < MATE_THRESHOLD) return beta
  }

  const moves = MOVE_BUFS[ply]
  const scores = SCORE_BUFS[ply]
  const count = fb.generatePseudoLegal(moves, false)
  scoreMoves(fb, moves, scores, count, ttBest, ply, ctx)

  let bestScore = -Infinity
  let bestMove = 0
  let legalCount = 0
  let filteredOut = 0
  const sideOffset = fb.side === WHITE ? 0 : 4096

  for (let i = 0; i < count; i++) {
    const m = pickNextBest(moves, scores, i, count)
    if (usePly1Cards && !passesPly1Cards(m, fb.side, ctx)) {
      filteredOut += 1
      continue
    }
    if (!fb.makeMove(m)) continue
    legalCount += 1

    const score = -negamax(
      fb,
      effDepth - 1,
      -beta,
      -alpha,
      ply + 1,
      true,
      nextExt,
      false,
      ctx,
    )
    fb.unmakeMove()

    if (ctx.aborted) return 0

    if (score > bestScore) {
      bestScore = score
      bestMove = m
    }
    if (score > alpha) {
      alpha = score
    }
    if (alpha >= beta) {
      if (!moveCaptured(m) && !movePromo(m) && ply < MAX_PLY) {
        if (ctx.killers0[ply] !== m) {
          ctx.killers1[ply] = ctx.killers0[ply]
          ctx.killers0[ply] = m
        }
        const hIdx = sideOffset + (sqTo64(moveFrom(m)) << 6) + sqTo64(moveTo(m))
        ctx.history[hIdx] = Math.min(200_000, ctx.history[hIdx] + effDepth * effDepth)
      }
      break
    }
  }

  // Fallback if card constraints blocked every single legal move (preserve check escapes/avoid fake stalemate)
  if (usePly1Cards && legalCount === 0 && filteredOut > 0) {
    return negamax(fb, depth, origAlpha, beta, ply, allowNull, extensions, false, ctx)
  }

  if (legalCount === 0) {
    return inCheck ? -MATE_SCORE + ply : 0
  }

  if (!usePly1Cards) {
    const existingDepth = ttFlag[ttIdx] === TT_EMPTY ? -1 : ttDepth[ttIdx]
    if (effDepth >= existingDepth) {
      ttHashHi[ttIdx] = fb.hashHi
      ttHashLo[ttIdx] = fb.hashLo
      ttDepth[ttIdx] = effDepth
      ttScore[ttIdx] = scoreToTt(bestScore, ply)
      ttMove[ttIdx] = bestMove
      ttFlag[ttIdx] =
        bestScore <= origAlpha
          ? TT_UPPER
          : bestScore >= beta
            ? TT_LOWER
            : TT_EXACT
    }
  }

  return bestScore
}

function fastMoveToChessJs(fastMove: number, legalMoves: Move[]): Move | null {
  const from = sq0x88ToAlgebraic(moveFrom(fastMove))
  const to = sq0x88ToAlgebraic(moveTo(fastMove))
  const promoNum = movePromo(fastMove)
  const promoChar =
    promoNum === QUEEN
      ? 'q'
      : promoNum === ROOK
        ? 'r'
        : promoNum === BISHOP
          ? 'b'
          : promoNum === KNIGHT
            ? 'n'
            : undefined

  for (const m of legalMoves) {
    if (m.from === from && m.to === to && (promoChar ? m.promotion === promoChar : !m.promotion)) {
      return m
    }
  }
  return null
}

function buildPly1CardMasks(
  mode: GameMode,
  tactical: TacticalState,
  rootMover: Color,
): {
  shieldMask: Set<number> | null
  freezeMask: Set<number> | null
  blockMask: Set<number> | null
} {
  if (mode !== 'cards') {
    return { shieldMask: null, freezeMask: null, blockMask: null }
  }
  const afterRoot = advanceTacticalAfterMove(tactical, rootMover)
  const opp = otherColor(rootMover)
  const shielded = afterRoot.shields
    .filter((s) => s.activeFor === opp)
    .map((s) => algebraicTo0x88(s.square))
  const frozen = afterRoot.freezes
    .filter((f) => f.targetColor === opp)
    .map((f) => algebraicTo0x88(f.square))
  const blocked = afterRoot.blockades
    .filter((b) => b.remainingHalfMoves > 0)
    .map((b) => algebraicTo0x88(b.square))

  return {
    shieldMask: shielded.length > 0 ? new Set(shielded) : null,
    freezeMask: frozen.length > 0 ? new Set(frozen) : null,
    blockMask: blocked.length > 0 ? new Set(blocked) : null,
  }
}

export interface AiCardDecision {
  card: TacticalCardType
  target: Square
}

function getPassedPawnFrontSquare(
  chess: Chess,
  pawnColor: Color,
): Square | null {
  const board = chess.board()
  const enemy = otherColor(pawnColor)
  let best: { sq: Square; adv: number } | null = null

  for (let r = 0; r < 8; r++) {
    const rank = 7 - r
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (!p || p.type !== 'p' || p.color !== pawnColor) continue
      const adv = pawnColor === 'w' ? rank : 7 - rank
      if (adv < 4) continue

      let blockedByEnemyPawn = false
      for (let rr = 0; rr < 8; rr++) {
        const erank = 7 - rr
        for (let cc = Math.max(0, c - 1); cc <= Math.min(7, c + 1); cc++) {
          const ep = board[rr][cc]
          if (ep && ep.type === 'p' && ep.color === enemy) {
            if (pawnColor === 'w' ? erank > rank : erank < rank) {
              blockedByEnemyPawn = true
              break
            }
          }
        }
        if (blockedByEnemyPawn) break
      }
      if (!blockedByEnemyPawn) {
        const frontRank = pawnColor === 'w' ? rank + 1 : rank - 1
        const sq = coordsToSquare(c, frontRank)
        if (sq && !chess.get(sq) && (!best || adv > best.adv)) {
          best = { sq, adv }
        }
      }
    }
  }
  return best?.sq ?? null
}

const CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5'])
const INNER_RING_SQUARES = new Set<Square>([
  'c3',
  'd3',
  'e3',
  'f3',
  'c4',
  'f4',
  'c5',
  'f5',
  'c6',
  'd6',
  'e6',
  'f6',
])
const CARD_VALUE: Record<string, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 950,
  k: 20_000,
}

/**
 * Smart tactical card decision in Cards mode.
 * Hard uses cards decisively to protect raids, freeze key defenders/attackers,
 * and blockade advanced passed pawns or dangerous center squares.
 */
export function pickAiCardAction(
  chess: Chess,
  tactical: TacticalState,
  difficulty: BotDifficulty,
  botColor: Color,
): AiCardDecision | null {
  if (tactical.cardUsedThisTurn) return null
  const inv = tactical.inventory[botColor]
  if (!inv.shield && !inv.freeze && !inv.blockade) return null

  const moveNumber = chess.history().length
  const opponent = otherColor(botColor)
  const isHard = difficulty === 'hard'
  const isMedium = difficulty === 'medium'

  if (!isHard && moveNumber < 2) return null

  // 1. SHIELD: Protect a threatened high-value AI piece (Q, R, B, N)
  if (inv.shield) {
    const shieldTargets = getValidCardTargets(chess, 'shield', botColor, tactical)
    if (shieldTargets.length > 0) {
      const threatened: { sq: Square; value: number }[] = []
      for (const sq of shieldTargets) {
        const piece = chess.get(sq)
        if (!piece || CARD_VALUE[piece.type] < 300) continue
        if (chess.isAttacked(sq, opponent)) {
          const defended = chess.isAttacked(sq, botColor)
          threatened.push({
            sq,
            value: CARD_VALUE[piece.type] + (defended ? 0 : 280),
          })
        }
      }
      if (threatened.length > 0) {
        threatened.sort((a, b) => b.value - a.value)
        if (isHard || Math.random() < (isMedium ? 0.65 : 0.35)) {
          return { card: 'shield', target: threatened[0].sq }
        }
      }
    }
  }

  // 2. FREEZE: Lock an enemy key defender or attacking Queen/Rook/minor
  if (inv.freeze) {
    const freezeTargets = getValidCardTargets(chess, 'freeze', botColor, tactical)
    if (freezeTargets.length > 0) {
      const candidates: { sq: Square; priority: number }[] = []
      for (const sq of freezeTargets) {
        const piece = chess.get(sq)
        if (!piece || CARD_VALUE[piece.type] < 300) continue
        let priority = CARD_VALUE[piece.type]
        if (CENTER_SQUARES.has(sq)) priority += 180
        else if (INNER_RING_SQUARES.has(sq)) priority += 80
        const { rank } = squareToCoords(sq)
        if (botColor === 'w' ? rank <= 3 : rank >= 4) priority += 160
        candidates.push({ sq, priority })
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.priority - a.priority)
        const top = candidates[0]
        const worthwhile = isHard ? top.priority >= 560 : top.priority >= 420
        if (worthwhile && (isHard || Math.random() < (isMedium ? 0.42 : 0.22))) {
          return { card: 'freeze', target: top.sq }
        }
      }
    }
  }

  // 3. BLOCKADE: Choke enemy passed pawn or lock contested central square
  if (inv.blockade) {
    const valid = new Set(
      getValidCardTargets(chess, 'blockade', botColor, tactical),
    )

    const passedBlock = getPassedPawnFrontSquare(chess, opponent)
    if (passedBlock && valid.has(passedBlock)) {
      if (isHard || Math.random() < 0.7) {
        return { card: 'blockade', target: passedBlock }
      }
    }

    if (moveNumber >= 4 && moveNumber <= 40) {
      const preferred: Square[] = []
      for (const sq of ['e4', 'd4', 'e5', 'd5', 'c4', 'f4', 'c5', 'f5'] as Square[]) {
        if (valid.has(sq)) preferred.push(sq)
      }
      if (
        preferred.length > 0 &&
        Math.random() < (isHard ? 0.32 : isMedium ? 0.22 : 0.14)
      ) {
        const pick =
          preferred[Math.floor(Math.random() * Math.min(4, preferred.length))]
        return { card: 'blockade', target: pick }
      }
    }
  }

  return null
}

export interface AiSearchResult {
  move: Move | null
  depthReached: number
  score: number
  nodes: number
  elapsedMs: number
  fromBook: boolean
}

export interface PickAiMoveOptions {
  timeBudgetMs?: number
  maxDepth?: number
  historyFens?: string[]
  useOpeningBook?: boolean
}

export function pickAiMoveDetailed(
  fen: string,
  difficulty: BotDifficulty,
  mode: GameMode,
  tactical: TacticalState,
  options?: PickAiMoveOptions,
): AiSearchResult {
  const startedAt = Date.now()
  const chess = new Chess(fen)
  const legalMoves = getEffectiveLegalMoves(chess, mode, tactical)

  if (legalMoves.length === 0) {
    return {
      move: null,
      depthReached: 0,
      score: 0,
      nodes: 0,
      elapsedMs: Date.now() - startedAt,
      fromBook: false,
    }
  }

  if (legalMoves.length === 1) {
    return {
      move: legalMoves[0],
      depthReached: 1,
      score: 0,
      nodes: 1,
      elapsedMs: Date.now() - startedAt,
      fromBook: false,
    }
  }

  // Opening Book lookup (Classic mode)
  const hasActiveCardEffect =
    mode === 'cards' &&
    (tactical.shields.length > 0 ||
      tactical.freezes.length > 0 ||
      tactical.blockades.length > 0)
  const allowBook =
    options?.useOpeningBook !== false &&
    difficulty !== 'easy' &&
    mode === 'classic' &&
    !hasActiveCardEffect

  if (allowBook && (difficulty === 'hard' || Math.random() < 0.72)) {
    const bookMove = pickBookMove(fen, legalMoves, false)
    if (bookMove) {
      return {
        move: bookMove,
        depthReached: 0,
        score: 0,
        nodes: 1,
        elapsedMs: Date.now() - startedAt,
        fromBook: true,
      }
    }
  }

  clearTt()

  const fb = new FastBoard()
  fb.loadFen(fen)
  if (options?.historyFens && options.historyFens.length > 0) {
    fb.seedHistoryFens(options.historyFens)
  }

  const rootMasks = buildPly1CardMasks(mode, tactical, chess.turn())
  const hasPly1Cards = Boolean(
    rootMasks.shieldMask || rootMasks.freezeMask || rootMasks.blockMask,
  )

  // Map chess.js legal moves to fast move ints for exact root card compliance
  const rootFastMoves = new Int32Array(legalMoves.length)
  const rootScores = new Int32Array(legalMoves.length)
  const pseudoBuf = MOVE_BUFS[0]
  const pseudoCount = fb.generatePseudoLegal(pseudoBuf, false)
  let rootCount = 0

  for (const lm of legalMoves) {
    const fSq = algebraicTo0x88(lm.from)
    const tSq = algebraicTo0x88(lm.to)
    const promo =
      lm.promotion === 'q'
        ? QUEEN
        : lm.promotion === 'r'
          ? ROOK
          : lm.promotion === 'b'
            ? BISHOP
            : lm.promotion === 'n'
              ? KNIGHT
              : 0
    for (let i = 0; i < pseudoCount; i++) {
      const pm = pseudoBuf[i]
      if (moveFrom(pm) === fSq && moveTo(pm) === tSq && movePromo(pm) === promo) {
        rootFastMoves[rootCount++] = pm
        break
      }
    }
  }

  // Easy: friendly beginner (~800 Elo) — shallow search with controlled eval noise
  if (difficulty === 'easy') {
    const ctx: SearchCtx = {
      deadline: startedAt + 120,
      aborted: false,
      nodes: 0,
      qMaxDepth: 0,
      allowNullMove: false,
      maxExtensions: 0,
      killers0: new Int32Array(MAX_PLY),
      killers1: new Int32Array(MAX_PLY),
      history: new Int32Array(8192),
      cardShieldMask: rootMasks.shieldMask,
      cardFreezeMask: rootMasks.freezeMask,
      cardBlockMask: rootMasks.blockMask,
    }
    const candidates: { move: Move; score: number }[] = []
    for (let i = 0; i < rootCount; i++) {
      const fm = rootFastMoves[i]
      if (!fb.makeMove(fm)) continue
      const score = -negamax(fb, 0, -Infinity, Infinity, 1, false, 0, hasPly1Cards, ctx)
      fb.unmakeMove()
      const mapped = fastMoveToChessJs(fm, legalMoves)
      if (mapped) {
        candidates.push({
          move: mapped,
          score: score + (Math.random() - 0.5) * 210,
        })
      }
    }
    candidates.sort((a, b) => b.score - a.score)
    const pool = candidates.slice(0, Math.min(3, candidates.length))
    const chosen = pool[Math.floor(Math.random() * pool.length)]
    return {
      move: chosen?.move ?? legalMoves[0],
      depthReached: 1,
      score: Math.round(chosen?.score ?? 0),
      nodes: ctx.nodes,
      elapsedMs: Date.now() - startedAt,
      fromBook: false,
    }
  }

  // Medium & Hard: Iterative Deepening Alpha-Beta Engine
  const defaultBudget = difficulty === 'hard' ? 1100 : 380
  const defaultMaxDepth = difficulty === 'hard' ? 8 : 4
  const timeBudgetMs = options?.timeBudgetMs ?? defaultBudget
  const maxDepth = options?.maxDepth ?? defaultMaxDepth

  const ctx: SearchCtx = {
    deadline: startedAt + timeBudgetMs,
    aborted: false,
    nodes: 0,
    qMaxDepth: difficulty === 'hard' ? 8 : 4,
    allowNullMove: difficulty === 'hard',
    maxExtensions: difficulty === 'hard' ? 3 : 1,
    killers0: new Int32Array(MAX_PLY),
    killers1: new Int32Array(MAX_PLY),
    history: new Int32Array(8192),
    cardShieldMask: rootMasks.shieldMask,
    cardFreezeMask: rootMasks.freezeMask,
    cardBlockMask: rootMasks.blockMask,
  }

  let bestFastMove = rootFastMoves[0]
  let bestScore = -Infinity
  let depthReached = 0

  for (let depth = 1; depth <= maxDepth; depth++) {
    if (depth > 1 && Date.now() >= ctx.deadline) break

    scoreMoves(fb, rootFastMoves, rootScores, rootCount, bestFastMove, 0, ctx)
    let iterBestMove = rootFastMoves[0]
    let iterBestScore = -Infinity
    let alpha = -Infinity
    const beta = Infinity

    for (let i = 0; i < rootCount; i++) {
      const m = pickNextBest(rootFastMoves, rootScores, i, rootCount)
      if (!fb.makeMove(m)) continue

      const score = -negamax(
        fb,
        depth - 1,
        -beta,
        -alpha,
        1,
        true,
        0,
        hasPly1Cards,
        ctx,
      )
      fb.unmakeMove()

      if (ctx.aborted) break

      if (score > iterBestScore) {
        iterBestScore = score
        iterBestMove = m
      }
      if (score > alpha) {
        alpha = score
      }
    }

    if (ctx.aborted) break

    bestFastMove = iterBestMove
    bestScore = iterBestScore
    depthReached = depth

    if (bestScore >= MATE_THRESHOLD) break
  }

  const mapped = fastMoveToChessJs(bestFastMove, legalMoves) ?? legalMoves[0]
  return {
    move: mapped,
    depthReached,
    score: bestScore,
    nodes: ctx.nodes,
    elapsedMs: Date.now() - startedAt,
    fromBook: false,
  }
}

export function pickAiMove(
  fen: string,
  difficulty: BotDifficulty,
  mode: GameMode,
  tactical: TacticalState,
  options?: PickAiMoveOptions,
): Move | null {
  return pickAiMoveDetailed(fen, difficulty, mode, tactical, options).move
}
