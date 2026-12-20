import { Chess, type Move } from 'chess.js'

/**
 * Compact curated opening book (~85 mainline positions).
 * Keyed by normalized position: "<board> <turn> <castling>".
 * Values are SAN move candidates ordered roughly strongest-first.
 */
const BOOK_LINES: readonly (readonly string[])[] = [
  // Italian Game (Mainline & Giuoco Piano / Two Knights)
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'O-O', 'd6', 'c3'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5', 'O-O', 'd6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'],

  // Ruy Lopez (Morphy Defense / Closed / Berlin)
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6'],

  // Sicilian Defense (Najdorf, Classical, Dragon, Closed)
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'],
  ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'],
  ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7'],
  ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6'],

  // French Defense (Classical, Winawer, Advance, Tarrasch)
  ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'],
  ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3'],
  ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
  ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5'],

  // Caro-Kann Defense
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Nf3', 'Ngf6'],
  ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'],

  // Scandinavian & Petroff
  ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bf5'],
  ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5'],

  // Queen's Gambit (Declined, Slav, Accepted)
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'],
  ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
  ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5'],

  // London System
  ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3', 'Bd6'],
  ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'Bg7', 'Nf3', 'O-O', 'Be2', 'd6'],
  ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4', 'e6', 'e3', 'Bd6', 'Bg3', 'O-O'],

  // King's Indian & Nimzo-Indian
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3', 'O-O', 'Be3'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6', 'b3', 'Bb4+'],

  // English Opening & Reti
  ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
  ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'Nf3', 'Nf6'],
  ['Nf3', 'd5', 'd4', 'Nf6', 'c4', 'e6', 'Nc3', 'Be7'],

  // Direct refutations to Scholar's Mate & early Queen sorties
  ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6', 'Ne2', 'Bg7'],
  ['e4', 'e5', 'Qh5', 'Nc6', 'Bb5', 'Nf6', 'Qe2', 'Nd4'],
  ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'g6', 'Qf3', 'Nf6', 'Qb3', 'Nd4'],
  ['e4', 'e5', 'Bc4', 'Bc5', 'Qh5', 'Qe7', 'Nf3', 'Nc6'],
  ['e4', 'e5', 'Bc4', 'Nf6', 'Qh5', 'Nxh5'],
  ['e4', 'e5', 'Bc4', 'Nc6', 'Qf3', 'Nf6', 'c3', 'Bc5'],
] as const

export function normalizeBookKey(fen: string): string {
  const parts = fen.split(' ')
  return `${parts[0]} ${parts[1]} ${parts[2]}`
}

let cachedBook: Map<string, string[]> | null = null

function buildBook(): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const line of BOOK_LINES) {
    const chess = new Chess()
    for (const san of line) {
      const key = normalizeBookKey(chess.fen())
      let list = map.get(key)
      if (!list) {
        list = []
        map.set(key, list)
      }
      if (!list.includes(san)) {
        list.push(san)
      }
      const moved = chess.move(san)
      if (!moved) break
    }
  }
  return map
}

export function getBookSize(): number {
  if (!cachedBook) cachedBook = buildBook()
  return cachedBook.size
}

/**
 * Look up a legal opening book move for the given FEN.
 * Picks with mild variety biased toward earlier mainline entries.
 */
export function pickBookMove(
  fen: string,
  legalMoves: Move[],
  preferBest = false,
): Move | null {
  if (!cachedBook) cachedBook = buildBook()
  const key = normalizeBookKey(fen)
  const candidates = cachedBook.get(key)
  if (!candidates || candidates.length === 0) return null

  const legalBySan = new Map<string, Move>()
  for (const m of legalMoves) {
    legalBySan.set(m.san, m)
  }

  const valid: Move[] = []
  for (const san of candidates) {
    const found = legalBySan.get(san)
    if (found) valid.push(found)
  }
  if (valid.length === 0) return null
  if (valid.length === 1 || preferBest) return valid[0]

  // Weighted pick favoring top 2 mainline options while keeping games fresh
  const r = Math.random()
  if (r < 0.55) return valid[0]
  if (r < 0.85) return valid[Math.min(1, valid.length - 1)]
  return valid[Math.floor(Math.random() * valid.length)]
}
