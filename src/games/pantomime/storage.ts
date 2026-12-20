import {
  ALL_CATEGORY_IDS,
  DEFAULT_PANTOMIME_CONFIG,
  DEFAULT_TEAM_NAMES,
  PANTOMIME_CONFIG_STORAGE_KEY,
  type PantomimeCategoryId,
  type PantomimeConfig,
  type PantomimeMode,
} from './types'

export function loadPantomimeConfig(): PantomimeConfig {
  if (typeof window === 'undefined') return DEFAULT_PANTOMIME_CONFIG
  try {
    const raw = window.localStorage.getItem(PANTOMIME_CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_PANTOMIME_CONFIG
    const parsed = JSON.parse(raw) as Partial<PantomimeConfig>

    const teamCount: 2 | 3 | 4 =
      parsed.teamCount === 2 || parsed.teamCount === 3 || parsed.teamCount === 4
        ? parsed.teamCount
        : DEFAULT_PANTOMIME_CONFIG.teamCount

    const mode: PantomimeMode =
      parsed.mode === 'classic' ||
      parsed.mode === 'challenge' ||
      parsed.mode === 'blitz'
        ? parsed.mode
        : DEFAULT_PANTOMIME_CONFIG.mode

    const roundsPerTeam: 2 | 3 | 4 | 5 =
      parsed.roundsPerTeam === 2 ||
      parsed.roundsPerTeam === 3 ||
      parsed.roundsPerTeam === 4 ||
      parsed.roundsPerTeam === 5
        ? parsed.roundsPerTeam
        : DEFAULT_PANTOMIME_CONFIG.roundsPerTeam

    const turnSeconds: 60 | 90 | 120 | 150 =
      parsed.turnSeconds === 60 ||
      parsed.turnSeconds === 90 ||
      parsed.turnSeconds === 120 ||
      parsed.turnSeconds === 150
        ? parsed.turnSeconds
        : DEFAULT_PANTOMIME_CONFIG.turnSeconds

    const validCats = Array.isArray(parsed.enabledCategories)
      ? parsed.enabledCategories.filter((c): c is PantomimeCategoryId =>
          ALL_CATEGORY_IDS.includes(c as PantomimeCategoryId),
        )
      : []

    const names: [string, string, string, string] = Array.isArray(
      parsed.teamNames,
    )
      ? [
          String(parsed.teamNames[0] ?? DEFAULT_TEAM_NAMES[0]).slice(0, 16),
          String(parsed.teamNames[1] ?? DEFAULT_TEAM_NAMES[1]).slice(0, 16),
          String(parsed.teamNames[2] ?? DEFAULT_TEAM_NAMES[2]).slice(0, 16),
          String(parsed.teamNames[3] ?? DEFAULT_TEAM_NAMES[3]).slice(0, 16),
        ]
      : ([...DEFAULT_TEAM_NAMES] as [string, string, string, string])

    return {
      teamCount,
      teamNames: names,
      mode,
      roundsPerTeam,
      turnSeconds,
      enabledCategories:
        validCats.length > 0 ? validCats : [...ALL_CATEGORY_IDS],
      blitzPenaltyAfterFreeSkips:
        typeof parsed.blitzPenaltyAfterFreeSkips === 'boolean'
          ? parsed.blitzPenaltyAfterFreeSkips
          : true,
    }
  } catch {
    return DEFAULT_PANTOMIME_CONFIG
  }
}

export function savePantomimeConfig(config: PantomimeConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      PANTOMIME_CONFIG_STORAGE_KEY,
      JSON.stringify(config),
    )
  } catch {
    // Ignore storage quota errors
  }
}
