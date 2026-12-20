export type PantomimeMode = 'classic' | 'challenge' | 'blitz'
export type PantomimeDifficulty = 'easy' | 'medium' | 'hard'
export type PantomimeCategoryId =
  | 'movies'
  | 'proverbs'
  | 'tech'
  | 'jobs'
  | 'objects'
  | 'situations'
  | 'brutal'

export type TeamColorId = 'emerald' | 'rose' | 'amber' | 'violet'

export interface PantomimeWord {
  id: string
  text: string
  category: PantomimeCategoryId
  difficulty: PantomimeDifficulty
}

export interface PantomimeCategoryMeta {
  id: PantomimeCategoryId
  label: string
  shortLabel: string
  accent: string
  chipActive: string
}

export interface PantomimeChallenge {
  id: string
  title: string
  hint: string
}

export interface PantomimeTeam {
  id: string
  name: string
  colorId: TeamColorId
  score: number
  guessedCount: number
  foulCount: number
  challengesWon: number
}

export interface PantomimeConfig {
  teamCount: 2 | 3 | 4
  teamNames: [string, string, string, string]
  mode: PantomimeMode
  roundsPerTeam: 2 | 3 | 4 | 5
  turnSeconds: 60 | 90 | 120 | 150
  enabledCategories: PantomimeCategoryId[]
  blitzPenaltyAfterFreeSkips: boolean
}

export interface PantomimeTurnHistory {
  id: number
  round: number
  isTiebreaker: boolean
  teamId: string
  teamName: string
  teamColorId: TeamColorId
  mode: PantomimeMode
  wordText: string
  categoryLabel: string
  difficulty: PantomimeDifficulty
  guessed: boolean
  basePoints: number
  challengeTitle?: string
  challengeBonus: number
  foulCount: number
  skipPenalty: number
  blitzGuessedCount: number
  netPoints: number
}

export interface PantomimeTurnResult {
  teamId: string
  teamName: string
  mode: PantomimeMode
  guessed: boolean
  wordText: string
  basePoints: number
  challengeTitle?: string
  challengeAccepted: boolean
  challengeCompleted: boolean
  challengeBonus: number
  foulCount: number
  blitzGuessedCount: number
  blitzSkippedCount: number
  skipPenalty: number
  netPoints: number
  previousScore: number
  newScore: number
}

export const PANTOMIME_CONFIG_STORAGE_KEY = 'play.ali-rvb.cv:pantomime-config:v1'
export const PANTOMIME_SEEN_STORAGE_KEY = 'play.ali-rvb.cv:pantomime-seen:v1'

export const DIFFICULTY_POINTS: Record<PantomimeDifficulty, number> = {
  easy: 2,
  medium: 4,
  hard: 6,
}

export const DIFFICULTY_LABELS: Record<PantomimeDifficulty, string> = {
  easy: 'ساده',
  medium: 'متوسط',
  hard: 'سخت',
}

export const MODE_LABELS: Record<PantomimeMode, string> = {
  classic: 'کلاسیک',
  challenge: 'چالشی',
  blitz: 'سرعتی (رگباری)',
}

export const MODE_SHORT_LABELS: Record<PantomimeMode, string> = {
  classic: 'کلاسیک',
  challenge: 'چالشی',
  blitz: 'سرعتی',
}

export const BLITZ_FREE_SKIPS = 3
export const CHALLENGE_BONUS_POINTS = 2

export const DEFAULT_TEAM_NAMES: [string, string, string, string] = [
  'تیم عقاب',
  'تیم گرگ',
  'تیم ببر',
  'تیم شاهین',
]

export const TEAM_COLOR_ORDER: TeamColorId[] = [
  'emerald',
  'rose',
  'amber',
  'violet',
]

export const TEAM_COLOR_META: Record<
  TeamColorId,
  {
    label: string
    dot: string
    border: string
    bg: string
    text: string
    hex: string
  }
> = {
  emerald: {
    label: 'زمردی',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/75',
    bg: 'bg-emerald-500/14',
    text: 'text-emerald-300',
    hex: '#10B981',
  },
  rose: {
    label: 'زرشکی',
    dot: 'bg-rose-400',
    border: 'border-rose-500/75',
    bg: 'bg-rose-500/14',
    text: 'text-rose-300',
    hex: '#F43F5E',
  },
  amber: {
    label: 'کهربایی',
    dot: 'bg-amber-400',
    border: 'border-amber-500/75',
    bg: 'bg-amber-500/14',
    text: 'text-amber-300',
    hex: '#F59E0B',
  },
  violet: {
    label: 'بنفش',
    dot: 'bg-violet-400',
    border: 'border-violet-500/75',
    bg: 'bg-violet-500/14',
    text: 'text-violet-300',
    hex: '#8B5CF6',
  },
}

export const PANTOMIME_CATEGORIES: readonly PantomimeCategoryMeta[] = [
  {
    id: 'movies',
    label: 'فیلم و سریال',
    shortLabel: 'فیلم',
    accent: 'text-emerald-300',
    chipActive: 'border-emerald-500 bg-emerald-500/20 text-emerald-200',
  },
  {
    id: 'proverbs',
    label: 'ضرب‌المثل و اصطلاح',
    shortLabel: 'ضرب‌المثل',
    accent: 'text-amber-300',
    chipActive: 'border-amber-500 bg-amber-500/20 text-amber-200',
  },
  {
    id: 'tech',
    label: 'گیم، انیمه و تکنولوژی',
    shortLabel: 'گیم و انیمه',
    accent: 'text-cyan-300',
    chipActive: 'border-cyan-500 bg-cyan-500/20 text-cyan-200',
  },
  {
    id: 'jobs',
    label: 'شغل‌ها و کاراکترها',
    shortLabel: 'شغل‌ها',
    accent: 'text-violet-300',
    chipActive: 'border-violet-500 bg-violet-500/20 text-violet-200',
  },
  {
    id: 'objects',
    label: 'اشیا و مکان‌ها',
    shortLabel: 'اشیا و مکان',
    accent: 'text-sky-300',
    chipActive: 'border-sky-500 bg-sky-500/20 text-sky-200',
  },
  {
    id: 'situations',
    label: 'موقعیت‌های بامزه',
    shortLabel: 'موقعیت‌ها',
    accent: 'text-lime-300',
    chipActive: 'border-lime-500 bg-lime-500/20 text-lime-200',
  },
  {
    id: 'brutal',
    label: 'ممنوعه و فوق‌سخت',
    shortLabel: 'فوق‌سخت',
    accent: 'text-rose-300',
    chipActive: 'border-rose-500 bg-rose-500/20 text-rose-200',
  },
] as const

export const ALL_CATEGORY_IDS: PantomimeCategoryId[] = PANTOMIME_CATEGORIES.map(
  (c) => c.id,
)

export const DEFAULT_PANTOMIME_CONFIG: PantomimeConfig = {
  teamCount: 2,
  teamNames: [...DEFAULT_TEAM_NAMES] as [string, string, string, string],
  mode: 'classic',
  roundsPerTeam: 3,
  turnSeconds: 90,
  enabledCategories: [...ALL_CATEGORY_IDS],
  blitzPenaltyAfterFreeSkips: true,
}

export const CATEGORY_MAP: Record<PantomimeCategoryId, PantomimeCategoryMeta> =
  Object.fromEntries(
    PANTOMIME_CATEGORIES.map((c) => [c.id, c]),
  ) as Record<PantomimeCategoryId, PantomimeCategoryMeta>
