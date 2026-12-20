import {
  LADDER_BY_BASE,
  SNAKE_BY_HEAD,
  SPECIAL_TILES,
} from './boardConfig'
import {
  BOT_NAMES,
  DEFAULT_SNAKES_CONFIG,
  SNAKES_CONFIG_STORAGE_KEY,
  TOKEN_COLOR_ORDER,
  type ActiveTrap,
  type SnakesConfig,
  type SnakesMoveResolution,
  type SnakesPlayer,
  type SnakesRuleOptions,
} from './types'

export function createInitialInventory(enabled: boolean) {
  return {
    doubleDice: enabled,
    snakeShield: enabled,
    ambushTrap: enabled,
  }
}

export function createLocalOrBotPlayers(config: SnakesConfig): SnakesPlayer[] {
  const invEnabled = config.mode === 'tactical'
  const players: SnakesPlayer[] = []
  for (let i = 0; i < config.playerCount; i++) {
    const isBot = config.opponent === 'bot' && i > 0
    const name = isBot
      ? BOT_NAMES[i - 1] ?? `ربات ${i}`
      : config.opponent === 'bot'
        ? 'شما'
        : config.localNames[i]?.trim() || `بازیکن ${i + 1}`

    players.push({
      id: `p-${i}`,
      name,
      colorId: TOKEN_COLOR_ORDER[i],
      position: 1,
      isBot,
      isOnline: true,
      hasShield: false,
      inventory: createInitialInventory(invEnabled),
      consecutiveSixes: 0,
    })
  }
  return players
}

export function isValidTrapTile(tile: number, traps: ActiveTrap[]): boolean {
  if (tile < 2 || tile > 99) return false
  if (SPECIAL_TILES.has(tile)) return false
  return !traps.some((t) => t.tile === tile)
}

export function rollSingleDie(): number {
  return Math.floor(Math.random() * 6) + 1
}

export function computeHopPath(
  startPos: number,
  diceValue: number,
  exactFinish: boolean,
): { hopPath: number[]; landedPos: number } {
  const hopPath: number[] = []
  let pos = startPos
  let dir = 1

  for (let step = 0; step < diceValue; step++) {
    if (pos === 100 && exactFinish) {
      dir = -1
    }
    const next = pos + dir
    if (next > 100 && !exactFinish) {
      pos = 100
      hopPath.push(100)
      break
    }
    pos = Math.max(1, Math.min(100, next))
    hopPath.push(pos)
  }

  return { hopPath, landedPos: pos }
}

/**
 * Resolve a complete turn move deterministically given diceValue, players, traps, and rules.
 * Does NOT mutate inputs — returns a structured resolution object so UI and Online broadcast
 * stay 100% identical across all clients.
 */
export function resolveSnakesMove(
  player: SnakesPlayer,
  diceValue: number,
  allPlayers: SnakesPlayer[],
  traps: ActiveTrap[],
  rules: SnakesRuleOptions,
): SnakesMoveResolution {
  const startPos = player.position
  let updatedShield = player.hasShield
  let updatedSixes =
    rules.extraTurnOnSix && diceValue === 6 ? player.consecutiveSixes + 1 : 0

  // Triple-six forfeit rule
  if (rules.extraTurnOnSix && diceValue === 6 && updatedSixes >= 3) {
    return {
      playerId: player.id,
      diceValue,
      startPos,
      hopPath: [],
      landedPos: startPos,
      finalPos: startPos,
      bonusTurn: false,
      forfeitedTripleSix: true,
      stompedPlayers: [],
      won: false,
      updatedShield,
      updatedConsecutiveSixes: 0,
    }
  }

  const { hopPath, landedPos } = computeHopPath(
    startPos,
    diceValue,
    rules.exactFinish,
  )
  let pos = landedPos
  let usedLadder: SnakesMoveResolution['usedLadder']
  let hitSnake: SnakesMoveResolution['hitSnake']
  let shieldBlockedSnake: SnakesMoveResolution['shieldBlockedSnake']
  let triggeredTrap: SnakesMoveResolution['triggeredTrap']

  // Check opponent ambush trap first (knocks back -7, min 1, does NOT chain into a ladder)
  const trap = traps.find((t) => t.tile === pos && t.ownerId !== player.id)
  if (trap) {
    const knockedTo = Math.max(1, pos - 7)
    triggeredTrap = { tile: trap.tile, ownerId: trap.ownerId, knockedTo }
    pos = knockedTo
  } else {
    // Check ladder
    const ladder = LADDER_BY_BASE.get(pos)
    if (ladder) {
      usedLadder = {
        from: ladder.from,
        to: ladder.to,
        isMega: Boolean(ladder.isMega),
      }
      pos = ladder.to
    } else {
      // Check snake head
      const snake = SNAKE_BY_HEAD.get(pos)
      if (snake) {
        if (updatedShield) {
          updatedShield = false
          shieldBlockedSnake = { from: snake.from, to: snake.to }
        } else {
          hitSnake = {
            from: snake.from,
            to: snake.to,
            isBoss: Boolean(snake.isBoss),
          }
          pos = snake.to
        }
      }
    }
  }

  const won = pos === 100
  const stompedPlayers: SnakesMoveResolution['stompedPlayers'] = []

  // Stomp rule: landing on an opponent's exact square knocks them back -4 (min 1)
  if (rules.stompEnabled && !won && pos > 1) {
    for (const opp of allPlayers) {
      if (opp.id === player.id) continue
      if (opp.position === pos) {
        stompedPlayers.push({
          playerId: opp.id,
          from: opp.position,
          to: Math.max(1, opp.position - 4),
        })
      }
    }
  }

  const bonusTurn = !won && rules.extraTurnOnSix && diceValue === 6
  if (!bonusTurn) {
    updatedSixes = 0
  }

  return {
    playerId: player.id,
    diceValue,
    startPos,
    hopPath,
    landedPos,
    finalPos: pos,
    bonusTurn,
    forfeitedTripleSix: false,
    usedLadder,
    hitSnake,
    shieldBlockedSnake,
    triggeredTrap,
    stompedPlayers,
    won,
    updatedShield,
    updatedConsecutiveSixes: updatedSixes,
  }
}

export function advanceTrapsAfterTurn(
  traps: ActiveTrap[],
  triggeredTile?: number,
): ActiveTrap[] {
  return traps
    .filter((t) => t.tile !== triggeredTile)
    .map((t) => ({
      ...t,
      remainingTurns: t.remainingTurns - 1,
    }))
    .filter((t) => t.remainingTurns > 0)
}

export function loadSnakesConfig(): SnakesConfig {
  if (typeof window === 'undefined') return DEFAULT_SNAKES_CONFIG
  try {
    const raw = window.localStorage.getItem(SNAKES_CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_SNAKES_CONFIG
    const parsed = JSON.parse(raw) as Partial<SnakesConfig>
    const count =
      parsed.playerCount === 2 ||
      parsed.playerCount === 3 ||
      parsed.playerCount === 4
        ? parsed.playerCount
        : DEFAULT_SNAKES_CONFIG.playerCount
    const names = Array.isArray(parsed.localNames)
      ? ([
          String(parsed.localNames[0] ?? 'بازیکن ۱').slice(0, 14),
          String(parsed.localNames[1] ?? 'بازیکن ۲').slice(0, 14),
          String(parsed.localNames[2] ?? 'بازیکن ۳').slice(0, 14),
          String(parsed.localNames[3] ?? 'بازیکن ۴').slice(0, 14),
        ] as [string, string, string, string])
      : ([...DEFAULT_SNAKES_CONFIG.localNames] as [
          string,
          string,
          string,
          string,
        ])

    return {
      opponent:
        parsed.opponent === 'bot' ||
        parsed.opponent === 'local' ||
        parsed.opponent === 'online'
          ? parsed.opponent
          : DEFAULT_SNAKES_CONFIG.opponent,
      playerCount: count,
      difficulty:
        parsed.difficulty === 'normal' || parsed.difficulty === 'smart'
          ? parsed.difficulty
          : DEFAULT_SNAKES_CONFIG.difficulty,
      mode:
        parsed.mode === 'classic' || parsed.mode === 'tactical'
          ? parsed.mode
          : DEFAULT_SNAKES_CONFIG.mode,
      rules: {
        extraTurnOnSix: parsed.rules?.extraTurnOnSix !== false,
        stompEnabled: parsed.rules?.stompEnabled !== false,
        exactFinish: parsed.rules?.exactFinish !== false,
      },
      localNames: names,
    }
  } catch {
    return DEFAULT_SNAKES_CONFIG
  }
}

export function saveSnakesConfig(config: SnakesConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      SNAKES_CONFIG_STORAGE_KEY,
      JSON.stringify(config),
    )
  } catch {
    // Ignore storage errors
  }
}
