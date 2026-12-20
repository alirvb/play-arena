import { toPersianDigits } from '../chess/utils'
import {
  buildDeckForMode,
  drawCardsSafely,
  getCardDrawValue,
  isDrawCard,
  shuffleCards,
} from './deck'
import {
  DEFAULT_UNO_CONFIG,
  MERCY_KO_LIMIT,
  UNO_BOT_NAMES,
  UNO_COLOR_META,
  UNO_CONFIG_STORAGE_KEY,
  UNO_MODE_PRESETS,
  type UnoActionEvent,
  type UnoCard,
  type UnoColor,
  type UnoConfig,
  type UnoGameOverInfo,
  type UnoGameState,
  type UnoMode,
  type UnoPlayer,
  type UnoPublicState,
  type UnoRouletteReveal,
  type UnoRuleOptions,
} from './types'

let eventSeq = 1

function makeEvent(
  text: string,
  tone: UnoActionEvent['tone'],
  extras?: Partial<Omit<UnoActionEvent, 'id' | 'text' | 'tone'>>,
): UnoActionEvent {
  return {
    id: eventSeq++,
    text,
    tone,
    ...extras,
  }
}

export function createUnoPlayers(config: UnoConfig): UnoPlayer[] {
  const players: UnoPlayer[] = []
  for (let i = 0; i < config.playerCount; i++) {
    const isBot = config.opponent === 'bot' && i > 0
    const name = isBot
      ? UNO_BOT_NAMES[i - 1] ?? `ربات ${i}`
      : config.opponent === 'bot'
        ? 'شما'
        : config.localNames[i]?.trim() || `بازیکن ${toPersianDigits(i + 1)}`
    players.push({
      id: `up-${i}`,
      name,
      isBot,
      isOnline: true,
      hand: [],
      eliminated: false,
      saidUno: false,
      unoVulnerable: false,
      seatIndex: i,
    })
  }
  return players
}

export function createInitialUnoState(
  playersInput: UnoPlayer[],
  mode: UnoMode,
  rules: UnoRuleOptions,
): UnoGameState {
  let deck = buildDeckForMode(mode)
  const players: UnoPlayer[] = playersInput.map((p) => ({
    ...p,
    hand: [],
    eliminated: false,
    saidUno: false,
    unoVulnerable: false,
  }))

  // Deal 7 cards per player
  for (let round = 0; round < 7; round++) {
    for (const p of players) {
      const c = deck.pop()
      if (c) p.hand.push(c)
    }
  }

  // Pick a clean non-wild number card as the starting top card
  let starterIdx = deck.findIndex(
    (c) => c.color !== 'wild' && c.kind === 'number',
  )
  if (starterIdx === -1) starterIdx = deck.length - 1
  const [starter] = deck.splice(starterIdx, 1)
  const activeColor: UnoColor =
    starter.color !== 'wild' ? starter.color : 'red'

  return {
    mode,
    rules: { ...rules },
    players,
    drawPile: deck,
    discardPile: [starter],
    activeColor,
    direction: 1,
    turnIndex: 0,
    pendingDraw: 0,
    pendingDrawValue: 0,
    pendingPhase: 'playing',
    pendingCard: null,
    pendingActorId: null,
    drawnPlayableCardId: null,
    totalPlays: 0,
    eliminatedOrder: [],
    winner: null,
    lastEvent: makeEvent('بازی آغاز شد!', 'emerald'),
  }
}

export function getActivePlayers(state: UnoGameState): UnoPlayer[] {
  return state.players.filter((p) => !p.eliminated)
}

export function getNextActiveIndex(
  players: UnoPlayer[],
  fromIndex: number,
  direction: 1 | -1,
  steps = 1,
): number {
  const n = players.length
  let idx = fromIndex
  let remaining = steps
  let guard = 0
  while (remaining > 0 && guard < n * 4) {
    idx = (idx + direction + n) % n
    if (!players[idx].eliminated) {
      remaining -= 1
    }
    guard += 1
  }
  return idx
}

export function getTopCard(state: UnoGameState): UnoCard {
  return state.discardPile[state.discardPile.length - 1]
}

export function isExactJumpInMatch(card: UnoCard, topCard: UnoCard): boolean {
  if (card.color === 'wild' || topCard.color === 'wild') return false
  if (card.color !== topCard.color || card.kind !== topCard.kind) return false
  if (card.kind === 'number') return card.value === topCard.value
  return true
}

export function canJumpIn(
  state: UnoGameState,
  playerId: string,
  card: UnoCard,
): boolean {
  if (state.mode !== 'jump-in') return false
  if (state.pendingPhase !== 'playing') return false
  if (state.pendingDraw > 0) return false
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.eliminated) return false
  if (!player.hand.some((c) => c.id === card.id)) return false
  return isExactJumpInMatch(card, getTopCard(state))
}

export function canPlayCard(
  state: UnoGameState,
  playerId: string,
  card: UnoCard,
): boolean {
  if (state.pendingPhase !== 'playing') return false
  const current = state.players[state.turnIndex]
  if (!current || current.eliminated || current.id !== playerId) return false
  if (!current.hand.some((c) => c.id === card.id)) return false

  // If the player just drew 1 card, they may only play that drawn card
  if (state.drawnPlayableCardId && card.id !== state.drawnPlayableCardId) {
    return false
  }

  // Active draw penalty stack
  if (state.pendingDraw > 0) {
    if (!state.rules.stacking) return false
    return isDrawCard(card) && getCardDrawValue(card) >= state.pendingDrawValue
  }

  // Wild cards are always playable when no draw stack blocks them
  if (card.color === 'wild') return true

  const top = getTopCard(state)
  if (card.color === state.activeColor) return true
  if (card.kind === 'number' && top.kind === 'number') {
    return card.value === top.value
  }
  return card.kind === top.kind && top.kind !== 'number'
}

function buildGameOverInfo(
  state: UnoGameState,
  winner: UnoPlayer,
  reason: UnoGameOverInfo['reason'],
): UnoGameOverInfo {
  const standings = [...state.players]
    .sort((a, b) => {
      if (a.id === winner.id) return -1
      if (b.id === winner.id) return 1
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1
      return a.hand.length - b.hand.length
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      cardsLeft: p.hand.length,
      eliminated: p.eliminated,
      isWinner: p.id === winner.id,
    }))

  return {
    winnerId: winner.id,
    winnerName: winner.name,
    reason,
    totalPlays: state.totalPlays,
    standings,
  }
}

function checkMercyElimination(
  state: UnoGameState,
  targetIdx: number,
): { eliminated: boolean; gameEnded: boolean; eliminatedName?: string } {
  if (state.mode !== 'no-mercy') return { eliminated: false, gameEnded: false }
  const target = state.players[targetIdx]
  if (!target || target.eliminated) return { eliminated: false, gameEnded: false }
  if (target.hand.length < MERCY_KO_LIMIT) {
    return { eliminated: false, gameEnded: false }
  }

  // Mercy KO: eliminate player and recycle their entire hand into draw pile
  const recycled = target.hand
  target.hand = []
  target.eliminated = true
  target.saidUno = false
  target.unoVulnerable = false
  state.drawPile = shuffleCards([...state.drawPile, ...recycled])
  state.eliminatedOrder.push(target.id)

  const alive = getActivePlayers(state)
  if (alive.length === 1) {
    state.pendingPhase = 'game-over'
    state.winner = buildGameOverInfo(state, alive[0], 'last-standing')
    state.lastEvent = makeEvent(`${target.name} حذف شد! ${alive[0].name} پیروز شد!`, 'crimson', {
      cutIn: {
        kind: 'victory',
        title: 'سلطان اونو!',
        kanji: '決着',
        tone: 'violet',
      },
      shake: 'heavy',
      sound: 'victory',
    })
    return { eliminated: true, gameEnded: true, eliminatedName: target.name }
  }

  return { eliminated: true, gameEnded: false, eliminatedName: target.name }
}

function cloneState(state: UnoGameState): UnoGameState {
  return {
    ...state,
    rules: { ...state.rules },
    players: state.players.map((p) => ({
      ...p,
      hand: [...p.hand],
    })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    eliminatedOrder: [...state.eliminatedOrder],
  }
}

function applyUnoCheckAfterPlay(player: UnoPlayer): void {
  if (player.hand.length === 1) {
    if (!player.saidUno) {
      player.unoVulnerable = true
    }
  } else {
    player.saidUno = false
    player.unoVulnerable = false
  }
}

function clearOtherVulnerabilities(state: UnoGameState, actorId: string): void {
  for (const p of state.players) {
    if (p.id !== actorId && p.unoVulnerable && p.hand.length !== 1) {
      p.unoVulnerable = false
    }
  }
}

/**
 * Play a card (either normal turn play or out-of-turn Jump-In).
 */
export function playUnoCard(
  input: UnoGameState,
  playerId: string,
  cardId: string,
  options?: { isJumpIn?: boolean; chosenColor?: UnoColor },
): UnoGameState {
  const state = cloneState(input)
  if (state.pendingPhase !== 'playing') return input

  const playerIdx = state.players.findIndex((p) => p.id === playerId)
  if (playerIdx === -1) return input
  const player = state.players[playerIdx]
  if (player.eliminated) return input

  const cardIdx = player.hand.findIndex((c) => c.id === cardId)
  if (cardIdx === -1) return input
  const card = player.hand[cardIdx]

  const isJump = Boolean(options?.isJumpIn)
  if (isJump) {
    if (!canJumpIn(input, playerId, card)) return input
    state.turnIndex = playerIdx
    state.drawnPlayableCardId = null
  } else {
    if (!canPlayCard(input, playerId, card)) return input
  }

  // Clear previous player's stale UNO vulnerability flags? Keep active until caught or next turn finishes
  clearOtherVulnerabilities(state, playerId)

  // Move card from hand to discard pile
  player.hand.splice(cardIdx, 1)
  state.discardPile.push(card)
  state.drawnPlayableCardId = null
  state.totalPlays += 1

  // Discard-All: dump ALL remaining cards matching that color!
  let dumpedCount = 0
  if (card.kind === 'discard-all' && card.color !== 'wild') {
    const kept: UnoCard[] = []
    for (const c of player.hand) {
      if (c.color === card.color) {
        state.discardPile.push(c)
        dumpedCount += 1
      } else {
        kept.push(c)
      }
    }
    player.hand = kept
  }

  if (card.color !== 'wild') {
    state.activeColor = card.color
  }

  // Check instant win (emptied hand to 0 cards!)
  if (player.hand.length === 0) {
    state.pendingDraw = 0
    state.pendingDrawValue = 0
    state.pendingPhase = 'game-over'
    state.winner = buildGameOverInfo(state, player, 'empty-hand')
    state.lastEvent = makeEvent(`${player.name} برنده شد!`, 'emerald', {
      cutIn: {
        kind: 'victory',
        title: 'سلطان اونو!',
        kanji: '決着',
        tone: 'violet',
      },
      shake: 'heavy',
      sound: 'victory',
    })
    return state
  }

  // Check UNO vulnerability right after dropping to 1 card
  applyUnoCheckAfterPlay(player)
  const droppedToOneWithoutShout = player.hand.length === 1 && player.unoVulnerable

  const activeCount = getActivePlayers(state).length

  // Handle Wild cards requiring color selection (unless caller already passed chosenColor)
  if (card.color === 'wild' && !options?.chosenColor) {
    state.pendingPhase = 'choose-color'
    state.pendingCard = card
    state.pendingActorId = player.id
    state.lastEvent = makeEvent(`${player.name} در حال انتخاب رنگ...`, 'violet', {
      sound: 'play',
    })
    return state
  }

  if (card.color === 'wild' && options?.chosenColor) {
    state.activeColor = options.chosenColor
  }

  // Resolve card effect & next turn index
  let nextTurnIdx = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
  let event: UnoActionEvent = makeEvent(
    isJump
      ? `${player.name} پرش سرعتی زد!`
      : droppedToOneWithoutShout
        ? `${player.name} تک‌کارت شد! (بدون اونو!)`
        : `${player.name} کارت بازی کرد`,
    isJump ? 'cyan' : droppedToOneWithoutShout ? 'amber' : 'emerald',
    {
      cutIn: isJump
        ? {
            kind: 'jump-in',
            title: 'پرش سرعتی!',
            kanji: '瞬殺',
            tone: 'cyan',
          }
        : undefined,
      shake: isJump ? 'light' : undefined,
      sound: isJump ? 'stack' : 'play',
    },
  )

  switch (card.kind) {
    case 'number': {
      // 7-0 Rule
      if (state.rules.sevenZero && card.value === 7) {
        state.pendingPhase = 'choose-swap'
        state.pendingActorId = player.id
        state.lastEvent = makeEvent(
          `${player.name} کارت ۷ زد — انتخاب هدف تعویض دست`,
          'violet',
          {
            sound: 'swap',
          },
        )
        return state
      }
      if (state.rules.sevenZero && card.value === 0) {
        // Rotate every active player's hand by 1 seat in play direction
        const activeIndices: number[] = []
        for (let i = 0; i < state.players.length; i++) {
          if (!state.players[i].eliminated) activeIndices.push(i)
        }
        if (activeIndices.length >= 2) {
          const oldHands = activeIndices.map((i) => state.players[i].hand)
          for (let k = 0; k < activeIndices.length; k++) {
            const targetSeatPos =
              state.direction === 1
                ? (k + 1) % activeIndices.length
                : (k - 1 + activeIndices.length) % activeIndices.length
            const targetPlayer = state.players[activeIndices[targetSeatPos]]
            targetPlayer.hand = oldHands[k]
            applyUnoCheckAfterPlay(targetPlayer)
          }
        }
        event = makeEvent('دست همه بازیکنان چرخید! (قانون ۰)', 'violet', {
          cutIn: {
            kind: 'swap',
            title: 'تعویض دست!',
            kanji: '反転',
            tone: 'violet',
          },
          shake: 'light',
          sound: 'swap',
        })
      }
      break
    }

    case 'skip': {
      const skippedIdx = nextTurnIdx
      const skippedName = state.players[skippedIdx]?.name ?? ''
      nextTurnIdx = getNextActiveIndex(state.players, playerIdx, state.direction, 2)
      event = makeEvent(`نوبت ${skippedName} سوخت!`, 'amber', {
        shake: 'light',
        sound: 'reverse',
      })
      break
    }

    case 'skip-all': {
      nextTurnIdx = playerIdx
      event = makeEvent(`${player.name} همه را پرش کرد! دوباره نوبت خودش`, 'cyan', {
        cutIn: {
          kind: 'jump-in',
          title: 'پرش همگانی!',
          kanji: '瞬殺',
          tone: 'cyan',
        },
        shake: 'light',
        sound: 'reverse',
      })
      break
    }

    case 'reverse': {
      state.direction = state.direction === 1 ? -1 : 1
      if (activeCount === 2) {
        // In 2-player UNO, Reverse acts identically to Skip!
        nextTurnIdx = playerIdx
        event = makeEvent(`${player.name} جهت را برگرداند (مثل پرش!)`, 'amber', {
          sound: 'reverse',
        })
      } else {
        nextTurnIdx = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
        event = makeEvent(`${player.name} جهت بازی را برگرداند`, 'amber', {
          sound: 'reverse',
        })
      }
      break
    }

    case 'discard-all': {
      event = makeEvent(
        `${player.name} ${toPersianDigits(dumpedCount + 1)} کارت همرنگ ریخت!`,
        'emerald',
        {
          shake: 'light',
          sound: 'stack',
        },
      )
      break
    }

    case 'draw2': {
      state.pendingDraw += 2
      state.pendingDrawValue = 2
      event = makeEvent(
        `جریمه انباشته: +${toPersianDigits(state.pendingDraw)}!`,
        'crimson',
        {
          cutIn:
            state.pendingDraw >= 4
              ? {
                  kind: 'heavy-draw',
                  title: `بمب جریمه +${toPersianDigits(state.pendingDraw)}!`,
                  kanji: '追撃',
                  tone: 'crimson',
                }
              : undefined,
          shake: state.pendingDraw >= 4 ? 'heavy' : 'light',
          sound: 'stack',
        },
      )
      break
    }

    case 'wild': {
      event = makeEvent(
        `${player.name} رنگ را ${UNO_COLOR_META[state.activeColor].label} کرد`,
        'violet',
        { sound: 'play' },
      )
      break
    }

    case 'wild-draw4': {
      state.pendingDraw += 4
      state.pendingDrawValue = 4
      event = makeEvent(
        `جریمه سنگین +${toPersianDigits(state.pendingDraw)} (${UNO_COLOR_META[state.activeColor].label})`,
        'crimson',
        {
          cutIn: {
            kind: 'heavy-draw',
            title: `بمب جریمه +${toPersianDigits(state.pendingDraw)}!`,
            kanji: '追撃',
            tone: 'crimson',
          },
          shake: 'heavy',
          sound: 'stack',
        },
      )
      break
    }

    case 'wild-reverse-draw4': {
      state.direction = state.direction === 1 ? -1 : 1
      state.pendingDraw += 4
      state.pendingDrawValue = 4
      // In 2-player, 1 step in either direction cleanly targets the opponent (never self)
      nextTurnIdx = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
      event = makeEvent(
        `برگشت +۴! جریمه: +${toPersianDigits(state.pendingDraw)}`,
        'crimson',
        {
          cutIn: {
            kind: 'heavy-draw',
            title: `بمب جریمه +${toPersianDigits(state.pendingDraw)}!`,
            kanji: '追撃',
            tone: 'crimson',
          },
          shake: 'heavy',
          sound: 'stack',
        },
      )
      break
    }

    case 'wild-draw6': {
      state.pendingDraw += 6
      state.pendingDrawValue = 6
      event = makeEvent(
        `حمله بی‌رحم +${toPersianDigits(state.pendingDraw)}!`,
        'crimson',
        {
          cutIn: {
            kind: 'heavy-draw',
            title: `بمب جریمه +${toPersianDigits(state.pendingDraw)}!`,
            kanji: '追撃',
            tone: 'crimson',
          },
          shake: 'heavy',
          sound: 'stack',
        },
      )
      break
    }

    case 'wild-draw10': {
      state.pendingDraw += 10
      state.pendingDrawValue = 10
      event = makeEvent(
        `انفجار +${toPersianDigits(state.pendingDraw)}!!`,
        'crimson',
        {
          cutIn: {
            kind: 'heavy-draw',
            title: `بمب جریمه +${toPersianDigits(state.pendingDraw)}!`,
            kanji: '追撃',
            tone: 'crimson',
          },
          shake: 'heavy',
          sound: 'stack',
        },
      )
      break
    }

    case 'wild-roulette': {
      // Target next active player picks a color & draws until they hit that color
      const targetIdx = getNextActiveIndex(
        state.players,
        playerIdx,
        state.direction,
        1,
      )
      state.turnIndex = targetIdx
      state.pendingPhase = 'roulette'
      state.pendingActorId = state.players[targetIdx].id
      state.pendingCard = null
      state.lastEvent = makeEvent(
        `رولت رنگ! ${state.players[targetIdx].name} باید یک رنگ انتخاب کند`,
        'violet',
        {
          cutIn: {
            kind: 'heavy-draw',
            title: 'رولت رنگ!',
            kanji: '追撃',
            tone: 'violet',
          },
          shake: 'heavy',
          sound: 'swap',
        },
      )
      return state
    }
  }

  state.turnIndex = nextTurnIdx
  state.lastEvent = event
  return state
}

/**
 * Resolve color choice after playing a Wild card.
 */
export function resolveWildColor(
  input: UnoGameState,
  playerId: string,
  color: UnoColor,
): UnoGameState {
  if (input.pendingPhase !== 'choose-color' || input.pendingActorId !== playerId) {
    return input
  }
  const card = input.pendingCard
  if (!card) return input

  // Put the card back temporarily to reuse playUnoCard's unified resolution cleanly
  const restored = cloneState(input)
  const player = restored.players.find((p) => p.id === playerId)
  if (!player) return input
  restored.discardPile.pop()
  player.hand.push(card)
  restored.totalPlays = Math.max(0, restored.totalPlays - 1)
  restored.pendingPhase = 'playing'
  restored.pendingCard = null
  restored.pendingActorId = null

  return playUnoCard(restored, playerId, card.id, { chosenColor: color })
}

/**
 * Resolve 7-rule Hand Swap target selection.
 */
export function resolveSwapTarget(
  input: UnoGameState,
  actorId: string,
  targetPlayerId: string,
): UnoGameState {
  if (input.pendingPhase !== 'choose-swap' || input.pendingActorId !== actorId) {
    return input
  }
  const state = cloneState(input)
  const actorIdx = state.players.findIndex((p) => p.id === actorId)
  const targetIdx = state.players.findIndex((p) => p.id === targetPlayerId)
  if (actorIdx === -1 || targetIdx === -1 || actorIdx === targetIdx) return input
  const actor = state.players[actorIdx]
  const target = state.players[targetIdx]
  if (actor.eliminated || target.eliminated) return input

  const tmpHand = actor.hand
  actor.hand = target.hand
  target.hand = tmpHand

  applyUnoCheckAfterPlay(actor)
  applyUnoCheckAfterPlay(target)

  state.pendingPhase = 'playing'
  state.pendingActorId = null

  // If either player ended up with 0 cards after swap, they win immediately
  if (actor.hand.length === 0) {
    state.pendingPhase = 'game-over'
    state.winner = buildGameOverInfo(state, actor, 'empty-hand')
    return state
  }
  if (target.hand.length === 0) {
    state.pendingPhase = 'game-over'
    state.winner = buildGameOverInfo(state, target, 'empty-hand')
    return state
  }

  state.turnIndex = getNextActiveIndex(state.players, actorIdx, state.direction, 1)
  state.lastEvent = makeEvent(
    `${actor.name} دست خود را با ${target.name} عوض کرد!`,
    'violet',
    {
      cutIn: {
        kind: 'swap',
        title: 'تعویض دست!',
        kanji: '反転',
        tone: 'violet',
      },
      shake: 'light',
      sound: 'swap',
    },
  )
  return state
}

/**
 * Resolve Color Roulette: target player draws one-by-one until matching `chosenColor`
 * (Wilds do NOT stop it; stops cleanly if KO'd at 25 cards).
 */
export function resolveColorRoulette(
  input: UnoGameState,
  targetPlayerId: string,
  chosenColor: UnoColor,
): { state: UnoGameState; reveal: UnoRouletteReveal } {
  if (
    input.pendingPhase !== 'roulette' ||
    input.pendingActorId !== targetPlayerId
  ) {
    return {
      state: input,
      reveal: {
        targetPlayerId,
        targetName: '',
        chosenColor,
        drawnCards: [],
        eliminated: false,
      },
    }
  }

  const state = cloneState(input)
  const targetIdx = state.players.findIndex((p) => p.id === targetPlayerId)
  const target = state.players[targetIdx]
  const drawnCards: UnoCard[] = []
  let guard = 0
  let hit = false

  while (!hit && guard < 40) {
    const res = drawCardsSafely(state.drawPile, state.discardPile, 1, state.mode)
    state.drawPile = res.drawPile
    state.discardPile = res.discardPile
    const card = res.drawn[0]
    if (!card) break
    target.hand.push(card)
    drawnCards.push(card)
    if (card.color === chosenColor) {
      hit = true
    }
    if (state.mode === 'no-mercy' && target.hand.length >= MERCY_KO_LIMIT) {
      break
    }
    guard += 1
  }

  target.saidUno = false
  target.unoVulnerable = false
  state.activeColor = chosenColor
  state.pendingPhase = 'playing'
  state.pendingActorId = null

  const ko = checkMercyElimination(state, targetIdx)
  if (!ko.gameEnded) {
    state.turnIndex = getNextActiveIndex(state.players, targetIdx, state.direction, 1)
    if (ko.eliminated) {
      state.lastEvent = makeEvent(
        `${target.name} در رولت ${UNO_COLOR_META[chosenColor].label} حذف شد! (KO)`,
        'crimson',
        {
          cutIn: {
            kind: 'ko',
            title: 'حذف شد! KO',
            kanji: '撃破',
            tone: 'crimson',
          },
          shake: 'heavy',
          sound: 'ko',
        },
      )
    } else {
      state.lastEvent = makeEvent(
        `${target.name} در رولت ${UNO_COLOR_META[chosenColor].label} ${toPersianDigits(
          drawnCards.length,
        )} کارت کشید`,
        'crimson',
        {
          shake: 'heavy',
          sound: 'stack',
        },
      )
    }
  }

  return {
    state,
    reveal: {
      targetPlayerId,
      targetName: target.name,
      chosenColor,
      drawnCards,
      eliminated: ko.eliminated,
    },
  }
}

/**
 * Draw action (handles pending draw penalty stack OR normal 1-card / draw-until-playable).
 */
export function drawUnoCards(
  input: UnoGameState,
  playerId: string,
): UnoGameState {
  if (input.pendingPhase !== 'playing') return input
  const state = cloneState(input)
  const playerIdx = state.turnIndex
  const player = state.players[playerIdx]
  if (!player || player.eliminated || player.id !== playerId) return input

  // 1. Forced draw of accumulated penalty stack
  if (state.pendingDraw > 0) {
    const amount = state.pendingDraw
    const res = drawCardsSafely(
      state.drawPile,
      state.discardPile,
      amount,
      state.mode,
    )
    state.drawPile = res.drawPile
    state.discardPile = res.discardPile
    player.hand.push(...res.drawn)
    player.saidUno = false
    player.unoVulnerable = false
    state.pendingDraw = 0
    state.pendingDrawValue = 0
    state.drawnPlayableCardId = null

    const ko = checkMercyElimination(state, playerIdx)
    if (!ko.gameEnded) {
      state.turnIndex = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
      state.lastEvent = ko.eliminated
        ? makeEvent(
            `${player.name} با +${toPersianDigits(amount)} حذف شد! (KO)`,
            'crimson',
            {
              cutIn: {
                kind: 'ko',
                title: 'حذف شد! KO',
                kanji: '撃破',
                tone: 'crimson',
              },
              shake: 'heavy',
              sound: 'ko',
            },
          )
        : makeEvent(
            `${player.name} ${toPersianDigits(amount)} کارت جریمه کشید`,
            'crimson',
            {
              shake: amount >= 4 ? 'heavy' : 'light',
              sound: 'stack',
            },
          )
    }
    return state
  }

  // Already drew 1 playable card -> tapping Draw passes turn
  if (state.drawnPlayableCardId) {
    return passUnoTurn(input, playerId)
  }

  // 2. Draw-Until-Playable mode
  if (state.rules.drawUntilPlayable) {
    let foundPlayable: UnoCard | null = null
    let count = 0
    while (!foundPlayable && count < 30) {
      const res = drawCardsSafely(state.drawPile, state.discardPile, 1, state.mode)
      state.drawPile = res.drawPile
      state.discardPile = res.discardPile
      const card = res.drawn[0]
      if (!card) break
      player.hand.push(card)
      count += 1
      if (canPlayCard(state, player.id, card)) {
        foundPlayable = card
        break
      }
      if (state.mode === 'no-mercy' && player.hand.length >= MERCY_KO_LIMIT) {
        break
      }
    }
    player.saidUno = false
    player.unoVulnerable = false
    const ko = checkMercyElimination(state, playerIdx)
    if (ko.gameEnded) return state
    if (ko.eliminated) {
      state.turnIndex = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
      state.lastEvent = makeEvent(`${player.name} حذف شد! (KO)`, 'crimson', {
        cutIn: { kind: 'ko', title: 'حذف شد! KO', kanji: '撃破', tone: 'crimson' },
        shake: 'heavy',
        sound: 'ko',
      })
      return state
    }
    if (foundPlayable) {
      state.drawnPlayableCardId = foundPlayable.id
      state.lastEvent = makeEvent(
        `${player.name} ${toPersianDigits(count)} کارت کشید`,
        'emerald',
        { sound: 'draw' },
      )
    } else {
      state.turnIndex = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
      state.lastEvent = makeEvent(`${player.name} پاس داد`, 'emerald', {
        sound: 'draw',
      })
    }
    return state
  }

  // 3. Standard: draw 1 card; allow immediate play if playable, else pass cleanly
  const res = drawCardsSafely(state.drawPile, state.discardPile, 1, state.mode)
  state.drawPile = res.drawPile
  state.discardPile = res.discardPile
  const card = res.drawn[0]
  if (card) {
    player.hand.push(card)
  }
  player.saidUno = false
  player.unoVulnerable = false

  const ko = checkMercyElimination(state, playerIdx)
  if (ko.gameEnded) return state
  if (ko.eliminated) {
    state.turnIndex = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
    state.lastEvent = makeEvent(`${player.name} حذف شد! (KO)`, 'crimson', {
      cutIn: { kind: 'ko', title: 'حذف شد! KO', kanji: '撃破', tone: 'crimson' },
      shake: 'heavy',
      sound: 'ko',
    })
    return state
  }

  if (card && canPlayCard(state, player.id, card)) {
    state.drawnPlayableCardId = card.id
    state.lastEvent = makeEvent(
      `${player.name} یک کارت کشید (قابل بازی)`,
      'cyan',
      { sound: 'draw' },
    )
  } else {
    state.turnIndex = getNextActiveIndex(state.players, playerIdx, state.direction, 1)
    state.lastEvent = makeEvent(`${player.name} کارت کشید`, 'emerald', {
      sound: 'draw',
    })
  }
  return state
}

export function passUnoTurn(
  input: UnoGameState,
  playerId: string,
): UnoGameState {
  if (input.pendingPhase !== 'playing') return input
  const state = cloneState(input)
  const current = state.players[state.turnIndex]
  if (!current || current.id !== playerId || !state.drawnPlayableCardId) {
    return input
  }
  state.drawnPlayableCardId = null
  state.turnIndex = getNextActiveIndex(
    state.players,
    state.turnIndex,
    state.direction,
    1,
  )
  state.lastEvent = makeEvent(`${current.name} نوبت را پاس داد`, 'emerald')
  return state
}

export function shoutUno(
  input: UnoGameState,
  playerId: string,
): UnoGameState {
  const state = cloneState(input)
  const p = state.players.find((pl) => pl.id === playerId)
  if (!p || p.eliminated) return input
  if (p.hand.length !== 1 && p.hand.length !== 2) return input

  p.saidUno = true
  p.unoVulnerable = false
  state.lastEvent = makeEvent(`${p.name}: اونو!`, 'amber', {
    cutIn: {
      kind: 'uno',
      title: 'اونو!',
      kanji: '王手',
      tone: 'amber',
    },
    shake: 'light',
    sound: 'uno',
  })
  return state
}

export function catchUnoPlayer(
  input: UnoGameState,
  catcherId: string,
  targetId: string,
): UnoGameState {
  if (catcherId === targetId) return input
  const state = cloneState(input)
  const catcher = state.players.find((p) => p.id === catcherId)
  const targetIdx = state.players.findIndex((p) => p.id === targetId)
  if (!catcher || catcher.eliminated || targetIdx === -1) return input
  const target = state.players[targetIdx]
  if (target.eliminated || !target.unoVulnerable || target.hand.length !== 1) {
    return input
  }

  const res = drawCardsSafely(state.drawPile, state.discardPile, 2, state.mode)
  state.drawPile = res.drawPile
  state.discardPile = res.discardPile
  target.hand.push(...res.drawn)
  target.unoVulnerable = false
  target.saidUno = false

  const ko = checkMercyElimination(state, targetIdx)
  if (!ko.gameEnded) {
    state.lastEvent = makeEvent(
      `${catcher.name} مچ ${target.name} را گرفت! (+۲)`,
      'crimson',
      {
        cutIn: {
          kind: 'catch',
          title: 'مچ‌گیری!',
          kanji: '看破',
          tone: 'crimson',
        },
        shake: 'heavy',
        sound: 'catch',
      },
    )
  }
  return state
}

export function skipDisconnectedUnoPlayer(input: UnoGameState): UnoGameState {
  if (input.pendingPhase === 'game-over') return input
  const state = cloneState(input)
  const current = state.players[state.turnIndex]
  if (!current) return input

  // Clear any pending modal/penalty cleanly and advance turn
  state.pendingDraw = 0
  state.pendingDrawValue = 0
  state.pendingPhase = 'playing'
  state.pendingActorId = null
  state.pendingCard = null
  state.drawnPlayableCardId = null
  state.turnIndex = getNextActiveIndex(
    state.players,
    state.turnIndex,
    state.direction,
    1,
  )
  state.lastEvent = makeEvent(`نوبت ${current.name} (آفلاین) رد شد`, 'amber')
  return state
}

export function toPublicState(state: UnoGameState): UnoPublicState {
  return {
    mode: state.mode,
    rules: { ...state.rules },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      onlineClientId: p.onlineClientId,
      isOnline: p.isOnline,
      handCount: p.hand.length,
      eliminated: p.eliminated,
      saidUno: p.saidUno,
      unoVulnerable: p.unoVulnerable,
      seatIndex: p.seatIndex,
    })),
    drawCount: state.drawPile.length,
    discardCount: state.discardPile.length,
    topCard: getTopCard(state),
    activeColor: state.activeColor,
    direction: state.direction,
    turnIndex: state.turnIndex,
    pendingDraw: state.pendingDraw,
    pendingDrawValue: state.pendingDrawValue,
    pendingPhase: state.pendingPhase,
    pendingActorId: state.pendingActorId,
    drawnPlayableCardId: state.drawnPlayableCardId,
    totalPlays: state.totalPlays,
    winner: state.winner,
    lastEvent: state.lastEvent,
  }
}

export function loadUnoConfig(): UnoConfig {
  if (typeof window === 'undefined') return DEFAULT_UNO_CONFIG
  try {
    const raw = window.localStorage.getItem(UNO_CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_UNO_CONFIG
    const parsed = JSON.parse(raw) as Partial<UnoConfig>
    const mode: UnoMode =
      parsed.mode === 'classic' ||
      parsed.mode === 'no-mercy' ||
      parsed.mode === 'jump-in'
        ? parsed.mode
        : DEFAULT_UNO_CONFIG.mode
    const count =
      parsed.playerCount === 2 ||
      parsed.playerCount === 3 ||
      parsed.playerCount === 4 ||
      parsed.playerCount === 5 ||
      parsed.playerCount === 6
        ? parsed.playerCount
        : DEFAULT_UNO_CONFIG.playerCount
    const names = Array.isArray(parsed.localNames)
      ? ([
          String(parsed.localNames[0] ?? 'بازیکن ۱').slice(0, 14),
          String(parsed.localNames[1] ?? 'بازیکن ۲').slice(0, 14),
          String(parsed.localNames[2] ?? 'بازیکن ۳').slice(0, 14),
          String(parsed.localNames[3] ?? 'بازیکن ۴').slice(0, 14),
          String(parsed.localNames[4] ?? 'بازیکن ۵').slice(0, 14),
          String(parsed.localNames[5] ?? 'بازیکن ۶').slice(0, 14),
        ] as [string, string, string, string, string, string])
      : ([...DEFAULT_UNO_CONFIG.localNames] as [
          string,
          string,
          string,
          string,
          string,
          string,
        ])
    const preset = UNO_MODE_PRESETS[mode]
    return {
      opponent:
        parsed.opponent === 'bot' ||
        parsed.opponent === 'local' ||
        parsed.opponent === 'online'
          ? parsed.opponent
          : DEFAULT_UNO_CONFIG.opponent,
      playerCount: count,
      difficulty:
        parsed.difficulty === 'normal' || parsed.difficulty === 'pro'
          ? parsed.difficulty
          : DEFAULT_UNO_CONFIG.difficulty,
      mode,
      rules: {
        stacking:
          typeof parsed.rules?.stacking === 'boolean'
            ? parsed.rules.stacking
            : preset.stacking,
        sevenZero:
          typeof parsed.rules?.sevenZero === 'boolean'
            ? parsed.rules.sevenZero
            : preset.sevenZero,
        drawUntilPlayable:
          typeof parsed.rules?.drawUntilPlayable === 'boolean'
            ? parsed.rules.drawUntilPlayable
            : preset.drawUntilPlayable,
      },
      localNames: names,
    }
  } catch {
    return DEFAULT_UNO_CONFIG
  }
}

export function saveUnoConfig(config: UnoConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(UNO_CONFIG_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage errors
  }
}
