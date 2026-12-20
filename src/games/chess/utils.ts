import type { Chess, Color, PieceSymbol, Square } from 'chess.js'
import {
  CONFIG_STORAGE_KEY,
  DEFAULT_CHESS_CONFIG,
  DEFAULT_NICKNAME,
  FILES,
  NICKNAME_STORAGE_KEY,
  PIECE_SORT_ORDER,
  PIECE_VALUES,
  RANKS,
  VIEW_MODE_STORAGE_KEY,
  type BoardViewMode,
  type CapturedSummary,
  type ChessConfig,
} from './types'

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])
}

export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms)
  const totalSeconds = Math.ceil(clamped / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (clamped > 0 && clamped < 10_000) {
    const secs = Math.floor(clamped / 1000)
    const tenths = Math.floor((clamped % 1000) / 100)
    return `${toPersianDigits(String(secs).padStart(2, '0'))}.${toPersianDigits(tenths)}`
  }

  return `${toPersianDigits(String(minutes).padStart(2, '0'))}:${toPersianDigits(
    String(seconds).padStart(2, '0'),
  )}`
}

export function squareToCoords(square: Square): { file: number; rank: number } {
  return {
    file: square.charCodeAt(0) - 97, // a=0 .. h=7
    rank: Number(square[1]) - 1, // 1=0 .. 8=7
  }
}

export function coordsToSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null
  return `${FILES[file]}${rank + 1}` as Square
}

export function isLightSquare(square: Square): boolean {
  const { file, rank } = squareToCoords(square)
  return (file + rank) % 2 === 1
}

export function getDisplaySquares(orientation: Color): Square[] {
  const ranks = orientation === 'w' ? RANKS : [...RANKS].reverse()
  const files = orientation === 'w' ? FILES : [...FILES].reverse()
  const list: Square[] = []
  for (const r of ranks) {
    for (const f of files) {
      list.push(`${f}${r}` as Square)
    }
  }
  return list
}

export function findKingSquare(chess: Chess, color: Color): Square | null {
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f]
      if (piece && piece.type === 'k' && piece.color === color) {
        return piece.square
      }
    }
  }
  return null
}

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
}

export function computeCapturedSummary(chess: Chess): CapturedSummary {
  const present: Record<Color, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  }

  let whiteMaterial = 0
  let blackMaterial = 0

  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece) continue
      present[piece.color][piece.type] += 1
      if (piece.color === 'w') {
        whiteMaterial += PIECE_VALUES[piece.type]
      } else {
        blackMaterial += PIECE_VALUES[piece.type]
      }
    }
  }

  const capturedByWhite: PieceSymbol[] = []
  const capturedByBlack: PieceSymbol[] = []

  const types: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p']
  for (const t of types) {
    const missingBlack = Math.max(0, STARTING_COUNTS[t] - present.b[t])
    const missingWhite = Math.max(0, STARTING_COUNTS[t] - present.w[t])
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(t)
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(t)
  }

  // Handle promoted pieces cleanly if extra pieces exist
  capturedByWhite.sort((a, b) => PIECE_SORT_ORDER[b] - PIECE_SORT_ORDER[a])
  capturedByBlack.sort((a, b) => PIECE_SORT_ORDER[b] - PIECE_SORT_ORDER[a])

  const diff = whiteMaterial - blackMaterial
  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? Math.abs(diff) : 0,
  }
}

export function loadChessConfig(): ChessConfig {
  if (typeof window === 'undefined') return DEFAULT_CHESS_CONFIG
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_CHESS_CONFIG
    const parsed = JSON.parse(raw) as Partial<ChessConfig>
    return {
      opponent:
        parsed.opponent === 'bot' ||
        parsed.opponent === 'local' ||
        parsed.opponent === 'online'
          ? parsed.opponent
          : DEFAULT_CHESS_CONFIG.opponent,
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'medium' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : DEFAULT_CHESS_CONFIG.difficulty,
      autoFlip: parsed.tabletopMode ? false : parsed.autoFlip === true,
      tabletopMode: parsed.tabletopMode === true,
      mode:
        parsed.mode === 'classic' ||
        parsed.mode === 'fog' ||
        parsed.mode === 'cards'
          ? parsed.mode
          : DEFAULT_CHESS_CONFIG.mode,
      timeControl:
        parsed.timeControl === 0 ||
        parsed.timeControl === 180 ||
        parsed.timeControl === 300 ||
        parsed.timeControl === 600
          ? parsed.timeControl
          : DEFAULT_CHESS_CONFIG.timeControl,
      playerColor:
        parsed.playerColor === 'w' ||
        parsed.playerColor === 'b' ||
        parsed.playerColor === 'random'
          ? parsed.playerColor
          : DEFAULT_CHESS_CONFIG.playerColor,
      theme:
        parsed.theme === 'obsidian' ||
        parsed.theme === 'emerald' ||
        parsed.theme === 'walnut' ||
        parsed.theme === 'shadow'
          ? parsed.theme
          : DEFAULT_CHESS_CONFIG.theme,
    }
  } catch {
    return DEFAULT_CHESS_CONFIG
  }
}

export function saveChessConfig(config: ChessConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function loadBoardViewMode(): BoardViewMode {
  if (typeof window === 'undefined') return '2d'
  try {
    return window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === '2.5d'
      ? '2.5d'
      : '2d'
  } catch {
    return '2d'
  }
}

export function saveBoardViewMode(mode: BoardViewMode): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
  } catch {
    // Ignore storage errors
  }
}

export function loadNickname(): string {
  if (typeof window === 'undefined') return DEFAULT_NICKNAME
  try {
    const val = window.localStorage.getItem(NICKNAME_STORAGE_KEY)?.trim()
    return val ? val.slice(0, 20) : DEFAULT_NICKNAME
  } catch {
    return DEFAULT_NICKNAME
  }
}

export function saveNickname(name: string): void {
  if (typeof window === 'undefined') return
  try {
    const trimmed = name.trim().slice(0, 20)
    window.localStorage.setItem(
      NICKNAME_STORAGE_KEY,
      trimmed || DEFAULT_NICKNAME,
    )
  } catch {
    // Ignore storage errors
  }
}

export function otherColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

export function colorLabelFa(color: Color): string {
  return color === 'w' ? 'سفید' : 'سیاه'
}
