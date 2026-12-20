import { LADDER_BY_BASE, SNAKE_BY_HEAD } from './boardConfig'
import { isValidTrapTile, resolveSnakesMove } from './rules'
import type {
  ActiveTrap,
  SnakesBotDifficulty,
  SnakesMode,
  SnakesPlayer,
  SnakesPowerType,
  SnakesRuleOptions,
} from './types'

export interface BotPowerDecision {
  power: SnakesPowerType
  trapTile?: number
}

/**
 * Evaluate the effective board value of landing on `pos` for a player.
 */
function scoreTileValue(
  pos: number,
  player: SnakesPlayer,
  allPlayers: SnakesPlayer[],
  traps: ActiveTrap[],
  rules: SnakesRuleOptions,
): number {
  let score = pos
  if (pos === 100) return 1000

  const opponentTrap = traps.find((t) => t.tile === pos && t.ownerId !== player.id)
  if (opponentTrap) {
    return Math.max(1, pos - 7) - 18
  }

  const ladder = LADDER_BY_BASE.get(pos)
  if (ladder) {
    score = ladder.to + (ladder.isMega ? 25 : 10)
  } else {
    const snake = SNAKE_BY_HEAD.get(pos)
    if (snake) {
      if (player.hasShield) {
        score = pos + 14 // Saved by shield!
      } else {
        score = snake.to - 12
      }
    }
  }

  if (rules.stompEnabled && pos > 1) {
    for (const opp of allPlayers) {
      if (opp.id === player.id) continue
      if (opp.position === pos) {
        score += 12 + (opp.position >= 70 ? 10 : 0)
      }
    }
  }

  return score
}

/**
 * Decide whether the AI bot should activate a tactical power BEFORE rolling.
 */
export function pickBotPreRollPower(
  bot: SnakesPlayer,
  allPlayers: SnakesPlayer[],
  traps: ActiveTrap[],
  mode: SnakesMode,
  difficulty: SnakesBotDifficulty,
  usedPowerThisTurn: boolean,
): BotPowerDecision | null {
  if (mode !== 'tactical' || usedPowerThisTurn) return null
  const isSmart = difficulty === 'smart'

  // 1. Snake Slayer Shield: activate when within 1..6 tiles of a major snake head
  if (bot.inventory.snakeShield && !bot.hasShield) {
    let nearDangerousSnake = false
    let nearEndgameSnake = false
    for (let d = 1; d <= 6; d++) {
      const target = bot.position + d
      if (target > 99) break
      const snake = SNAKE_BY_HEAD.get(target)
      if (!snake) continue
      const drop = snake.from - snake.to
      if (target >= 70 || drop >= 18) {
        nearEndgameSnake = true
        nearDangerousSnake = true
        break
      }
      if (drop >= 10) nearDangerousSnake = true
    }
    if (
      (isSmart && nearEndgameSnake) ||
      (isSmart && nearDangerousSnake && Math.random() < 0.72) ||
      (!isSmart && nearDangerousSnake && Math.random() < 0.35)
    ) {
      return { power: 'snakeShield' }
    }
  }

  // 2. Ambush Trap: plant 2..5 tiles directly ahead of the leading opponent (or near 100)
  if (bot.inventory.ambushTrap) {
    const opponents = allPlayers
      .filter((p) => p.id !== bot.id)
      .sort((a, b) => b.position - a.position)
    const leader = opponents[0]
    if (leader && leader.position >= 20) {
      const candidates: number[] = []
      for (const offset of [3, 4, 2, 5]) {
        const tile = leader.position + offset
        if (isValidTrapTile(tile, traps)) candidates.push(tile)
      }
      // Prefer tile 99/96 when leader is approaching endgame
      if (leader.position >= 88) {
        for (const endgameTile of [99, 97, 96, 94]) {
          if (
            endgameTile > leader.position &&
            isValidTrapTile(endgameTile, traps)
          ) {
            candidates.unshift(endgameTile)
          }
        }
      }
      if (candidates.length > 0) {
        const shouldPlant = isSmart
          ? leader.position >= 60 || leader.position > bot.position + 10
          : Math.random() < 0.25
        if (shouldPlant) {
          return { power: 'ambushTrap', trapTile: candidates[0] }
        }
      }
    }
  }

  // 3. Double Dice: activate when ladder, 100, or dangerous snake lies within 1..6 tiles
  if (bot.inventory.doubleDice) {
    let tacticalOpportunity = false
    for (let d = 1; d <= 6; d++) {
      const target = bot.position + d
      if (target === 100) {
        tacticalOpportunity = true
        break
      }
      if (target > 100) continue
      if (LADDER_BY_BASE.has(target)) {
        tacticalOpportunity = true
        break
      }
      const snake = SNAKE_BY_HEAD.get(target)
      if (snake && !bot.hasShield && snake.from - snake.to >= 14) {
        tacticalOpportunity = true
        break
      }
    }
    if (
      tacticalOpportunity &&
      (isSmart ? Math.random() < 0.85 : Math.random() < 0.4)
    ) {
      return { power: 'doubleDice' }
    }
  }

  return null
}

/**
 * Pick the optimal die value from Double Dice roll.
 */
export function pickBestBotDie(
  bot: SnakesPlayer,
  diceOptions: [number, number],
  allPlayers: SnakesPlayer[],
  traps: ActiveTrap[],
  rules: SnakesRuleOptions,
  difficulty: SnakesBotDifficulty,
): number {
  const [d1, d2] = diceOptions
  if (d1 === d2) return d1

  const r1 = resolveSnakesMove(bot, d1, allPlayers, traps, rules)
  const r2 = resolveSnakesMove(bot, d2, allPlayers, traps, rules)

  if (r1.won) return d1
  if (r2.won) return d2

  if (difficulty === 'normal') {
    return r1.finalPos >= r2.finalPos ? d1 : d2
  }

  const s1 =
    scoreTileValue(r1.finalPos, bot, allPlayers, traps, rules) +
    (r1.bonusTurn ? 18 : 0) +
    r1.stompedPlayers.length * 10
  const s2 =
    scoreTileValue(r2.finalPos, bot, allPlayers, traps, rules) +
    (r2.bonusTurn ? 18 : 0) +
    r2.stompedPlayers.length * 10

  return s1 >= s2 ? d1 : d2
}
