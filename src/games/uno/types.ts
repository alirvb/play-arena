export type UnoColor = 'red' | 'blue' | 'green' | 'yellow'
export type UnoCardColor = UnoColor | 'wild'

export type UnoCardKind =
  | 'number'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'discard-all'
  | 'skip-all'
  | 'wild'
  | 'wild-draw4'
  | 'wild-reverse-draw4'
  | 'wild-draw6'
  | 'wild-draw10'
  | 'wild-roulette'

export interface UnoCard {
  id: string
  color: UnoCardColor
  kind: UnoCardKind
  value?: number // 0..9 for number cards
}

export type UnoOpponentType = 'bot' | 'local' | 'online'
export type UnoBotDifficulty = 'normal' | 'pro'
export type UnoMode = 'classic' | 'no-mercy' | 'jump-in'

export interface UnoRuleOptions {
  stacking: boolean
  sevenZero: boolean
  drawUntilPlayable: boolean
}

export interface UnoConfig {
  opponent: UnoOpponentType
  playerCount: 2 | 3 | 4 | 5 | 6
  difficulty: UnoBotDifficulty
  mode: UnoMode
  rules: UnoRuleOptions
  localNames: [string, string, string, string, string, string]
}

export const UNO_MODE_PRESETS: Record<UnoMode, UnoRuleOptions> = {
  classic: {
    stacking: false,
    sevenZero: false,
    drawUntilPlayable: false,
  },
  'no-mercy': {
    stacking: true,
    sevenZero: true,
    drawUntilPlayable: false,
  },
  'jump-in': {
    stacking: true,
    sevenZero: false,
    drawUntilPlayable: false,
  },
}

export const DEFAULT_LOCAL_UNO_NAMES: [
  string,
  string,
  string,
  string,
  string,
  string,
] = ['بازیکن ۱', 'بازیکن ۲', 'بازیکن ۳', 'بازیکن ۴', 'بازیکن ۵', 'بازیکن ۶']

export const UNO_BOT_NAMES = [
  'ربات آلفا',
  'ربات سایه',
  'ربات نئون',
  'ربات آذر',
  'ربات زرو',
] as const

export const DEFAULT_UNO_CONFIG: UnoConfig = {
  opponent: 'bot',
  playerCount: 4,
  difficulty: 'pro',
  mode: 'classic',
  rules: { ...UNO_MODE_PRESETS.classic },
  localNames: [...DEFAULT_LOCAL_UNO_NAMES] as [
    string,
    string,
    string,
    string,
    string,
    string,
  ],
}

export const UNO_CONFIG_STORAGE_KEY = 'play.ali-rvb.cv:uno-config'
export const MERCY_KO_LIMIT = 25

export const UNO_COLORS: readonly UnoColor[] = [
  'red',
  'blue',
  'green',
  'yellow',
] as const

export const UNO_COLOR_META: Record<
  UnoColor,
  { label: string; bg: string; hex: string; ring: string; text: string }
> = {
  red: {
    label: 'قرمز',
    bg: 'bg-[#E11D48]',
    hex: '#E11D48',
    ring: 'ring-rose-400',
    text: 'text-rose-300',
  },
  blue: {
    label: 'آبی',
    bg: 'bg-[#2563EB]',
    hex: '#2563EB',
    ring: 'ring-blue-400',
    text: 'text-blue-300',
  },
  green: {
    label: 'سبز',
    bg: 'bg-[#10B981]',
    hex: '#10B981',
    ring: 'ring-emerald-400',
    text: 'text-emerald-300',
  },
  yellow: {
    label: 'زرد',
    bg: 'bg-[#F59E0B]',
    hex: '#F59E0B',
    ring: 'ring-amber-300',
    text: 'text-amber-300',
  },
}

export const UNO_MODE_LABELS: Record<UnoMode, string> = {
  classic: 'کلاسیک',
  'no-mercy': 'بی‌رحم',
  'jump-in': 'پرش سرعتی',
}

export const UNO_DIFFICULTY_LABELS: Record<UnoBotDifficulty, string> = {
  normal: 'عادی',
  pro: 'حرفه‌ای',
}

export interface UnoQuickEmote {
  id: string
  text: string
}

export const UNO_QUICK_EMOTES: readonly UnoQuickEmote[] = [
  { id: 'mercy', text: 'بی‌رحمی! 💀' },
  { id: 'why', text: 'چرا من؟! 😭' },
  { id: 'plus4', text: 'بفرما +۴ 😈' },
  { id: 'uno', text: 'اونو! 🔥' },
  { id: 'caught', text: 'مچتو گرفتم! 👀' },
] as const

export interface UnoPlayer {
  id: string
  name: string
  isBot: boolean
  onlineClientId?: string
  isOnline: boolean
  hand: UnoCard[]
  eliminated: boolean
  saidUno: boolean
  unoVulnerable: boolean
  seatIndex: number
}

export interface UnoPublicPlayer {
  id: string
  name: string
  isBot: boolean
  onlineClientId?: string
  isOnline: boolean
  handCount: number
  eliminated: boolean
  saidUno: boolean
  unoVulnerable: boolean
  seatIndex: number
}

export type UnoPendingPhase =
  | 'playing'
  | 'choose-color'
  | 'choose-swap'
  | 'roulette'
  | 'game-over'

export type UnoCutInKind =
  | 'heavy-draw'
  | 'uno'
  | 'catch'
  | 'swap'
  | 'ko'
  | 'jump-in'
  | 'victory'

export interface UnoActionEvent {
  id: number
  text: string
  tone: 'emerald' | 'crimson' | 'violet' | 'cyan' | 'amber'
  cutIn?: {
    kind: UnoCutInKind
    title: string
    kanji: string
    tone: 'crimson' | 'violet' | 'cyan' | 'amber'
  }
  shake?: 'light' | 'heavy'
  sound?:
    | 'play'
    | 'draw'
    | 'stack'
    | 'reverse'
    | 'uno'
    | 'catch'
    | 'swap'
    | 'ko'
    | 'victory'
}

export interface UnoGameOverInfo {
  winnerId: string
  winnerName: string
  reason: 'empty-hand' | 'last-standing'
  totalPlays: number
  standings: {
    id: string
    name: string
    cardsLeft: number
    eliminated: boolean
    isWinner: boolean
  }[]
}

export interface UnoGameState {
  mode: UnoMode
  rules: UnoRuleOptions
  players: UnoPlayer[]
  drawPile: UnoCard[]
  discardPile: UnoCard[]
  activeColor: UnoColor
  direction: 1 | -1
  turnIndex: number
  pendingDraw: number
  pendingDrawValue: number
  pendingPhase: UnoPendingPhase
  pendingCard: UnoCard | null // wild awaiting color pick
  pendingActorId: string | null // player who must choose color / swap target / roulette color
  drawnPlayableCardId: string | null // set after drawing 1 playable card (may play or pass)
  totalPlays: number
  eliminatedOrder: string[]
  winner: UnoGameOverInfo | null
  lastEvent: UnoActionEvent | null
}

export interface UnoPublicState {
  mode: UnoMode
  rules: UnoRuleOptions
  players: UnoPublicPlayer[]
  drawCount: number
  discardCount: number
  topCard: UnoCard
  activeColor: UnoColor
  direction: 1 | -1
  turnIndex: number
  pendingDraw: number
  pendingDrawValue: number
  pendingPhase: UnoPendingPhase
  pendingActorId: string | null
  drawnPlayableCardId: string | null
  totalPlays: number
  winner: UnoGameOverInfo | null
  lastEvent: UnoActionEvent | null
}

export interface UnoRouletteReveal {
  targetPlayerId: string
  targetName: string
  chosenColor: UnoColor
  drawnCards: UnoCard[]
  eliminated: boolean
}
