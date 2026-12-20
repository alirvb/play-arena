export type SnakesOpponentType = 'bot' | 'local' | 'online'
export type SnakesBotDifficulty = 'normal' | 'smart'
export type SnakesMode = 'classic' | 'tactical'
export type SnakesPowerType = 'doubleDice' | 'snakeShield' | 'ambushTrap'
export type SnakesTokenColorId = 'emerald' | 'crimson' | 'amber' | 'violet'

export interface SnakesTokenPalette {
  id: SnakesTokenColorId
  label: string
  fill: string
  rim: string
  ringClass: string
  badgeBg: string
  textClass: string
}

export const SNAKES_TOKEN_PALETTES: Record<
  SnakesTokenColorId,
  SnakesTokenPalette
> = {
  emerald: {
    id: 'emerald',
    label: 'زمردی',
    fill: '#10B981',
    rim: '#D1FAE5',
    ringClass: 'border-emerald-400',
    badgeBg: 'bg-emerald-500/15',
    textClass: 'text-emerald-300',
  },
  crimson: {
    id: 'crimson',
    label: 'زرشکی',
    fill: '#F43F5E',
    rim: '#FFE4E6',
    ringClass: 'border-rose-400',
    badgeBg: 'bg-rose-500/15',
    textClass: 'text-rose-300',
  },
  amber: {
    id: 'amber',
    label: 'کهربایی',
    fill: '#F59E0B',
    rim: '#FEF3C7',
    ringClass: 'border-amber-400',
    badgeBg: 'bg-amber-500/15',
    textClass: 'text-amber-300',
  },
  violet: {
    id: 'violet',
    label: 'بنفش',
    fill: '#8B5CF6',
    rim: '#EDE9FE',
    ringClass: 'border-violet-400',
    badgeBg: 'bg-violet-500/15',
    textClass: 'text-violet-300',
  },
}

export const TOKEN_COLOR_ORDER: readonly SnakesTokenColorId[] = [
  'emerald',
  'crimson',
  'amber',
  'violet',
] as const

export const DEFAULT_LOCAL_NAMES = [
  'بازیکن ۱',
  'بازیکن ۲',
  'بازیکن ۳',
  'بازیکن ۴',
] as const

export const BOT_NAMES = ['ربات آلفا', 'ربات سایه', 'ربات نئون'] as const

export interface SnakesRuleOptions {
  extraTurnOnSix: boolean
  stompEnabled: boolean
  exactFinish: boolean
}

export interface SnakesConfig {
  opponent: SnakesOpponentType
  playerCount: 2 | 3 | 4
  difficulty: SnakesBotDifficulty
  mode: SnakesMode
  rules: SnakesRuleOptions
  localNames: [string, string, string, string]
}

export const DEFAULT_SNAKES_CONFIG: SnakesConfig = {
  opponent: 'bot',
  playerCount: 2,
  difficulty: 'smart',
  mode: 'tactical',
  rules: {
    extraTurnOnSix: true,
    stompEnabled: true,
    exactFinish: true,
  },
  localNames: [...DEFAULT_LOCAL_NAMES],
}

export const SNAKES_CONFIG_STORAGE_KEY = 'play.ali-rvb.cv:snakes-config'

export interface SnakesPowerInventory {
  doubleDice: boolean
  snakeShield: boolean
  ambushTrap: boolean
}

export interface SnakesPlayer {
  id: string
  name: string
  colorId: SnakesTokenColorId
  position: number // 1..100
  isBot: boolean
  onlineClientId?: string
  isOnline: boolean
  hasShield: boolean
  inventory: SnakesPowerInventory
  consecutiveSixes: number
  skipNextTurn?: boolean
}

export interface ActiveTrap {
  id: string
  tile: number
  ownerId: string
  ownerColorId: SnakesTokenColorId
  remainingTurns: number // Counts down in player turns (2 full rounds = 2 * playerCount)
}

export interface SnakesQuickEmote {
  id: string
  text: string
}

export const SNAKES_QUICK_EMOTES: readonly SnakesQuickEmote[] = [
  { id: 'lucky', text: 'شانس آوردی! 🎲' },
  { id: 'bite', text: 'نیش خوردی! 🐍' },
  { id: 'boost', text: 'بپر بالا! 🚀' },
  { id: 'coming', text: 'الان می‌رسم! 🔥' },
  { id: 'oops', text: 'ای وای! 😅' },
] as const

export interface SnakesPowerDef {
  id: SnakesPowerType
  label: string
  shortLabel: string
  hint: string
  accent: 'violet' | 'cyan' | 'amber'
}

export const SNAKES_POWERS: readonly SnakesPowerDef[] = [
  {
    id: 'doubleDice',
    label: 'تاس دوگانه',
    shortLabel: '۲ تاس',
    hint: 'دو تاس می‌اندازید و عدد دلخواه را انتخاب می‌کنید',
    accent: 'violet',
  },
  {
    id: 'snakeShield',
    label: 'سپر مارکش',
    shortLabel: 'سپر',
    hint: 'اولین نیش مار را خنثی و مار را قطع می‌کند',
    accent: 'cyan',
  },
  {
    id: 'ambushTrap',
    label: 'کمین مار',
    shortLabel: 'کمین',
    hint: 'یک خانه خالی (۲ تا ۹۹) برای تله ۷ خانه‌ای انتخاب کنید',
    accent: 'amber',
  },
] as const

export interface SnakesToast {
  id: number
  text: string
  tone: 'emerald' | 'amber' | 'cyan' | 'crimson' | 'violet'
}

export interface SnakesMoveResolution {
  playerId: string
  diceValue: number
  startPos: number
  hopPath: number[] // tile-by-tile hops before ladder/snake/trap
  landedPos: number // tile after bounce/exact check
  finalPos: number
  bonusTurn: boolean
  forfeitedTripleSix: boolean
  usedLadder?: { from: number; to: number; isMega: boolean }
  hitSnake?: { from: number; to: number; isBoss: boolean }
  shieldBlockedSnake?: { from: number; to: number }
  triggeredTrap?: { tile: number; ownerId: string; knockedTo: number }
  stompedPlayers: { playerId: string; from: number; to: number }[]
  won: boolean
  updatedShield: boolean
  updatedConsecutiveSixes: number
}

export interface SnakesGameOverInfo {
  winnerId: string
  winnerName: string
  winnerColorId: SnakesTokenColorId
  totalTurns: number
  reason?: 'reach-100' | 'last-standing'
}

export const SNAKES_MODE_LABELS: Record<SnakesMode, string> = {
  classic: 'کلاسیک',
  tactical: 'تاکتیکی',
}

export const SNAKES_DIFFICULTY_LABELS: Record<SnakesBotDifficulty, string> = {
  normal: 'عادی',
  smart: 'هوشمند',
}
