import { cardScoreValue, getCardDrawValue, isDrawCard } from './deck'
import { canJumpIn, canPlayCard } from './rules'
import {
  UNO_COLORS,
  type UnoBotDifficulty,
  type UnoCard,
  type UnoColor,
  type UnoGameState,
  type UnoPlayer,
} from './types'

/**
 * Pick the strongest color for a Wild card or Roulette choice based on a player's hand.
 * Pro bots weight action cards and duplicate colors heavier.
 */
export function pickBestUnoColor(
  hand: UnoCard[],
  difficulty: UnoBotDifficulty,
): UnoColor {
  const weights: Record<UnoColor, number> = {
    red: 0,
    blue: 0,
    green: 0,
    yellow: 0,
  }
  for (const c of hand) {
    if (c.color === 'wild') continue
    let w = 1
    if (difficulty === 'pro') {
      if (c.kind === 'discard-all') w = 2.8
      else if (c.kind === 'draw2' || c.kind === 'skip-all' || c.kind === 'skip' || c.kind === 'reverse') {
        w = 1.65
      }
    }
    weights[c.color] += w
  }

  let best: UnoColor = UNO_COLORS[0]
  let bestScore = -1
  for (const color of UNO_COLORS) {
    if (weights[color] > bestScore) {
      bestScore = weights[color]
      best = color
    }
  }
  if (bestScore === 0) {
    return UNO_COLORS[Math.floor(Math.random() * UNO_COLORS.length)]
  }
  return best
}

/**
 * For 7-rule Hand Swap: Pro bots always target the active opponent with the fewest cards!
 */
export function pickBestSwapTarget(
  state: UnoGameState,
  actorId: string,
  difficulty: UnoBotDifficulty,
): string | null {
  const opponents = state.players.filter(
    (p) => p.id !== actorId && !p.eliminated,
  )
  if (opponents.length === 0) return null
  if (difficulty === 'normal') {
    return opponents[Math.floor(Math.random() * opponents.length)].id
  }
  opponents.sort((a, b) => a.hand.length - b.hand.length)
  return opponents[0].id
}

function countByColor(hand: UnoCard[]): Record<UnoColor, number> {
  const counts: Record<UnoColor, number> = {
    red: 0,
    blue: 0,
    green: 0,
    yellow: 0,
  }
  for (const c of hand) {
    if (c.color !== 'wild') counts[c.color] += 1
  }
  return counts
}

export interface BotMoveDecision {
  card: UnoCard | null // null = draw
  chosenColor?: UnoColor
  shouldShoutUno: boolean
}

/**
 * Smart Tactical Bot AI decision for its active turn.
 */
export function pickBotUnoMove(
  state: UnoGameState,
  bot: UnoPlayer,
  difficulty: UnoBotDifficulty,
): BotMoveDecision {
  const playable = bot.hand.filter((c) => canPlayCard(state, bot.id, c))
  if (playable.length === 0) {
    return { card: null, shouldShoutUno: false }
  }

  const willDropToOne = bot.hand.length === 2
  const shoutProb = difficulty === 'pro' ? 0.95 : 0.65
  const shouldShoutUno = willDropToOne && Math.random() < shoutProb

  // When under draw attack, always stack if allowed!
  if (state.pendingDraw > 0) {
    const stackables = playable.filter((c) => isDrawCard(c))
    if (stackables.length === 0) return { card: null, shouldShoutUno: false }
    if (difficulty === 'pro') {
      // Conserve huge Wild +6/+10 if a smaller valid stack works
      stackables.sort((a, b) => getCardDrawValue(a) - getCardDrawValue(b))
    }
    const pick = stackables[0]
    return {
      card: pick,
      chosenColor:
        pick.color === 'wild'
          ? pickBestUnoColor(
              bot.hand.filter((c) => c.id !== pick.id),
              difficulty,
            )
          : undefined,
      shouldShoutUno,
    }
  }

  if (difficulty === 'normal') {
    const nonWild = playable.filter((c) => c.color !== 'wild')
    const pool = nonWild.length > 0 ? nonWild : playable
    const pick = pool[Math.floor(Math.random() * pool.length)]
    return {
      card: pick,
      chosenColor:
        pick.color === 'wild'
          ? pickBestUnoColor(
              bot.hand.filter((c) => c.id !== pick.id),
              difficulty,
            )
          : undefined,
      shouldShoutUno,
    }
  }

  // Pro scoring heuristic
  const colorCounts = countByColor(bot.hand)
  const opponents = state.players.filter((p) => p.id !== bot.id && !p.eliminated)
  const minOppCards = Math.min(...opponents.map((o) => o.hand.length), 99)
  const nextOppDanger = minOppCards <= 2

  const scored = playable.map((card) => {
    let score = 0
    const remainingCount = bot.hand.length - 1

    // Dropping final card is instant win
    if (remainingCount === 0) return { card, score: 100_000 }

    // Prioritize Discard-All on the bot's largest color suit!
    if (card.kind === 'discard-all' && card.color !== 'wild') {
      const sameColorCount = colorCounts[card.color]
      if (sameColorCount === remainingCount + 1) {
        return { card, score: 100_000 } // Dumps entire hand to win!
      }
      score += 420 + sameColorCount * 90
    }

    // 7-Swap when bot has many cards and an opponent has few!
    if (state.rules.sevenZero && card.kind === 'number' && card.value === 7) {
      if (bot.hand.length >= 6 && minOppCards <= 2) {
        score += 560
      } else if (bot.hand.length <= 2 && minOppCards >= 5) {
        score -= 420 // Don't swap away a winning hand!
      }
    }

    // Avoid playing 0 when ahead with fewer cards than opponents
    if (state.rules.sevenZero && card.kind === 'number' && card.value === 0) {
      if (bot.hand.length <= 2) score -= 240
    }

    // Save Wild escape cards for emergencies when hand is small/safe
    if (card.color === 'wild') {
      if (nextOppDanger && isDrawCard(card)) {
        score += 360 + getCardDrawValue(card) * 15
      } else if (playable.some((p) => p.color !== 'wild')) {
        score -= 160
      } else {
        score += 60
      }
      if (card.kind === 'wild-roulette' && nextOppDanger) score += 280
    } else {
      // Favor matching largest suit to keep momentum
      score += colorCounts[card.color] * 28
      // Favor dropping high-value / action cards when opponent is dangerous
      if (nextOppDanger) {
        if (
          card.kind === 'skip' ||
          card.kind === 'skip-all' ||
          card.kind === 'reverse' ||
          card.kind === 'draw2'
        ) {
          score += 290
        }
      }
      // Slight preference to shed higher-point cards early
      score += cardScoreValue(card) * 1.4
    }

    return { card, score }
  })

  scored.sort((a, b) => b.score - a.score)
  const best = scored[0].card
  return {
    card: best,
    chosenColor:
      best.color === 'wild'
        ? pickBestUnoColor(
            bot.hand.filter((c) => c.id !== best.id),
            difficulty,
          )
        : undefined,
    shouldShoutUno,
  }
}

/**
 * Check if a bot holds a valid out-of-turn Jump-In card.
 */
export function findBotJumpInCard(
  state: UnoGameState,
  bot: UnoPlayer,
): UnoCard | null {
  if (state.mode !== 'jump-in') return null
  if (state.pendingPhase !== 'playing' || state.pendingDraw > 0) return null
  return bot.hand.find((c) => canJumpIn(state, bot.id, c)) ?? null
}
