/**
 * Ultra-fast 0x88 chess engine optimized for AI search (zero-allocation hot paths).
 * Matches chess.js rules exactly (castling, en passant, promotions, pins, checks).
 *
 * Piece encoding (Int8Array(128)):
 *   0 = empty
 *   1..6  = White P, N, B, R, Q, K
 *   9..14 = Black P, N, B, R, Q, K
 *   (color bit: 0 = white, 8 = black; type = piece & 7)
 *
 * Move encoding (32-bit int):
 *   bits 0..6:   from (0x88 sq)
 *   bits 7..13:  to   (0x88 sq)
 *   bits 14..17: captured piece (0 or 1..14)
 *   bits 18..20: promotion piece type (0 or 2=N, 3=B, 4=R, 5=Q)
 *   bit  21:     en passant flag
 *   bit  22:     castling flag
 *   bit  23:     pawn double-push flag
 */

export const EMPTY = 0
export const PAWN = 1
export const KNIGHT = 2
export const BISHOP = 3
export const ROOK = 4
export const QUEEN = 5
export const KING = 6

export const WHITE = 0
export const BLACK = 8

export const FLAG_EP = 1 << 21
export const FLAG_CASTLE = 1 << 22
export const FLAG_DOUBLE = 1 << 23

export function encodeMove(
  from: number,
  to: number,
  captured = 0,
  promo = 0,
  flags = 0,
): number {
  return (
    from |
    (to << 7) |
    (captured << 14) |
    (promo << 18) |
    flags
  )
}

export function moveFrom(m: number): number {
  return m & 0x7f
}
export function moveTo(m: number): number {
  return (m >> 7) & 0x7f
}
export function moveCaptured(m: number): number {
  return (m >> 14) & 0xf
}
export function movePromo(m: number): number {
  return (m >> 18) & 0x7
}

export function sq0x88ToAlgebraic(sq: number): string {
  const file = sq & 7
  const rank = sq >> 4
  return String.fromCharCode(97 + file) + String(8 - rank)
}

export function algebraicTo0x88(sq: string): number {
  const file = sq.charCodeAt(0) - 97
  const rank = 8 - (sq.charCodeAt(1) - 48)
  return (rank << 4) | file
}

// Deterministic PRNG for Zobrist hashing (mulberry32)
function makeRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}

const rng = makeRng(0x51a9c3e7)
// Zobrist tables: piece(16) x sq(64)
const Z_PIECE_HI = new Int32Array(16 * 64)
const Z_PIECE_LO = new Int32Array(16 * 64)
for (let i = 0; i < 16 * 64; i++) {
  Z_PIECE_HI[i] = rng() | 0
  Z_PIECE_LO[i] = rng() | 0
}
const Z_CASTLE_HI = new Int32Array(16)
const Z_CASTLE_LO = new Int32Array(16)
for (let i = 0; i < 16; i++) {
  Z_CASTLE_HI[i] = rng() | 0
  Z_CASTLE_LO[i] = rng() | 0
}
const Z_EP_HI = new Int32Array(9) // 0..7 file, 8 = none
const Z_EP_LO = new Int32Array(9)
for (let i = 0; i < 9; i++) {
  Z_EP_HI[i] = rng() | 0
  Z_EP_LO[i] = rng() | 0
}
const Z_SIDE_HI = rng() | 0
const Z_SIDE_LO = rng() | 0

function sqTo64(sq: number): number {
  return ((sq >> 4) << 3) | (sq & 7)
}

const KNIGHT_DIRS = [-33, -31, -18, -14, 14, 18, 31, 33]
const BISHOP_DIRS = [-17, -15, 15, 17]
const ROOK_DIRS = [-16, -1, 1, 16]
const KING_DIRS = [-17, -16, -15, -1, 1, 15, 16, 17]

const CHAR_TO_PIECE: Record<string, number> = {
  P: WHITE | PAWN,
  N: WHITE | KNIGHT,
  B: WHITE | BISHOP,
  R: WHITE | ROOK,
  Q: WHITE | QUEEN,
  K: WHITE | KING,
  p: BLACK | PAWN,
  n: BLACK | KNIGHT,
  b: BLACK | BISHOP,
  r: BLACK | ROOK,
  q: BLACK | QUEEN,
  k: BLACK | KING,
}

const MAX_UNDO = 128

export class FastBoard {
  readonly board = new Int8Array(128)
  side = WHITE // 0 or 8
  castling = 0 // 1=WK, 2=WQ, 4=BK, 8=BQ
  epSq = -1 // 0x88 square or -1
  halfMove = 0
  wKingSq = 0x74
  bKingSq = 0x04
  hashHi = 0
  hashLo = 0

  // Undo stacks (zero allocation during search)
  private sp = 0
  private readonly uMove = new Int32Array(MAX_UNDO)
  private readonly uCastle = new Int32Array(MAX_UNDO)
  private readonly uEp = new Int32Array(MAX_UNDO)
  private readonly uHalf = new Int32Array(MAX_UNDO)
  private readonly uHashHi = new Int32Array(MAX_UNDO)
  private readonly uHashLo = new Int32Array(MAX_UNDO)
  private readonly uWKing = new Int32Array(MAX_UNDO)
  private readonly uBKing = new Int32Array(MAX_UNDO)

  // Repetition history stack (stores hashHi/hashLo pairs of recent positions)
  readonly repHi = new Int32Array(512)
  readonly repLo = new Int32Array(512)
  repLen = 0

  loadFen(fen: string): void {
    this.board.fill(EMPTY)
    this.sp = 0
    this.repLen = 0
    const parts = fen.split(' ')
    const rows = parts[0].split('/')

    for (let r = 0; r < 8; r++) {
      let c = 0
      const line = rows[r]
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        const code = ch.charCodeAt(0)
        if (code >= 49 && code <= 56) {
          c += code - 48
        } else {
          const piece = CHAR_TO_PIECE[ch]
          const sq = (r << 4) | c
          this.board[sq] = piece
          if (piece === (WHITE | KING)) this.wKingSq = sq
          else if (piece === (BLACK | KING)) this.bKingSq = sq
          c += 1
        }
      }
    }

    this.side = parts[1] === 'b' ? BLACK : WHITE
    this.castling = 0
    const cStr = parts[2] ?? '-'
    if (cStr.includes('K')) this.castling |= 1
    if (cStr.includes('Q')) this.castling |= 2
    if (cStr.includes('k')) this.castling |= 4
    if (cStr.includes('q')) this.castling |= 8

    const epStr = parts[3] ?? '-'
    this.epSq = epStr !== '-' ? algebraicTo0x88(epStr) : -1
    this.halfMove = Number(parts[4]) || 0

    this.recomputeHash()
    this.repHi[this.repLen] = this.hashHi
    this.repLo[this.repLen] = this.hashLo
    this.repLen += 1
  }

  recomputeHash(): void {
    let hi = 0
    let lo = 0
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = (r << 4) | c
        const p = this.board[sq]
        if (p !== EMPTY) {
          const idx = p * 64 + (r * 8 + c)
          hi ^= Z_PIECE_HI[idx]
          lo ^= Z_PIECE_LO[idx]
        }
      }
    }
    hi ^= Z_CASTLE_HI[this.castling]
    lo ^= Z_CASTLE_LO[this.castling]
    const epIdx = this.epSq >= 0 ? this.epSq & 7 : 8
    hi ^= Z_EP_HI[epIdx]
    lo ^= Z_EP_LO[epIdx]
    if (this.side === BLACK) {
      hi ^= Z_SIDE_HI
      lo ^= Z_SIDE_LO
    }
    this.hashHi = hi | 0
    this.hashLo = lo | 0
  }

  seedHistoryFens(fens: string[]): void {
    this.repLen = 0
    const scratch = new FastBoard()
    for (const f of fens) {
      if (this.repLen >= 500) break
      scratch.loadFen(f)
      this.repHi[this.repLen] = scratch.hashHi
      this.repLo[this.repLen] = scratch.hashLo
      this.repLen += 1
    }
    // Always ensure current position is top of stack
    if (
      this.repLen === 0 ||
      this.repHi[this.repLen - 1] !== this.hashHi ||
      this.repLo[this.repLen - 1] !== this.hashLo
    ) {
      this.repHi[this.repLen] = this.hashHi
      this.repLo[this.repLen] = this.hashLo
      this.repLen += 1
    }
  }

  isRepetition(): boolean {
    const curHi = this.hashHi
    const curLo = this.hashLo
    const limit = Math.max(0, this.repLen - 1 - this.halfMove)
    // Only compare same-side positions (step -2)
    for (let i = this.repLen - 3; i >= limit; i -= 2) {
      if (this.repHi[i] === curHi && this.repLo[i] === curLo) {
        return true
      }
    }
    return false
  }

  isInsufficientMaterial(): boolean {
    let minorCount = 0
    let wBishopColor = -1
    let bBishopColor = -1
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[(r << 4) | c]
        if (p === EMPTY) continue
        const t = p & 7
        if (t === PAWN || t === ROOK || t === QUEEN) return false
        if (t === KNIGHT) {
          minorCount += 1
          if (minorCount > 1) return false
        } else if (t === BISHOP) {
          minorCount += 1
          const sqColor = (r + c) & 1
          if ((p & 8) === WHITE) {
            if (wBishopColor !== -1 && wBishopColor !== sqColor) return false
            wBishopColor = sqColor
          } else {
            if (bBishopColor !== -1 && bBishopColor !== sqColor) return false
            bBishopColor = sqColor
          }
        }
      }
    }
    if (minorCount <= 1) return true
    // Same-color bishops only
    return wBishopColor !== -1 && bBishopColor !== -1 && wBishopColor === bBishopColor && minorCount === 2
  }

  hasNonPawnPiece(color: number): boolean {
    for (let r = 0; r < 8; r++) {
      const base = r << 4
      for (let c = 0; c < 8; c++) {
        const p = this.board[base | c]
        if (p !== EMPTY && (p & 8) === color) {
          const t = p & 7
          if (t !== PAWN && t !== KING) return true
        }
      }
    }
    return false
  }

  isSquareAttacked(sq: number, byColor: number): boolean {
    const b = this.board

    // Pawns
    if (byColor === WHITE) {
      const s1 = sq + 15
      if (!(s1 & 0x88) && b[s1] === (WHITE | PAWN)) return true
      const s2 = sq + 17
      if (!(s2 & 0x88) && b[s2] === (WHITE | PAWN)) return true
    } else {
      const s1 = sq - 15
      if (!(s1 & 0x88) && b[s1] === (BLACK | PAWN)) return true
      const s2 = sq - 17
      if (!(s2 & 0x88) && b[s2] === (BLACK | PAWN)) return true
    }

    // Knights
    const atkKnight = byColor | KNIGHT
    for (let i = 0; i < 8; i++) {
      const s = sq + KNIGHT_DIRS[i]
      if (!(s & 0x88) && b[s] === atkKnight) return true
    }

    // King
    const atkKing = byColor | KING
    for (let i = 0; i < 8; i++) {
      const s = sq + KING_DIRS[i]
      if (!(s & 0x88) && b[s] === atkKing) return true
    }

    // Bishops / Queens
    const atkBishop = byColor | BISHOP
    const atkQueen = byColor | QUEEN
    for (let i = 0; i < 4; i++) {
      const dir = BISHOP_DIRS[i]
      let s = sq + dir
      while (!(s & 0x88)) {
        const p = b[s]
        if (p !== EMPTY) {
          if (p === atkBishop || p === atkQueen) return true
          break
        }
        s += dir
      }
    }

    // Rooks / Queens
    const atkRook = byColor | ROOK
    for (let i = 0; i < 4; i++) {
      const dir = ROOK_DIRS[i]
      let s = sq + dir
      while (!(s & 0x88)) {
        const p = b[s]
        if (p !== EMPTY) {
          if (p === atkRook || p === atkQueen) return true
          break
        }
        s += dir
      }
    }

    return false
  }

  inCheck(color = this.side): boolean {
    const kSq = color === WHITE ? this.wKingSq : this.bKingSq
    return this.isSquareAttacked(kSq, color ^ 8)
  }

  /**
   * Generate pseudo-legal moves into the provided Int32Array buffer.
   * Returns count of generated moves.
   */
  generatePseudoLegal(out: Int32Array, capturesOnly = false): number {
    let count = 0
    const b = this.board
    const us = this.side
    const them = us ^ 8

    for (let r = 0; r < 8; r++) {
      const base = r << 4
      for (let c = 0; c < 8; c++) {
        const from = base | c
        const piece = b[from]
        if (piece === EMPTY || (piece & 8) !== us) continue
        const type = piece & 7

        if (type === PAWN) {
          const dir = us === WHITE ? -16 : 16
          const startRank = us === WHITE ? 6 : 1
          const promoRank = us === WHITE ? 0 : 7
          const oneStep = from + dir

          // Captures
          for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
            const capSq = oneStep + (sideIdx === 0 ? -1 : 1)
            if (capSq & 0x88) continue
            const target = b[capSq]
            if (target !== EMPTY && (target & 8) === them) {
              if ((capSq >> 4) === promoRank) {
                out[count++] = encodeMove(from, capSq, target, QUEEN)
                if (!capturesOnly) {
                  out[count++] = encodeMove(from, capSq, target, ROOK)
                  out[count++] = encodeMove(from, capSq, target, BISHOP)
                  out[count++] = encodeMove(from, capSq, target, KNIGHT)
                }
              } else {
                out[count++] = encodeMove(from, capSq, target)
              }
            } else if (capSq === this.epSq) {
              const victim = us === WHITE ? BLACK | PAWN : WHITE | PAWN
              out[count++] = encodeMove(from, capSq, victim, 0, FLAG_EP)
            }
          }

          // Pushes
          if (!(oneStep & 0x88) && b[oneStep] === EMPTY) {
            if ((oneStep >> 4) === promoRank) {
              out[count++] = encodeMove(from, oneStep, 0, QUEEN)
              if (!capturesOnly) {
                out[count++] = encodeMove(from, oneStep, 0, ROOK)
                out[count++] = encodeMove(from, oneStep, 0, BISHOP)
                out[count++] = encodeMove(from, oneStep, 0, KNIGHT)
              }
            } else if (!capturesOnly) {
              out[count++] = encodeMove(from, oneStep)
              if (r === startRank) {
                const twoStep = oneStep + dir
                if (b[twoStep] === EMPTY) {
                  out[count++] = encodeMove(from, twoStep, 0, 0, FLAG_DOUBLE)
                }
              }
            }
          }
          continue
        }

        if (type === KNIGHT) {
          for (let i = 0; i < 8; i++) {
            const to = from + KNIGHT_DIRS[i]
            if (to & 0x88) continue
            const target = b[to]
            if (target === EMPTY) {
              if (!capturesOnly) out[count++] = encodeMove(from, to)
            } else if ((target & 8) === them) {
              out[count++] = encodeMove(from, to, target)
            }
          }
          continue
        }

        if (type === BISHOP || type === ROOK || type === QUEEN) {
          const dirs =
            type === BISHOP
              ? BISHOP_DIRS
              : type === ROOK
                ? ROOK_DIRS
                : KING_DIRS
          for (let i = 0; i < dirs.length; i++) {
            const dir = dirs[i]
            let to = from + dir
            while (!(to & 0x88)) {
              const target = b[to]
              if (target === EMPTY) {
                if (!capturesOnly) out[count++] = encodeMove(from, to)
              } else {
                if ((target & 8) === them) {
                  out[count++] = encodeMove(from, to, target)
                }
                break
              }
              to += dir
            }
          }
          continue
        }

        // King
        for (let i = 0; i < 8; i++) {
          const to = from + KING_DIRS[i]
          if (to & 0x88) continue
          const target = b[to]
          if (target === EMPTY) {
            if (!capturesOnly) out[count++] = encodeMove(from, to)
          } else if ((target & 8) === them) {
            out[count++] = encodeMove(from, to, target)
          }
        }

        // Castling
        if (!capturesOnly) {
          if (us === WHITE && from === 0x74) {
            if (
              (this.castling & 1) &&
              b[0x75] === EMPTY &&
              b[0x76] === EMPTY &&
              b[0x77] === (WHITE | ROOK) &&
              !this.isSquareAttacked(0x74, BLACK) &&
              !this.isSquareAttacked(0x75, BLACK) &&
              !this.isSquareAttacked(0x76, BLACK)
            ) {
              out[count++] = encodeMove(0x74, 0x76, 0, 0, FLAG_CASTLE)
            }
            if (
              (this.castling & 2) &&
              b[0x73] === EMPTY &&
              b[0x72] === EMPTY &&
              b[0x71] === EMPTY &&
              b[0x70] === (WHITE | ROOK) &&
              !this.isSquareAttacked(0x74, BLACK) &&
              !this.isSquareAttacked(0x73, BLACK) &&
              !this.isSquareAttacked(0x72, BLACK)
            ) {
              out[count++] = encodeMove(0x74, 0x72, 0, 0, FLAG_CASTLE)
            }
          } else if (us === BLACK && from === 0x04) {
            if (
              (this.castling & 4) &&
              b[0x05] === EMPTY &&
              b[0x06] === EMPTY &&
              b[0x07] === (BLACK | ROOK) &&
              !this.isSquareAttacked(0x04, WHITE) &&
              !this.isSquareAttacked(0x05, WHITE) &&
              !this.isSquareAttacked(0x06, WHITE)
            ) {
              out[count++] = encodeMove(0x04, 0x06, 0, 0, FLAG_CASTLE)
            }
            if (
              (this.castling & 8) &&
              b[0x03] === EMPTY &&
              b[0x02] === EMPTY &&
              b[0x01] === EMPTY &&
              b[0x00] === (BLACK | ROOK) &&
              !this.isSquareAttacked(0x04, WHITE) &&
              !this.isSquareAttacked(0x03, WHITE) &&
              !this.isSquareAttacked(0x02, WHITE)
            ) {
              out[count++] = encodeMove(0x04, 0x02, 0, 0, FLAG_CASTLE)
            }
          }
        }
      }
    }
    return count
  }

  makeMove(move: number): boolean {
    const b = this.board
    const from = move & 0x7f
    const to = (move >> 7) & 0x7f
    const captured = (move >> 14) & 0xf
    const promo = (move >> 18) & 0x7
    const us = this.side
    const piece = b[from]

    // Save undo state
    const sp = this.sp++
    this.uMove[sp] = move
    this.uCastle[sp] = this.castling
    this.uEp[sp] = this.epSq
    this.uHalf[sp] = this.halfMove
    this.uHashHi[sp] = this.hashHi
    this.uHashLo[sp] = this.hashLo
    this.uWKing[sp] = this.wKingSq
    this.uBKing[sp] = this.bKingSq

    let hi = this.hashHi
    let lo = this.hashLo

    // Clear old ep hash
    const oldEpIdx = this.epSq >= 0 ? this.epSq & 7 : 8
    hi ^= Z_EP_HI[oldEpIdx]
    lo ^= Z_EP_LO[oldEpIdx]

    // Clear old castling hash
    hi ^= Z_CASTLE_HI[this.castling]
    lo ^= Z_CASTLE_LO[this.castling]

    // Remove moving piece from `from`
    const fIdx = piece * 64 + sqTo64(from)
    hi ^= Z_PIECE_HI[fIdx]
    lo ^= Z_PIECE_LO[fIdx]
    b[from] = EMPTY

    // Handle capture
    if (move & FLAG_EP) {
      const capSq = us === WHITE ? to + 16 : to - 16
      const capPiece = b[capSq]
      const cIdx = capPiece * 64 + sqTo64(capSq)
      hi ^= Z_PIECE_HI[cIdx]
      lo ^= Z_PIECE_LO[cIdx]
      b[capSq] = EMPTY
    } else if (captured !== EMPTY) {
      const cIdx = captured * 64 + sqTo64(to)
      hi ^= Z_PIECE_HI[cIdx]
      lo ^= Z_PIECE_LO[cIdx]
    }

    // Place moved or promoted piece on `to`
    const placed = promo ? us | promo : piece
    b[to] = placed
    const tIdx = placed * 64 + sqTo64(to)
    hi ^= Z_PIECE_HI[tIdx]
    lo ^= Z_PIECE_LO[tIdx]

    // Castling rook shift
    if (move & FLAG_CASTLE) {
      if (to === 0x76) {
        const r = b[0x77]
        b[0x77] = EMPTY
        b[0x75] = r
        hi ^= Z_PIECE_HI[r * 64 + sqTo64(0x77)] ^ Z_PIECE_HI[r * 64 + sqTo64(0x75)]
        lo ^= Z_PIECE_LO[r * 64 + sqTo64(0x77)] ^ Z_PIECE_LO[r * 64 + sqTo64(0x75)]
      } else if (to === 0x72) {
        const r = b[0x70]
        b[0x70] = EMPTY
        b[0x73] = r
        hi ^= Z_PIECE_HI[r * 64 + sqTo64(0x70)] ^ Z_PIECE_HI[r * 64 + sqTo64(0x73)]
        lo ^= Z_PIECE_LO[r * 64 + sqTo64(0x70)] ^ Z_PIECE_LO[r * 64 + sqTo64(0x73)]
      } else if (to === 0x06) {
        const r = b[0x07]
        b[0x07] = EMPTY
        b[0x05] = r
        hi ^= Z_PIECE_HI[r * 64 + sqTo64(0x07)] ^ Z_PIECE_HI[r * 64 + sqTo64(0x05)]
        lo ^= Z_PIECE_LO[r * 64 + sqTo64(0x07)] ^ Z_PIECE_LO[r * 64 + sqTo64(0x05)]
      } else if (to === 0x02) {
        const r = b[0x00]
        b[0x00] = EMPTY
        b[0x03] = r
        hi ^= Z_PIECE_HI[r * 64 + sqTo64(0x00)] ^ Z_PIECE_HI[r * 64 + sqTo64(0x03)]
        lo ^= Z_PIECE_LO[r * 64 + sqTo64(0x00)] ^ Z_PIECE_LO[r * 64 + sqTo64(0x03)]
      }
    }

    // Update king squares
    if (piece === (WHITE | KING)) this.wKingSq = to
    else if (piece === (BLACK | KING)) this.bKingSq = to

    // Update castling rights
    if (this.castling) {
      if (from === 0x74 || to === 0x74) this.castling &= ~3
      if (from === 0x77 || to === 0x77) this.castling &= ~1
      if (from === 0x70 || to === 0x70) this.castling &= ~2
      if (from === 0x04 || to === 0x04) this.castling &= ~12
      if (from === 0x07 || to === 0x07) this.castling &= ~4
      if (from === 0x00 || to === 0x00) this.castling &= ~8
    }

    // Update ep square
    this.epSq = move & FLAG_DOUBLE ? (us === WHITE ? from - 16 : from + 16) : -1
    const newEpIdx = this.epSq >= 0 ? this.epSq & 7 : 8
    hi ^= Z_EP_HI[newEpIdx]
    lo ^= Z_EP_LO[newEpIdx]

    hi ^= Z_CASTLE_HI[this.castling]
    lo ^= Z_CASTLE_LO[this.castling]

    // Toggle side
    hi ^= Z_SIDE_HI
    lo ^= Z_SIDE_LO
    this.side = us ^ 8

    this.halfMove = (piece & 7) === PAWN || captured !== EMPTY ? 0 : this.halfMove + 1
    this.hashHi = hi | 0
    this.hashLo = lo | 0

    // Legality check: did mover leave own king attacked?
    const kSq = us === WHITE ? this.wKingSq : this.bKingSq
    if (this.isSquareAttacked(kSq, us ^ 8)) {
      this.unmakeMoveNoRep()
      return false
    }

    if (this.repLen < 512) {
      this.repHi[this.repLen] = this.hashHi
      this.repLo[this.repLen] = this.hashLo
      this.repLen += 1
    }
    return true
  }

  private unmakeMoveNoRep(): void {
    const sp = --this.sp
    const move = this.uMove[sp]
    const b = this.board
    const from = move & 0x7f
    const to = (move >> 7) & 0x7f
    const captured = (move >> 14) & 0xf
    const promo = (move >> 18) & 0x7
    const us = this.side ^ 8
    this.side = us

    const placed = b[to]
    const orig = promo ? us | PAWN : placed
    b[from] = orig

    if (move & FLAG_EP) {
      b[to] = EMPTY
      const capSq = us === WHITE ? to + 16 : to - 16
      b[capSq] = captured
    } else {
      b[to] = captured
    }

    if (move & FLAG_CASTLE) {
      if (to === 0x76) {
        b[0x77] = b[0x75]
        b[0x75] = EMPTY
      } else if (to === 0x72) {
        b[0x70] = b[0x73]
        b[0x73] = EMPTY
      } else if (to === 0x06) {
        b[0x07] = b[0x05]
        b[0x05] = EMPTY
      } else if (to === 0x02) {
        b[0x00] = b[0x03]
        b[0x03] = EMPTY
      }
    }

    this.castling = this.uCastle[sp]
    this.epSq = this.uEp[sp]
    this.halfMove = this.uHalf[sp]
    this.hashHi = this.uHashHi[sp]
    this.hashLo = this.uHashLo[sp]
    this.wKingSq = this.uWKing[sp]
    this.bKingSq = this.uBKing[sp]
  }

  unmakeMove(): void {
    this.repLen -= 1
    this.unmakeMoveNoRep()
  }

  makeNullMove(): void {
    const sp = this.sp++
    this.uMove[sp] = 0
    this.uCastle[sp] = this.castling
    this.uEp[sp] = this.epSq
    this.uHalf[sp] = this.halfMove
    this.uHashHi[sp] = this.hashHi
    this.uHashLo[sp] = this.hashLo
    this.uWKing[sp] = this.wKingSq
    this.uBKing[sp] = this.bKingSq

    let hi = this.hashHi
    let lo = this.hashLo
    const oldEpIdx = this.epSq >= 0 ? this.epSq & 7 : 8
    hi ^= Z_EP_HI[oldEpIdx] ^ Z_EP_HI[8] ^ Z_SIDE_HI
    lo ^= Z_EP_LO[oldEpIdx] ^ Z_EP_LO[8] ^ Z_SIDE_LO
    this.epSq = -1
    this.side ^= 8
    this.hashHi = hi | 0
    this.hashLo = lo | 0
  }

  unmakeNullMove(): void {
    const sp = --this.sp
    this.castling = this.uCastle[sp]
    this.epSq = this.uEp[sp]
    this.halfMove = this.uHalf[sp]
    this.hashHi = this.uHashHi[sp]
    this.hashLo = this.uHashLo[sp]
    this.wKingSq = this.uWKing[sp]
    this.bKingSq = this.uBKing[sp]
    this.side ^= 8
  }
}
