import {
  ALL_CATEGORY_IDS,
  BLITZ_FREE_SKIPS,
  CATEGORY_MAP,
  CHALLENGE_BONUS_POINTS,
  DEFAULT_TEAM_NAMES,
  DIFFICULTY_POINTS,
  PANTOMIME_SEEN_STORAGE_KEY,
  TEAM_COLOR_ORDER,
  type PantomimeCategoryId,
  type PantomimeChallenge,
  type PantomimeConfig,
  type PantomimeDifficulty,
  type PantomimeTeam,
  type PantomimeTurnResult,
  type PantomimeWord,
} from './types'
import { PANTOMIME_CHALLENGES, PANTOMIME_WORDS } from './words'

export { loadPantomimeConfig, savePantomimeConfig } from './storage'

export function createInitialTeams(config: PantomimeConfig): PantomimeTeam[] {
  const teams: PantomimeTeam[] = []
  for (let i = 0; i < config.teamCount; i++) {
    const rawName = config.teamNames[i]?.trim()
    teams.push({
      id: `team-${i}`,
      name: rawName || DEFAULT_TEAM_NAMES[i],
      colorId: TEAM_COLOR_ORDER[i],
      score: 0,
      guessedCount: 0,
      foulCount: 0,
      challengesWon: 0,
    })
  }
  return teams
}

export function loadSeenWordIds(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.localStorage.getItem(PANTOMIME_SEEN_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

export function saveSeenWordIds(seen: Set<string>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      PANTOMIME_SEEN_STORAGE_KEY,
      JSON.stringify([...seen]),
    )
  } catch {
    // Ignore storage errors
  }
}

export function resetSeenWordIds(): Set<string> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(PANTOMIME_SEEN_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }
  return new Set()
}

export function getPoolWords(
  enabledCategories: PantomimeCategoryId[],
  category: PantomimeCategoryId | 'random',
  difficulty: PantomimeDifficulty | 'any',
): PantomimeWord[] {
  const allowedSet = new Set(
    enabledCategories.length > 0 ? enabledCategories : ALL_CATEGORY_IDS,
  )
  return PANTOMIME_WORDS.filter((w) => {
    if (!allowedSet.has(w.category)) return false
    if (category !== 'random' && w.category !== category) return false
    if (difficulty !== 'any' && w.difficulty !== difficulty) return false
    return true
  })
}

export function countRemainingUnseen(
  enabledCategories: PantomimeCategoryId[],
  seenIds: Set<string>,
): { remaining: number; total: number } {
  const pool = getPoolWords(enabledCategories, 'random', 'any')
  let remaining = 0
  for (const w of pool) {
    if (!seenIds.has(w.id)) remaining += 1
  }
  return { remaining, total: pool.length }
}

/**
 * Pure anti-repeat word picker.
 * If the matching pool is fully seen, clears ONLY that pool's IDs so the game
 * wraps smoothly without crashing or stalling.
 */
export function pickNextWord(options: {
  enabledCategories: PantomimeCategoryId[]
  category: PantomimeCategoryId | 'random'
  difficulty: PantomimeDifficulty | 'any'
  seenIds: Set<string>
  excludeId?: string
  rng?: () => number
}): { word: PantomimeWord; nextSeenIds: Set<string>; poolReset: boolean } {
  const rng = options.rng ?? Math.random
  let pool = getPoolWords(
    options.enabledCategories,
    options.category,
    options.difficulty,
  )
  // Fallback if a selected category somehow lacks the requested difficulty
  if (pool.length === 0) {
    pool = getPoolWords(options.enabledCategories, 'random', options.difficulty)
  }
  if (pool.length === 0) {
    pool = [...PANTOMIME_WORDS]
  }

  let nextSeen = new Set(options.seenIds)
  let unseen = pool.filter(
    (w) => !nextSeen.has(w.id) && w.id !== options.excludeId,
  )
  let poolReset = false

  if (unseen.length === 0) {
    // Wrap smoothly: clear seen IDs belonging to this pool only
    for (const w of pool) {
      nextSeen.delete(w.id)
    }
    poolReset = true
    unseen = pool.filter((w) => w.id !== options.excludeId)
    if (unseen.length === 0) {
      unseen = pool
    }
  }

  const pickIdx = Math.min(unseen.length - 1, Math.floor(rng() * unseen.length))
  const word = unseen[pickIdx]
  nextSeen.add(word.id)
  return { word, nextSeenIds: nextSeen, poolReset }
}

export function pickRandomChallenge(
  excludeId?: string,
  rng: () => number = Math.random,
): PantomimeChallenge {
  const pool = excludeId
    ? PANTOMIME_CHALLENGES.filter((c) => c.id !== excludeId)
    : PANTOMIME_CHALLENGES
  const safePool = pool.length > 0 ? pool : PANTOMIME_CHALLENGES
  return safePool[Math.min(safePool.length - 1, Math.floor(rng() * safePool.length))]
}

export function calculateClassicTurnResult(params: {
  team: PantomimeTeam
  mode: 'classic' | 'challenge'
  word: PantomimeWord
  guessed: boolean
  challenge?: PantomimeChallenge | null
  challengeAccepted: boolean
  challengeCompleted: boolean
  foulCount: number
}): PantomimeTurnResult {
  const basePoints = params.guessed ? DIFFICULTY_POINTS[params.word.difficulty] : 0
  const challengeBonus =
    params.mode === 'challenge' &&
    params.guessed &&
    params.challengeAccepted &&
    params.challengeCompleted &&
    params.challenge
      ? CHALLENGE_BONUS_POINTS
      : 0
  const rawNet = basePoints + challengeBonus - params.foulCount
  const newScore = Math.max(0, params.team.score + rawNet)
  const netPoints = newScore - params.team.score

  return {
    teamId: params.team.id,
    teamName: params.team.name,
    mode: params.mode,
    guessed: params.guessed,
    wordText: params.word.text,
    basePoints,
    challengeTitle: params.challenge?.title,
    challengeAccepted: params.challengeAccepted,
    challengeCompleted: challengeBonus > 0,
    challengeBonus,
    foulCount: params.foulCount,
    blitzGuessedCount: params.guessed ? 1 : 0,
    blitzSkippedCount: 0,
    skipPenalty: 0,
    netPoints,
    previousScore: params.team.score,
    newScore,
  }
}

export function calculateBlitzTurnResult(params: {
  team: PantomimeTeam
  guessedCount: number
  skippedCount: number
  foulCount: number
  penaltyAfterFreeSkips: boolean
  lastWordText: string
}): PantomimeTurnResult {
  const extraSkips = Math.max(0, params.skippedCount - BLITZ_FREE_SKIPS)
  const skipPenalty = params.penaltyAfterFreeSkips ? extraSkips : 0
  const rawNet = params.guessedCount - params.foulCount - skipPenalty
  const newScore = Math.max(0, params.team.score + rawNet)
  const netPoints = newScore - params.team.score

  return {
    teamId: params.team.id,
    teamName: params.team.name,
    mode: 'blitz',
    guessed: params.guessedCount > 0,
    wordText: params.lastWordText,
    basePoints: params.guessedCount,
    challengeAccepted: false,
    challengeCompleted: false,
    challengeBonus: 0,
    foulCount: params.foulCount,
    blitzGuessedCount: params.guessedCount,
    blitzSkippedCount: params.skippedCount,
    skipPenalty,
    netPoints,
    previousScore: params.team.score,
    newScore,
  }
}

export function applyTurnResultToTeams(
  teams: PantomimeTeam[],
  result: PantomimeTurnResult,
): PantomimeTeam[] {
  return teams.map((t) => {
    if (t.id !== result.teamId) return t
    return {
      ...t,
      score: result.newScore,
      guessedCount: t.guessedCount + result.blitzGuessedCount,
      foulCount: t.foulCount + result.foulCount,
      challengesWon: t.challengesWon + (result.challengeBonus > 0 ? 1 : 0),
    }
  })
}

export function getSortedStandings(teams: PantomimeTeam[]): PantomimeTeam[] {
  return [...teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.guessedCount !== a.guessedCount) return b.guessedCount - a.guessedCount
    return a.foulCount - b.foulCount
  })
}

/**
 * Returns team IDs strictly tied for 1st place on score (if >= 2 teams).
 */
export function getTiedFirstPlaceTeamIds(teams: PantomimeTeam[]): string[] {
  if (teams.length < 2) return []
  const maxScore = Math.max(...teams.map((t) => t.score))
  const leaders = teams.filter((t) => t.score === maxScore)
  return leaders.length >= 2 ? leaders.map((t) => t.id) : []
}

export function getCategoryLabel(category: PantomimeCategoryId): string {
  return CATEGORY_MAP[category]?.label ?? category
}
