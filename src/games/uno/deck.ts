import {
  UNO_COLORS,
  type UnoCard,
  type UnoMode,
} from './types'

let cardUidCounter = 1

function makeCard(
  color: UnoCard['color'],
  kind: UnoCard['kind'],
  value?: number,
): UnoCard {
  return {
    id: `u-${cardUidCounter++}-${Math.random().toString(36).slice(2, 6)}`,
    color,
    kind,
    value,
  }
}

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

/**
 * Standard 108-card UNO deck (used in Classic & Jump-In modes).
 */
export function buildClassicDeck(): UnoCard[] {
  const deck: UnoCard[] = []
  for (const color of UNO_COLORS) {
    deck.push(makeCard(color, 'number', 0))
    for (let n = 1; n <= 9; n++) {
      deck.push(makeCard(color, 'number', n))
      deck.push(makeCard(color, 'number', n))
    }
    for (let i = 0; i < 2; i++) {
      deck.push(makeCard(color, 'skip'))
      deck.push(makeCard(color, 'reverse'))
      deck.push(makeCard(color, 'draw2'))
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push(makeCard('wild', 'wild'))
    deck.push(makeCard('wild', 'wild-draw4'))
  }
  return shuffleCards(deck)
}

/**
 * Expanded No Mercy chaos deck (138 cards):
 * Classic base + discard-all, skip-all, wild-reverse-draw4, wild-draw6, wild-draw10, wild-roulette.
 */
export function buildNoMercyDeck(): UnoCard[] {
  const deck: UnoCard[] = []
  for (const color of UNO_COLORS) {
    deck.push(makeCard(color, 'number', 0))
    for (let n = 1; n <= 9; n++) {
      deck.push(makeCard(color, 'number', n))
      deck.push(makeCard(color, 'number', n))
    }
    for (let i = 0; i < 2; i++) {
      deck.push(makeCard(color, 'skip'))
      deck.push(makeCard(color, 'reverse'))
      deck.push(makeCard(color, 'draw2'))
      deck.push(makeCard(color, 'discard-all'))
      deck.push(makeCard(color, 'skip-all'))
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push(makeCard('wild', 'wild'))
    deck.push(makeCard('wild', 'wild-draw4'))
    deck.push(makeCard('wild', 'wild-reverse-draw4'))
    deck.push(makeCard('wild', 'wild-draw6'))
    deck.push(makeCard('wild', 'wild-roulette'))
  }
  for (let i = 0; i < 2; i++) {
    deck.push(makeCard('wild', 'wild-draw10'))
  }
  return shuffleCards(deck)
}

export function buildDeckForMode(mode: UnoMode): UnoCard[] {
  return mode === 'no-mercy' ? buildNoMercyDeck() : buildClassicDeck()
}

/**
 * Safely draw N cards from `drawPile`, recycling `discardPile` (keeping top card)
 * and generating a fresh supplement deck if still empty so the game can never stall.
 */
export function drawCardsSafely(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  count: number,
  mode: UnoMode,
): {
  drawn: UnoCard[]
  drawPile: UnoCard[]
  discardPile: UnoCard[]
} {
  let nextDraw = [...drawPile]
  let nextDiscard = [...discardPile]
  const drawn: UnoCard[] = []

  for (let i = 0; i < count; i++) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length > 1) {
        const top = nextDiscard[nextDiscard.length - 1]
        const recycle = nextDiscard.slice(0, nextDiscard.length - 1)
        nextDraw = shuffleCards(recycle)
        nextDiscard = [top]
      } else {
        // Extreme 6-player stack edge case: synthesize fresh supplement deck
        nextDraw = buildDeckForMode(mode)
      }
    }
    const card = nextDraw.pop()
    if (card) drawn.push(card)
  }

  return { drawn, drawPile: nextDraw, discardPile: nextDiscard }
}

export function getCardDrawValue(card: UnoCard): number {
  switch (card.kind) {
    case 'draw2':
      return 2
    case 'wild-draw4':
    case 'wild-reverse-draw4':
      return 4
    case 'wild-draw6':
      return 6
    case 'wild-draw10':
      return 10
    default:
      return 0
  }
}

export function isDrawCard(card: UnoCard): boolean {
  return getCardDrawValue(card) > 0
}

export function isWildCard(card: UnoCard): boolean {
  return card.color === 'wild'
}

export function cardScoreValue(card: UnoCard): number {
  if (card.kind === 'number') return card.value ?? 0
  if (card.kind === 'skip' || card.kind === 'reverse' || card.kind === 'draw2') {
    return 20
  }
  if (card.kind === 'discard-all' || card.kind === 'skip-all') return 35
  return 50
}
