import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Flame,
  Flag,
  MessageSquare,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { sound } from '../../utils/sound'
import type { VisualTheme } from '../../utils/theme'
import { AnimeCutIn, type AnimeCutInEvent } from '../chess/AnimeCutIn'
import { toPersianDigits } from '../chess/utils'
import {
  findBotJumpInCard,
  pickBestSwapTarget,
  pickBestUnoColor,
  pickBotUnoMove,
} from './ai'
import {
  type UnoActionRequest,
  type UnoBroadcastPayload,
  type UnoChannelHandle,
  type UnoOnlineSnapshot,
  type UnoPresenceMeta,
} from './online'
import {
  canJumpIn,
  canPlayCard,
  catchUnoPlayer,
  createInitialUnoState,
  createUnoPlayers,
  drawUnoCards,
  passUnoTurn,
  playUnoCard,
  resolveColorRoulette,
  resolveSwapTarget,
  resolveWildColor,
  shoutUno,
  skipDisconnectedUnoPlayer,
  toPublicState,
} from './rules'
import {
  MERCY_KO_LIMIT,
  UNO_COLOR_META,
  UNO_MODE_LABELS,
  UNO_QUICK_EMOTES,
  type UnoActionEvent,
  type UnoCard,
  type UnoColor,
  type UnoConfig,
  type UnoGameState,
  type UnoPublicState,
  type UnoRouletteReveal,
} from './types'
import { UnoCardBack, UnoCardView } from './UnoCard'
import {
  UnoColorPickerModal,
  UnoConfirmModal,
  UnoGameOverModal,
  UnoPrivacyOverlay,
  UnoRouletteRevealModal,
  UnoSwapTargetModal,
} from './UnoModals'

interface UnoGameProps {
  config: UnoConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  onlineMatch?: UnoOnlineSnapshot | null
  onlineChannel?: UnoChannelHandle | null
  muted: boolean
  onToggleMute: () => void
  onBackToHub: () => void
  onOpenSettings: () => void
}

function DirectionRingSvg({
  direction,
  activeColor,
}: {
  direction: 1 | -1
  activeColor: UnoColor
}) {
  const hex = UNO_COLOR_META[activeColor].hex
  return (
    <svg
      viewBox="0 0 220 220"
      aria-hidden="true"
      className={`pointer-events-none h-[230px] w-[230px] opacity-40 sm:h-[268px] sm:w-[268px] ${
        direction === 1 ? 'animate-uno-cw' : 'animate-uno-ccw'
      }`}
    >
      <circle
        cx="110"
        cy="110"
        r="96"
        fill="none"
        stroke={hex}
        strokeWidth="2.5"
        strokeDasharray="36 22"
      />
      {/* Directional arrowheads */}
      {direction === 1 ? (
        <>
          <polygon points="110,8 122,18 106,22" fill={hex} />
          <polygon points="110,212 98,202 114,198" fill={hex} />
        </>
      ) : (
        <>
          <polygon points="110,8 98,18 114,22" fill={hex} />
          <polygon points="110,212 122,202 106,198" fill={hex} />
        </>
      )}
    </svg>
  )
}

interface FloatingEmote {
  id: number
  playerId: string
  text: string
}

export function UnoGame({
  config,
  visualTheme,
  onToggleVisualTheme,
  onlineMatch = null,
  onlineChannel = null,
  muted,
  onToggleMute,
  onBackToHub,
  onOpenSettings,
}: UnoGameProps) {
  const isAnime = visualTheme === 'anime'
  const isOnlineMode = Boolean(onlineMatch && onlineChannel)
  const isOnlineHost = onlineMatch?.role === 'host'
  const isOnlineGuest = onlineMatch?.role === 'guest'
  const isLocalMode = !isOnlineMode && config.opponent === 'local'
  const isBotMode = !isOnlineMode && config.opponent === 'bot'

  // Authoritative state (only held on single-player, local 2-6P, or online Host)
  const [initialBundle] = useState(() => {
    if (onlineMatch) {
      return {
        auth: onlineMatch.authoritativeState ?? null,
        pub: onlineMatch.initialPublicState,
        hand: onlineMatch.initialMyHand,
      }
    }
    const ps = createUnoPlayers(config)
    const auth = createInitialUnoState(ps, config.mode, config.rules)
    return {
      auth,
      pub: toPublicState(auth),
      hand: auth.players[0].hand,
    }
  })

  const authStateRef = useRef<UnoGameState | null>(initialBundle.auth)
  const [publicState, setPublicState] = useState<UnoPublicState>(
    initialBundle.pub,
  )
  const [myHand, setMyHand] = useState<UnoCard[]>(initialBundle.hand)

  // Local Pass-and-Play privacy handoff
  const [privacyPlayerName, setPrivacyPlayerName] = useState<string | null>(
    null,
  )
  const [rouletteReveal, setRouletteReveal] =
    useState<UnoRouletteReveal | null>(null)
  const [confirmExit, setConfirmExit] = useState<boolean>(false)
  const [emoteMenuOpen, setEmoteMenuOpen] = useState<boolean>(false)
  const [emoteCooldown, setEmoteCooldown] = useState<boolean>(false)
  const [activeEmote, setActiveEmote] = useState<FloatingEmote | null>(null)

  const [shakeState, setShakeState] = useState<{
    key: number
    kind: 'light' | 'heavy'
  }>({ key: 0, kind: 'light' })
  const [cutInEvent, setCutInEvent] = useState<AnimeCutInEvent | null>(null)
  const [impactFlashKey, setImpactFlashKey] = useState<number>(0)

  const lastEventIdRef = useRef<number>(publicState.lastEvent?.id ?? -1)
  const runIdRef = useRef<number>(1)
  const cutInTimerRef = useRef<number | null>(null)
  const impactTimerRef = useRef<number | null>(null)
  const emoteTimerRef = useRef<number | null>(null)
  const botTimerRef = useRef<number | null>(null)
  const jumpTimerRef = useRef<number | null>(null)
  const catchTimerRef = useRef<number | null>(null)

  const activePlayer = publicState.players[publicState.turnIndex]
  const viewerPlayerId = isOnlineMode
    ? onlineMatch!.myPlayerId
    : isLocalMode
      ? activePlayer?.id ?? 'up-0'
      : 'up-0'
  const viewerPlayer =
    publicState.players.find((p) => p.id === viewerPlayerId) ??
    publicState.players[0]
  const isMyTurn =
    publicState.pendingPhase === 'playing' &&
    activePlayer?.id === viewerPlayerId &&
    !viewerPlayer?.eliminated

  const opponents = useMemo(
    () => publicState.players.filter((p) => p.id !== viewerPlayerId),
    [publicState.players, viewerPlayerId],
  )

  const playEventFeedback = useCallback(
    (ev: UnoActionEvent | null) => {
      if (!ev || ev.id === lastEventIdRef.current) return
      lastEventIdRef.current = ev.id

      switch (ev.sound) {
        case 'play':
          sound.playUnoCard()
          break
        case 'draw':
          sound.playUnoDraw()
          break
        case 'stack':
          sound.playUnoStack(4)
          break
        case 'reverse':
          sound.playUnoReverse()
          break
        case 'uno':
          sound.playUnoShout()
          break
        case 'catch':
          sound.playUnoCatch()
          break
        case 'swap':
          sound.playUnoSwap()
          break
        case 'ko':
          sound.playUnoKo()
          break
        case 'victory':
          sound.playCheckmate(true)
          break
      }

      if (ev.shake) {
        setShakeState((prev) => ({ key: prev.key + 1, kind: ev.shake! }))
      }

      if (isAnime && ev.cutIn) {
        if (cutInTimerRef.current !== null)
          window.clearTimeout(cutInTimerRef.current)
        if (impactTimerRef.current !== null)
          window.clearTimeout(impactTimerRef.current)
        const id = Date.now() + Math.random()
        setImpactFlashKey((k) => k + 1)
        setCutInEvent({
          id,
          title: ev.cutIn.title,
          kanji: ev.cutIn.kanji,
          tone: ev.cutIn.tone,
        })
        impactTimerRef.current = window.setTimeout(
          () => setImpactFlashKey(0),
          85,
        )
        cutInTimerRef.current = window.setTimeout(() => {
          setCutInEvent((prev) => (prev?.id === id ? null : prev))
        }, 680)
      }
    },
    [isAnime],
  )

  useEffect(() => {
    return () => {
      runIdRef.current += 1
      if (cutInTimerRef.current !== null)
        window.clearTimeout(cutInTimerRef.current)
      if (impactTimerRef.current !== null)
        window.clearTimeout(impactTimerRef.current)
      if (emoteTimerRef.current !== null)
        window.clearTimeout(emoteTimerRef.current)
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current)
      if (jumpTimerRef.current !== null)
        window.clearTimeout(jumpTimerRef.current)
      if (catchTimerRef.current !== null)
        window.clearTimeout(catchTimerRef.current)
    }
  }, [])

  const showFloatingEmote = useCallback((playerId: string, text: string) => {
    const id = Date.now() + Math.random()
    setActiveEmote({ id, playerId, text })
    if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current)
    emoteTimerRef.current = window.setTimeout(() => {
      setActiveEmote((prev) => (prev?.id === id ? null : prev))
    }, 2650)
  }, [])

  // Host commits authoritative state & broadcasts public + private hands
  const commitAuthoritativeState = useCallback(
    (
      nextState: UnoGameState,
      opts?: {
        rouletteReveal?: UnoRouletteReveal
        prevTurnIdx?: number
        isRematch?: boolean
      },
    ) => {
      authStateRef.current = nextState
      const pub = toPublicState(nextState)
      if (opts?.isRematch) {
        lastEventIdRef.current = pub.lastEvent?.id ?? -1
      } else {
        playEventFeedback(pub.lastEvent)
      }
      setPublicState(pub)

      if (opts?.rouletteReveal) {
        setRouletteReveal(opts.rouletteReveal)
      }

      if (isOnlineMode && onlineChannel && isOnlineHost) {
        setMyHand(nextState.players[0]?.hand ?? [])
        if (opts?.isRematch) {
          void onlineChannel.send({
            type: 'rematch_start',
            senderId: onlineChannel.clientId,
            publicState: pub,
          })
        } else {
          void onlineChannel.send({
            type: 'public_state',
            senderId: onlineChannel.clientId,
            state: pub,
            rouletteReveal: opts?.rouletteReveal,
          })
        }
        // Send each guest their private hand
        for (const p of nextState.players) {
          if (p.onlineClientId && p.onlineClientId !== onlineChannel.clientId) {
            void onlineChannel.send({
              type: 'hand_sync',
              senderId: onlineChannel.clientId,
              targetClientId: p.onlineClientId,
              playerId: p.id,
              hand: p.hand,
            })
          }
        }
      } else if (isLocalMode) {
        const currentTurnPlayer = nextState.players[nextState.turnIndex]
        setMyHand(currentTurnPlayer?.hand ?? [])
        if (
          !opts?.isRematch &&
          nextState.pendingPhase === 'playing' &&
          opts?.prevTurnIdx !== undefined &&
          opts.prevTurnIdx !== nextState.turnIndex
        ) {
          setPrivacyPlayerName(currentTurnPlayer?.name ?? '')
        }
      } else {
        setMyHand(nextState.players[0]?.hand ?? [])
      }
    },
    [isLocalMode, isOnlineHost, isOnlineMode, onlineChannel, playEventFeedback],
  )

  const applyAuthoritativeAction = useCallback(
    (playerId: string, action: UnoActionRequest) => {
      const curr = authStateRef.current
      if (!curr) return
      const prevTurnIdx = curr.turnIndex
      let next = curr
      let reveal: UnoRouletteReveal | undefined

      switch (action.kind) {
        case 'play_card':
          next = playUnoCard(curr, playerId, action.cardId, {
            isJumpIn: action.isJumpIn,
          })
          break
        case 'draw_card':
          next = drawUnoCards(curr, playerId)
          break
        case 'pass_turn':
          next = passUnoTurn(curr, playerId)
          break
        case 'choose_color':
          next = resolveWildColor(curr, playerId, action.color)
          break
        case 'choose_swap':
          next = resolveSwapTarget(curr, playerId, action.targetPlayerId)
          break
        case 'roulette_pick': {
          const res = resolveColorRoulette(curr, playerId, action.color)
          next = res.state
          reveal = res.reveal
          break
        }
        case 'uno_shout':
          next = shoutUno(curr, playerId)
          break
        case 'catch_uno':
          next = catchUnoPlayer(curr, playerId, action.targetPlayerId)
          break
      }

      if (next !== curr) {
        commitAuthoritativeState(next, { rouletteReveal: reveal, prevTurnIdx })
      }
    },
    [commitAuthoritativeState],
  )

  const dispatchAction = useCallback(
    (action: UnoActionRequest) => {
      if (isOnlineGuest && onlineChannel && onlineMatch) {
        void onlineChannel.send({
          type: 'action_request',
          senderId: onlineChannel.clientId,
          playerId: onlineMatch.myPlayerId,
          action,
        })
        return
      }
      applyAuthoritativeAction(viewerPlayerId, action)
    },
    [
      applyAuthoritativeAction,
      isOnlineGuest,
      onlineChannel,
      onlineMatch,
      viewerPlayerId,
    ],
  )

  // Attach Supabase Realtime handlers (App.tsx owns channel destroy on exit)
  useEffect(() => {
    if (!onlineChannel || !onlineMatch) return

    const syncPresence = (members: UnoPresenceMeta[]) => {
      const onlineSet = new Set(members.map((m) => m.clientId))
      onlineSet.add(onlineChannel.clientId)

      if (isOnlineHost && authStateRef.current) {
        authStateRef.current = {
          ...authStateRef.current,
          players: authStateRef.current.players.map((p) =>
            p.onlineClientId
              ? { ...p, isOnline: onlineSet.has(p.onlineClientId) }
              : p,
          ),
        }
      }

      setPublicState((prev) => ({
        ...prev,
        players: prev.players.map((p) =>
          p.onlineClientId
            ? { ...p, isOnline: onlineSet.has(p.onlineClientId) }
            : p,
        ),
      }))
    }

    onlineChannel.setHandlers({
      onPresenceSync: syncPresence,
      onMessage: (msg: UnoBroadcastPayload) => {
        if (msg.type === 'join_request') {
          if (isOnlineHost) {
            void onlineChannel.send({
              type: 'room_rejected',
              senderId: onlineChannel.clientId,
              targetId: msg.senderId,
              reason: 'in_progress',
            })
          }
          return
        }

        if (msg.type === 'action_request' && isOnlineHost) {
          applyAuthoritativeAction(msg.playerId, msg.action)
          return
        }

        if (msg.type === 'public_state' && !isOnlineHost) {
          playEventFeedback(msg.state.lastEvent)
          setPublicState(msg.state)
          if (msg.rouletteReveal) {
            setRouletteReveal(msg.rouletteReveal)
          }
          return
        }

        if (msg.type === 'hand_sync' && msg.targetClientId === onlineChannel.clientId) {
          setMyHand(msg.hand)
          return
        }

        if (msg.type === 'rematch_start' && !isOnlineHost) {
          runIdRef.current += 1
          lastEventIdRef.current = msg.publicState.lastEvent?.id ?? -1
          setPublicState(msg.publicState)
          setRouletteReveal(null)
          sound.playPing()
          return
        }

        if (msg.type === 'emote') {
          sound.playPing()
          showFloatingEmote(msg.playerId, msg.text)
        }
      },
    })

    syncPresence(onlineChannel.getPresenceMembers())

    return () => {
      onlineChannel.setHandlers({})
    }
  }, [
    applyAuthoritativeAction,
    isOnlineHost,
    onlineChannel,
    onlineMatch,
    playEventFeedback,
    showFloatingEmote,
  ])

  // Bot AI Turn Loop (strictly only in bot mode!)
  useEffect(() => {
    if (!isBotMode) return
    const state = authStateRef.current
    if (!state || state.pendingPhase === 'game-over') return

    const currentRun = runIdRef.current
    const pendingBotActor = state.pendingActorId
      ? state.players.find((p) => p.id === state.pendingActorId)
      : state.players[state.turnIndex]

    if (!pendingBotActor || !pendingBotActor.isBot || pendingBotActor.eliminated) {
      return
    }

    let cancelled = false
    const delay =
      state.pendingPhase === 'playing'
        ? 650 + Math.floor(Math.random() * 280)
        : 580

    botTimerRef.current = window.setTimeout(() => {
      if (cancelled || runIdRef.current !== currentRun) return
      const curr = authStateRef.current
      if (!curr || curr.pendingPhase === 'game-over') return

      if (curr.pendingPhase === 'choose-color') {
        const bot = curr.players.find((p) => p.id === curr.pendingActorId)
        if (!bot || !bot.isBot) return
        const color = pickBestUnoColor(bot.hand, config.difficulty)
        applyAuthoritativeAction(bot.id, { kind: 'choose_color', color })
        return
      }

      if (curr.pendingPhase === 'choose-swap') {
        const bot = curr.players.find((p) => p.id === curr.pendingActorId)
        if (!bot || !bot.isBot) return
        const targetId = pickBestSwapTarget(curr, bot.id, config.difficulty)
        if (targetId) {
          applyAuthoritativeAction(bot.id, {
            kind: 'choose_swap',
            targetPlayerId: targetId,
          })
        }
        return
      }

      if (curr.pendingPhase === 'roulette') {
        const bot = curr.players.find((p) => p.id === curr.pendingActorId)
        if (!bot || !bot.isBot) return
        const color = pickBestUnoColor(bot.hand, config.difficulty)
        applyAuthoritativeAction(bot.id, { kind: 'roulette_pick', color })
        return
      }

      // Normal active turn
      const bot = curr.players[curr.turnIndex]
      if (!bot || !bot.isBot) return
      const decision = pickBotUnoMove(curr, bot, config.difficulty)

      if (!decision.card) {
        applyAuthoritativeAction(bot.id, { kind: 'draw_card' })
        return
      }

      let working = curr
      if (decision.shouldShoutUno) {
        working = shoutUno(working, bot.id)
      }
      working = playUnoCard(working, bot.id, decision.card.id, {
        chosenColor: decision.chosenColor,
      })
      commitAuthoritativeState(working, { prevTurnIdx: curr.turnIndex })
    }, delay)

    return () => {
      cancelled = true
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current)
        botTimerRef.current = null
      }
    }
  }, [
    isBotMode,
    publicState.turnIndex,
    publicState.pendingPhase,
    publicState.pendingActorId,
    publicState.totalPlays,
    publicState.drawnPlayableCardId,
    config.difficulty,
    applyAuthoritativeAction,
    commitAuthoritativeState,
  ])

  // Bot Jump-In reaction (realistic 750..1100ms delay so humans can beat bots!)
  useEffect(() => {
    if (!isBotMode || publicState.mode !== 'jump-in') return
    if (publicState.pendingPhase !== 'playing' || publicState.pendingDraw > 0) {
      return
    }
    const curr = authStateRef.current
    if (!curr) return
    const jumper = curr.players.find(
      (p) =>
        p.isBot &&
        !p.eliminated &&
        p.id !== curr.players[curr.turnIndex]?.id &&
        findBotJumpInCard(curr, p) !== null,
    )
    if (!jumper) return

    const currentRun = runIdRef.current
    let cancelled = false
    jumpTimerRef.current = window.setTimeout(() => {
      if (cancelled || runIdRef.current !== currentRun) return
      const latest = authStateRef.current
      if (!latest) return
      const card = findBotJumpInCard(latest, jumper)
      if (!card) return
      applyAuthoritativeAction(jumper.id, {
        kind: 'play_card',
        cardId: card.id,
        isJumpIn: true,
      })
    }, 750 + Math.floor(Math.random() * 350))

    return () => {
      cancelled = true
      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current)
        jumpTimerRef.current = null
      }
    }
  }, [
    isBotMode,
    publicState.mode,
    publicState.pendingPhase,
    publicState.pendingDraw,
    publicState.topCard.id,
    publicState.totalPlays,
    applyAuthoritativeAction,
  ])

  // Bot catches forgetful human UNO after fair 2.0s grace window
  useEffect(() => {
    if (!isBotMode || publicState.pendingPhase !== 'playing') return
    const vulnerableHuman = publicState.players.find(
      (p) => !p.isBot && p.unoVulnerable && p.handCount === 1 && !p.eliminated,
    )
    if (!vulnerableHuman) return
    const catcher = publicState.players.find((p) => p.isBot && !p.eliminated)
    if (!catcher) return

    const currentRun = runIdRef.current
    let cancelled = false
    catchTimerRef.current = window.setTimeout(() => {
      if (cancelled || runIdRef.current !== currentRun) return
      applyAuthoritativeAction(catcher.id, {
        kind: 'catch_uno',
        targetPlayerId: vulnerableHuman.id,
      })
    }, 2050)

    return () => {
      cancelled = true
      if (catchTimerRef.current !== null) {
        window.clearTimeout(catchTimerRef.current)
        catchTimerRef.current = null
      }
    }
  }, [
    isBotMode,
    publicState.pendingPhase,
    publicState.players,
    applyAuthoritativeAction,
  ])

  const handleRematch = useCallback(() => {
    runIdRef.current += 1
    setConfirmExit(false)
    setRouletteReveal(null)
    setPrivacyPlayerName(null)
    if (isOnlineMode && isOnlineHost && authStateRef.current) {
      const freshPlayers = authStateRef.current.players.map((p) => ({
        ...p,
        hand: [],
        eliminated: false,
        saidUno: false,
        unoVulnerable: false,
      }))
      const fresh = createInitialUnoState(
        freshPlayers,
        publicState.mode,
        publicState.rules,
      )
      commitAuthoritativeState(fresh, { isRematch: true })
      return
    }
    const fresh = createInitialUnoState(
      createUnoPlayers(config),
      config.mode,
      config.rules,
    )
    commitAuthoritativeState(fresh, { isRematch: true })
  }, [
    commitAuthoritativeState,
    config,
    isOnlineHost,
    isOnlineMode,
    publicState.mode,
    publicState.rules,
  ])

  const handleCardPress = (card: UnoCard, isJump: boolean) => {
    if (publicState.pendingPhase !== 'playing' || rouletteReveal) return
    if (isJump) {
      dispatchAction({ kind: 'play_card', cardId: card.id, isJumpIn: true })
    } else if (isMyTurn) {
      dispatchAction({ kind: 'play_card', cardId: card.id })
    }
  }

  const handleSkipOffline = () => {
    if (!isOnlineHost || !authStateRef.current) return
    const next = skipDisconnectedUnoPlayer(authStateRef.current)
    commitAuthoritativeState(next)
  }

  const handleSendEmote = (emoteId: string, text: string) => {
    if (!isOnlineMode || !onlineChannel || !onlineMatch || emoteCooldown) return
    setEmoteMenuOpen(false)
    setEmoteCooldown(true)
    showFloatingEmote(onlineMatch.myPlayerId, text)
    sound.playPing()
    void onlineChannel.send({
      type: 'emote',
      senderId: onlineChannel.clientId,
      playerId: onlineMatch.myPlayerId,
      emoteId,
      text,
    })
    window.setTimeout(() => setEmoteCooldown(false), 2500)
  }

  // Evaluate playability of each card in my hand using a lightweight public-compatible view
  const checkCardPlayability = (card: UnoCard) => {
    if (publicState.pendingPhase !== 'playing' || viewerPlayer?.eliminated) {
      return { playable: false, jumpIn: false }
    }
    if (isMyTurn) {
      const pseudoState = {
        ...publicState,
        players: publicState.players.map((p) =>
          p.id === viewerPlayerId ? { ...p, hand: myHand } : { ...p, hand: [] },
        ),
        drawPile: [],
        discardPile: [publicState.topCard],
        pendingCard: null,
        eliminatedOrder: [],
      }
      if (canPlayCard(pseudoState, viewerPlayerId, card)) {
        return { playable: true, jumpIn: false }
      }
    } else if (publicState.mode === 'jump-in' && !isLocalMode) {
      const pseudoState = {
        ...publicState,
        players: publicState.players.map((p) =>
          p.id === viewerPlayerId ? { ...p, hand: myHand } : { ...p, hand: [] },
        ),
        drawPile: [],
        discardPile: [publicState.topCard],
        pendingCard: null,
        eliminatedOrder: [],
      }
      if (canJumpIn(pseudoState, viewerPlayerId, card)) {
        return { playable: false, jumpIn: true }
      }
    }
    return { playable: false, jumpIn: false }
  }

  const canShoutUno =
    !viewerPlayer?.eliminated &&
    !viewerPlayer?.saidUno &&
    (myHand.length === 2 || (myHand.length === 1 && viewerPlayer?.unoVulnerable))

  const catchTarget = opponents.find(
    (o) => !o.eliminated && o.unoVulnerable && o.handCount === 1,
  )

  const needsColorPick =
    publicState.pendingPhase === 'choose-color' &&
    publicState.pendingActorId === viewerPlayerId
  const needsSwapPick =
    publicState.pendingPhase === 'choose-swap' &&
    publicState.pendingActorId === viewerPlayerId
  const needsRoulettePick =
    publicState.pendingPhase === 'roulette' &&
    publicState.pendingActorId === viewerPlayerId

  const activeColorMeta = UNO_COLOR_META[publicState.activeColor]
  const handOverlapClass =
    myHand.length <= 5
      ? 'justify-center gap-1.5'
      : myHand.length <= 8
        ? 'justify-center -space-x-4 space-x-reverse'
        : 'justify-start -space-x-5 space-x-reverse px-2'

  const shakeClass =
    shakeState.key > 0
      ? shakeState.kind === 'heavy'
        ? 'animate-clash-shake'
        : 'animate-board-shake'
      : ''

  return (
    <div className="arena-bg flex h-[100dvh] w-full flex-col items-center overflow-hidden overflow-x-hidden select-none">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[480px] flex-col md:max-w-[680px]">
        {/* Top Bar */}
        <header className="pt-safe w-full shrink-0 border-b border-zinc-800/80 bg-[#09090B]/95 px-2.5 pb-1.5">
          <div className="flex min-h-[36px] w-full items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onBackToHub}
                aria-label="بازگشت به هاب"
                className="flex h-8 items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2 text-[11px] font-bold text-zinc-200 active:scale-95"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">هاب</span>
              </button>
              <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] px-2 py-1 text-[10px] font-bold text-zinc-300">
                <span>{UNO_MODE_LABELS[publicState.mode]}</span>
                {onlineMatch && (
                  <span
                    dir="ltr"
                    className="mr-0.5 border-r border-zinc-700 pr-1 font-mono text-[10px] text-emerald-400"
                  >
                    #{onlineMatch.roomCode}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleVisualTheme}
                aria-label="تغییر تم ظاهری"
                className={`flex h-8 w-8 items-center justify-center rounded-xl border active:scale-95 ${
                  isAnime
                    ? 'border-[#8B5CF6] bg-[#160F29] text-[#F43F5E]'
                    : 'border-zinc-800 bg-[#121216] text-zinc-400'
                }`}
              >
                <Flame className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'فعال کردن صدا' : 'قطع صدا'}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 active:scale-95"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-zinc-500" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  publicState.winner ? handleRematch() : setConfirmExit(true)
                }
                aria-label="شروع مجدد یا خروج"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 active:scale-95"
              >
                {publicState.winner ? (
                  <RotateCcw className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Flag className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Locked 100dvh Arena */}
        <main className="pb-safe relative flex min-h-0 w-full flex-1 flex-col justify-between gap-2 px-2.5 pt-2">
          {/* Opponents Row */}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5">
            {opponents.map((opp) => {
              const isTurn =
                publicState.pendingPhase !== 'game-over' &&
                activePlayer?.id === opp.id
              const dangerUno = opp.handCount === 1 && !opp.eliminated
              const dangerMercy =
                publicState.mode === 'no-mercy' &&
                opp.handCount >= MERCY_KO_LIMIT - 5 &&
                !opp.eliminated
              const hasEmote = activeEmote?.playerId === opp.id

              return (
                <div key={opp.id} className="relative">
                  {hasEmote && activeEmote && (
                    <div
                      key={activeEmote.id}
                      className="animate-emote-pop pointer-events-none absolute -bottom-7 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-emerald-400/60 bg-[#0D1A15] px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-100 shadow-lg"
                    >
                      {activeEmote.text}
                    </div>
                  )}

                  <div
                    className={`flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] transition-colors ${
                      opp.eliminated
                        ? 'border-zinc-800/60 bg-zinc-950/60 text-zinc-600 line-through opacity-55'
                        : isTurn
                          ? 'manga-panel-active border-emerald-500/80 bg-[#141A18] text-zinc-100'
                          : 'manga-panel border-zinc-800 bg-[#121216] text-zinc-200'
                    }`}
                  >
                    {isOnlineMode && !opp.eliminated && (
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          opp.isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                    )}
                    <span className="max-w-[74px] truncate font-bold">
                      {opp.name}
                    </span>
                    <span
                      className={`tabular-nums-fa rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black ${
                        opp.eliminated
                          ? 'bg-rose-950 text-rose-400'
                          : dangerUno || dangerMercy
                            ? 'animate-pulse bg-rose-500 text-white'
                            : 'bg-zinc-800 text-zinc-200'
                      }`}
                    >
                      {opp.eliminated
                        ? 'KO'
                        : toPersianDigits(opp.handCount)}
                    </span>
                    {opp.saidUno && opp.handCount === 1 && !opp.eliminated && (
                      <span className="rounded bg-amber-400 px-1 text-[9px] font-black text-zinc-950">
                        UNO
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Center Table Arena */}
          <div
            key={shakeState.key > 0 ? `uno-shake-${shakeState.key}` : 'uno-static'}
            className={`relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden ${shakeClass}`}
          >
            {/* Rotating Direction Ring */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <DirectionRingSvg
                direction={publicState.direction}
                activeColor={publicState.activeColor}
              />
            </div>

            {/* Draw & Discard Piles */}
            <div className="relative z-10 flex items-center justify-center gap-5 sm:gap-7">
              <div className="flex flex-col items-center gap-1">
                <UnoCardBack
                  size="lg"
                  visualTheme={visualTheme}
                  stackCount={
                    publicState.pendingDraw > 0
                      ? publicState.pendingDraw
                      : undefined
                  }
                  disabled={!isMyTurn || publicState.pendingPhase !== 'playing'}
                  onClick={() => dispatchAction({ kind: 'draw_card' })}
                />
                <span className="tabular-nums-fa text-[10px] font-bold text-zinc-400">
                  {publicState.pendingDraw > 0
                    ? `بکش +${toPersianDigits(publicState.pendingDraw)}`
                    : publicState.drawnPlayableCardId
                      ? 'پاس'
                      : `دسته (${toPersianDigits(publicState.drawCount)})`}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="relative">
                  <UnoCardView
                    key={publicState.topCard.id}
                    card={publicState.topCard}
                    size="lg"
                    visualTheme={visualTheme}
                    overrideColor={publicState.activeColor}
                    className="animate-uno-card-drop"
                  />
                  {publicState.pendingDraw > 0 && (
                    <span className="tabular-nums-fa animate-pulse absolute -right-2.5 -top-2.5 z-20 rounded-full border-2 border-white bg-rose-600 px-2 py-0.5 font-mono text-xs font-black text-white shadow-lg">
                      +{publicState.pendingDraw}
                    </span>
                  )}
                </div>
                <span
                  className={`flex items-center gap-1 text-[10px] font-extrabold ${activeColorMeta.text}`}
                >
                  <span
                    style={{ backgroundColor: activeColorMeta.hex }}
                    className="h-2.5 w-2.5 rounded-full border border-white/80"
                  />
                  رنگ: {activeColorMeta.label}
                </span>
              </div>
            </div>

            {/* Compact Status / Urgent Actions Strip */}
            <div className="relative z-20 mt-4 flex min-h-[34px] flex-wrap items-center justify-center gap-2 px-2">
              {canShoutUno && (
                <button
                  type="button"
                  onClick={() => dispatchAction({ kind: 'uno_shout' })}
                  className="manga-btn animate-pulse rounded-xl border-2 border-white bg-amber-400 px-4 py-1.5 text-xs font-black text-zinc-950 shadow-lg active:scale-95"
                >
                  UNO!
                </button>
              )}

              {catchTarget && (
                <button
                  type="button"
                  onClick={() =>
                    dispatchAction({
                      kind: 'catch_uno',
                      targetPlayerId: catchTarget.id,
                    })
                  }
                  className="animate-pulse rounded-xl border-2 border-white bg-rose-600 px-3.5 py-1.5 text-xs font-black text-white shadow-lg active:scale-95"
                >
                  مچ‌گیری {catchTarget.name}! (+۲)
                </button>
              )}

              {isMyTurn && publicState.drawnPlayableCardId && (
                <button
                  type="button"
                  onClick={() => dispatchAction({ kind: 'pass_turn' })}
                  className="rounded-xl border border-zinc-600 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 active:scale-95"
                >
                  رد نوبت
                </button>
              )}

              {isOnlineHost &&
                activePlayer &&
                !activePlayer.isOnline &&
                publicState.pendingPhase !== 'game-over' && (
                  <button
                    type="button"
                    onClick={handleSkipOffline}
                    className="flex items-center gap-1 rounded-xl border border-amber-500/60 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-200 active:scale-95"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    رد نوبت آفلاین
                  </button>
                )}

              {!canShoutUno && !catchTarget && publicState.lastEvent && (
                <div
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                    publicState.lastEvent.tone === 'crimson'
                      ? 'border-rose-500/45 bg-rose-500/12 text-rose-200'
                      : publicState.lastEvent.tone === 'violet'
                        ? 'border-violet-400/45 bg-violet-500/12 text-violet-200'
                        : publicState.lastEvent.tone === 'cyan'
                          ? 'border-cyan-400/45 bg-cyan-500/12 text-cyan-200'
                          : publicState.lastEvent.tone === 'amber'
                            ? 'border-amber-500/45 bg-amber-500/12 text-amber-200'
                            : 'border-zinc-800 bg-[#121216] text-zinc-300'
                  }`}
                >
                  {publicState.lastEvent.text}
                </div>
              )}
            </div>

            {/* Manga Impact Frame & Speed-Line Cut-In */}
            {isAnime && impactFlashKey > 0 && (
              <div
                key={`uno-impact-${impactFlashKey}`}
                aria-hidden="true"
                className="animate-impact-frame pointer-events-none absolute inset-0 z-50 bg-[#FAFAFA]/80 mix-blend-difference"
              />
            )}
            {isAnime && <AnimeCutIn event={cutInEvent} />}
          </div>

          {/* Player Hand Dock */}
          <div className="relative shrink-0 space-y-1.5">
            {/* My Emote Pill */}
            {activeEmote?.playerId === viewerPlayerId && activeEmote && (
              <div
                key={activeEmote.id}
                className="animate-emote-pop pointer-events-none absolute -top-9 right-2 z-40 rounded-full border border-emerald-400/60 bg-[#0D1A15] px-3 py-1 text-xs font-extrabold text-emerald-100 shadow-lg"
              >
                {activeEmote.text}
              </div>
            )}

            {/* Turn Header & Hand Counter */}
            <div className="flex items-center justify-between px-1 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isMyTurn ? 'bg-emerald-400' : 'bg-zinc-600'
                  }`}
                />
                <span className="font-extrabold text-zinc-100">
                  {viewerPlayer?.eliminated
                    ? 'شما حذف شدید (KO)'
                    : isMyTurn
                      ? publicState.pendingDraw > 0
                        ? `نوبت شما — جریمه +${toPersianDigits(
                            publicState.pendingDraw,
                          )}!`
                        : 'نوبت شما'
                      : `نوبت ${activePlayer?.name ?? ''}`}
                </span>
                {publicState.mode === 'no-mercy' &&
                  myHand.length >= MERCY_KO_LIMIT - 5 &&
                  !viewerPlayer?.eliminated && (
                    <span className="flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      خطر KO
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-2">
                {isOnlineMode && (
                  <div className="relative">
                    {emoteMenuOpen && (
                      <div className="animate-modal-enter absolute bottom-7 left-0 z-40 flex flex-wrap gap-1 rounded-2xl border border-zinc-700 bg-[#121216] p-2 shadow-2xl w-52">
                        {UNO_QUICK_EMOTES.map((em) => (
                          <button
                            key={em.id}
                            type="button"
                            disabled={emoteCooldown}
                            onClick={() => handleSendEmote(em.id, em.text)}
                            className="rounded-xl border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-100 hover:border-emerald-500/60 disabled:opacity-45"
                          >
                            {em.text}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={emoteCooldown}
                      onClick={() => setEmoteMenuOpen((o) => !o)}
                      className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] px-2 py-0.5 text-[10px] font-bold text-zinc-300 disabled:opacity-45"
                    >
                      <MessageSquare className="h-3 w-3 text-emerald-400" />
                      <span>کل‌کل</span>
                    </button>
                  </div>
                )}

                <span className="tabular-nums-fa font-bold text-zinc-400">
                  {toPersianDigits(myHand.length)} کارت
                </span>
              </div>
            </div>

            {/* Responsive Fan / Scrollable Hand */}
            <div
              className={`no-scrollbar flex min-h-[104px] items-end overflow-x-auto pb-1 pt-3 ${handOverlapClass}`}
            >
              {myHand.map((card) => {
                const { playable, jumpIn } = checkCardPlayability(card)
                const canTap = playable || jumpIn
                return (
                  <UnoCardView
                    key={card.id}
                    card={card}
                    size="md"
                    visualTheme={visualTheme}
                    playable={playable}
                    jumpIn={jumpIn}
                    dimmed={!canTap}
                    onClick={
                      canTap ? () => handleCardPress(card, jumpIn) : undefined
                    }
                  />
                )
              })}
              {myHand.length === 0 && !publicState.winner && (
                <div className="py-6 text-[11px] font-bold text-zinc-500">
                  {viewerPlayer?.eliminated ? 'از بازی حذف شدید' : ''}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Modals & Overlays */}
      {privacyPlayerName !== null && !publicState.winner && (
        <UnoPrivacyOverlay
          playerName={privacyPlayerName}
          onReveal={() => setPrivacyPlayerName(null)}
        />
      )}

      {needsColorPick && (
        <UnoColorPickerModal
          title="انتخاب رنگ"
          subtitle="رنگ بعدی بازی را مشخص کنید"
          onSelect={(color) => dispatchAction({ kind: 'choose_color', color })}
        />
      )}

      {needsRoulettePick && (
        <UnoColorPickerModal
          title="رولت رنگ!"
          subtitle="یک رنگ انتخاب کنید — تا پیدا شدن آن کارت می‌کشید"
          onSelect={(color) => dispatchAction({ kind: 'roulette_pick', color })}
        />
      )}

      {needsSwapPick && (
        <UnoSwapTargetModal
          targets={opponents.filter((o) => !o.eliminated)}
          onSelect={(targetPlayerId) =>
            dispatchAction({ kind: 'choose_swap', targetPlayerId })
          }
        />
      )}

      {rouletteReveal && (
        <UnoRouletteRevealModal
          reveal={rouletteReveal}
          visualTheme={visualTheme}
          onClose={() => setRouletteReveal(null)}
        />
      )}

      {confirmExit && (
        <UnoConfirmModal
          title="شروع مجدد یا خروج؟"
          description={
            isOnlineMode
              ? 'می‌خواهید از این اتاق آنلاین خارج شوید؟'
              : 'می‌توانید همین بازی را از نو شروع کنید.'
          }
          confirmLabel={isOnlineMode ? 'خروج' : 'شروع مجدد'}
          onConfirm={() => {
            if (isOnlineMode) onBackToHub()
            else handleRematch()
          }}
          onCancel={() => setConfirmExit(false)}
        />
      )}

      {publicState.winner && (
        <UnoGameOverModal
          info={publicState.winner}
          isOnlineGuest={isOnlineGuest}
          onRematch={handleRematch}
          onSettings={onOpenSettings}
        />
      )}
    </div>
  )
}
