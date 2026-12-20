import type { Color, PieceSymbol, Square } from 'chess.js'

export type OpponentType = 'bot' | 'local' | 'online'
export type BotDifficulty = 'easy' | 'medium' | 'hard'
export type GameMode = 'classic' | 'fog' | 'cards'
export type TimeControl = 0 | 180 | 300 | 600
export type PlayerColorChoice = 'w' | 'b' | 'random'
export type BoardThemeId = 'obsidian' | 'emerald' | 'walnut' | 'shadow'
export type TacticalCardType = 'shield' | 'freeze' | 'blockade'
export type BoardViewMode = '2d' | '2.5d'

export interface ChessConfig {
  opponent: OpponentType
  difficulty: BotDifficulty
  autoFlip: boolean
  tabletopMode: boolean
  mode: GameMode
  timeControl: TimeControl
  playerColor: PlayerColorChoice
  theme: BoardThemeId
}

export interface BoardThemeDefinition {
  id: BoardThemeId
  label: string
  subtitle: string
  lightSquare: string
  darkSquare: string
  border: string
  coordOnLight: string
  coordOnDark: string
  lastMoveOverlay: string
  selectedOverlay: string
  accent: string
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeDefinition> = {
  obsidian: {
    id: 'obsidian',
    label: 'مرمر تاریک',
    subtitle: 'Obsidian Slate',
    lightSquare: '#475569',
    darkSquare: '#1E242D',
    border: '#334155',
    coordOnLight: '#E2E8F0',
    coordOnDark: '#94A3B8',
    lastMoveOverlay: 'rgba(16, 185, 129, 0.34)',
    selectedOverlay: 'rgba(245, 158, 11, 0.42)',
    accent: '#10B981',
  },
  emerald: {
    id: 'emerald',
    label: 'زمرد تاکتیکی',
    subtitle: 'Dark Forest',
    lightSquare: '#346353',
    darkSquare: '#152B24',
    border: '#254C3E',
    coordOnLight: '#D1FAE5',
    coordOnDark: '#6EE7B7',
    lastMoveOverlay: 'rgba(245, 158, 11, 0.36)',
    selectedOverlay: 'rgba(34, 211, 238, 0.38)',
    accent: '#10B981',
  },
  walnut: {
    id: 'walnut',
    label: 'چوب شب',
    subtitle: 'Dark Walnut',
    lightSquare: '#72533B',
    darkSquare: '#2F2017',
    border: '#503929',
    coordOnLight: '#FDE68A',
    coordOnDark: '#C4A484',
    lastMoveOverlay: 'rgba(245, 158, 11, 0.36)',
    selectedOverlay: 'rgba(16, 185, 129, 0.42)',
    accent: '#F59E0B',
  },
  shadow: {
    id: 'shadow',
    label: 'قلمرو سایه',
    subtitle: 'Shadow Domain',
    lightSquare: '#3B3159',
    darkSquare: '#141022',
    border: '#8B5CF6',
    coordOnLight: '#F5F3FF',
    coordOnDark: '#A78BFA',
    lastMoveOverlay: 'rgba(139, 92, 246, 0.38)',
    selectedOverlay: 'rgba(244, 63, 94, 0.44)',
    accent: '#8B5CF6',
  },
}

export interface TacticalCardDefinition {
  id: TacticalCardType
  label: string
  shortLabel: string
  hint: string
  accent: 'cyan' | 'red' | 'amber'
}

export const TACTICAL_CARDS: readonly TacticalCardDefinition[] = [
  {
    id: 'shield',
    label: 'سپر آهنین',
    shortLabel: 'سپر',
    hint: 'یک مهره خودی (به‌جز شاه) را برای نوبت حریف انتخاب کنید',
    accent: 'cyan',
  },
  {
    id: 'freeze',
    label: 'قفل تاکتیکی',
    shortLabel: 'قفل',
    hint: 'یک مهره حریف (به‌جز شاه) را برای نوبت بعدی قفل کنید',
    accent: 'red',
  },
  {
    id: 'blockade',
    label: 'بستن مسیر',
    shortLabel: 'مسدود',
    hint: 'یک خانه خالی را برای ۲ نیم‌نوبت مسدود کنید',
    accent: 'amber',
  },
] as const

export interface ActiveShieldEffect {
  square: Square
  owner: Color // The player whose piece is protected
  activeFor: Color // The opponent blocked from capturing it
}

export interface ActiveFreezeEffect {
  square: Square
  targetColor: Color // The player whose piece is frozen
  placedBy: Color
}

export interface ActiveBlockadeEffect {
  square: Square
  remainingHalfMoves: number
  placedBy: Color
}

export interface TacticalState {
  inventory: Record<Color, Record<TacticalCardType, boolean>>
  cardUsedThisTurn: boolean
  shields: ActiveShieldEffect[]
  freezes: ActiveFreezeEffect[]
  blockades: ActiveBlockadeEffect[]
}

export type GameEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'timeout'
  | 'resign'
  | 'draw'
  | 'repetition'
  | 'insufficient'
  | 'fifty-move'

export interface GameOverInfo {
  winner: Color | null
  reason: GameEndReason
  reasonLabel: string
  totalMoves: number
}

export interface LastMoveInfo {
  id: number
  from: Square
  to: Square
  color: Color
  captured?: PieceSymbol
  isCastle?: 'k' | 'q'
  isEnPassant?: boolean
}

export interface CapturedSummary {
  capturedByWhite: PieceSymbol[]
  capturedByBlack: PieceSymbol[]
  whiteAdvantage: number
  blackAdvantage: number
}

export interface PendingPromotion {
  from: Square
  to: Square
  color: Color
}

export interface ChessToast {
  id: number
  text: string
  tone: 'emerald' | 'amber' | 'cyan' | 'red'
}

export const DEFAULT_CHESS_CONFIG: ChessConfig = {
  opponent: 'bot',
  difficulty: 'medium',
  autoFlip: false,
  tabletopMode: false,
  mode: 'classic',
  timeControl: 300,
  playerColor: 'w',
  theme: 'obsidian',
}

export const CONFIG_STORAGE_KEY = 'play.ali-rvb.cv:chess-config'
export const VIEW_MODE_STORAGE_KEY = 'play.ali-rvb.cv:view-mode'
export const NICKNAME_STORAGE_KEY = 'play.ali-rvb.cv:nickname'
export const DEFAULT_NICKNAME = 'فرمانده'

export interface QuickEmote {
  id: string
  text: string
}

export const QUICK_EMOTES: readonly QuickEmote[] = [
  { id: 'gg', text: 'آفرین! 👏' },
  { id: 'watch', text: 'حواست باشه 👀' },
  { id: 'check', text: 'کیش! 🔥' },
  { id: 'mate', text: 'مات میشی 💀' },
  { id: 'oops', text: 'ای وای! 😅' },
] as const

export const PIECE_NAMES_FA: Record<PieceSymbol, string> = {
  p: 'سرباز',
  n: 'اسب',
  b: 'فیل',
  r: 'رخ',
  q: 'وزیر',
  k: 'شاه',
}

export const DIFFICULTY_LABELS_FA: Record<BotDifficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'سخت',
}

export const MODE_LABELS_FA: Record<GameMode, string> = {
  classic: 'کلاسیک',
  fog: 'مه جنگ',
  cards: 'کارتی',
}

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

export const PIECE_SORT_ORDER: Record<PieceSymbol, number> = {
  q: 5,
  r: 4,
  b: 3,
  n: 2,
  p: 1,
  k: 0,
}

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const
