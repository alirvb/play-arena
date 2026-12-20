import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import {
  ArrowRight,
  Ban,
  Box,
  Check,
  CloudFog,
  Cpu,
  Flag,
  Flame,
  Handshake,
  Lock,
  MessageSquare,
  RotateCcw,
  RotateCw,
  Shield,
  Undo2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { sound } from '../../utils/sound'
import type { VisualTheme } from '../../utils/theme'
import { pickAiCardAction, pickAiMove } from './ai'
import type { AiWorkerRequest, AiWorkerResponse } from './ai.worker'
import type { AnimeCutInEvent, AnimeCutInTone } from './AnimeCutIn'
import { ChessBoard } from './ChessBoard'
import {
  ConfirmActionModal,
  GameOverModal,
  PrivacyOverlay,
  PromotionModal,
} from './ChessModals'
import type {
  OnlineBroadcastPayload,
  OnlineChannelHandle,
  OnlineMatchSnapshot,
  OnlinePresenceMeta,
} from './online'
import { ChessPiece } from './pieces'
import {
  advanceTacticalAfterMove,
  applyCardEffect,
  createInitialTacticalState,
  getEffectiveLegalMoves,
  getFogVisibleSquares,
  getGameOverInfo,
  getValidCardTargets,
} from './rules'
import {
  DIFFICULTY_LABELS_FA,
  MODE_LABELS_FA,
  QUICK_EMOTES,
  TACTICAL_CARDS,
  type BoardViewMode,
  type ChessConfig,
  type ChessToast,
  type GameOverInfo,
  type LastMoveInfo,
  type PendingPromotion,
  type TacticalCardType,
  type TacticalState,
} from './types'
import {
  colorLabelFa,
  computeCapturedSummary,
  findKingSquare,
  formatClock,
  loadBoardViewMode,
  otherColor,
  saveBoardViewMode,
  toPersianDigits,
} from './utils'

interface ChessGameProps {
  config: ChessConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  onlineMatch?: OnlineMatchSnapshot | null
  onlineChannel?: OnlineChannelHandle | null
  muted: boolean
  onToggleMute: () => void
  onBackToHub: () => void
  onOpenSettings: () => void
}

function resolveHumanColor(
  config: ChessConfig,
  onlineMatch?: OnlineMatchSnapshot | null,
): Color {
  if (onlineMatch) return onlineMatch.myColor
  if (config.opponent === 'local') return 'w'
  if (config.playerColor === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b'
  }
  return config.playerColor
}

function getCardLabel(card: TacticalCardType): string {
  return TACTICAL_CARDS.find((c) => c.id === card)?.label ?? ''
}

function CardIcon({
  card,
  className,
}: {
  card: TacticalCardType
  className?: string
}) {
  if (card === 'shield') return <Shield className={className} />
  if (card === 'freeze') return <Lock className={className} />
  return <Ban className={className} />
}

interface FloatingEmote {
  id: number
  text: string
  side: Color
}

export function ChessGame({
  config,
  visualTheme,
  onToggleVisualTheme,
  onlineMatch = null,
  onlineChannel = null,
  muted,
  onToggleMute,
  onBackToHub,
  onOpenSettings,
}: ChessGameProps) {
  const isAnime = visualTheme === 'anime'
  const isOnlineMode = Boolean(onlineMatch && onlineChannel)
  const isBotMode = !isOnlineMode && config.opponent === 'bot'
  const isLocalMode = !isOnlineMode && config.opponent === 'local'
  const isTabletopMode = isLocalMode && config.tabletopMode
  const effectiveMode = onlineMatch ? onlineMatch.mode : config.mode
  const effectiveTimeControl = onlineMatch
    ? onlineMatch.timeControl
    : config.timeControl

  const chessRef = useRef<Chess>(
    onlineMatch ? new Chess(onlineMatch.fen) : new Chess(),
  )
  const matchIdRef = useRef<number>(1)
  const moveSeqRef = useRef<number>(onlineMatch?.lastMove ? 2 : 0)
  const clashTimerRef = useRef<number | null>(null)
  const cutInTimerRef = useRef<number | null>(null)
  const impactTimerRef = useRef<number | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const aiTimerRef = useRef<number | null>(null)
  const flipTimerRef = useRef<number | null>(null)
  const emoteTimersRef = useRef<Record<string, number>>({})
  const arenaRef = useRef<HTMLDivElement | null>(null)
  const presenceGraceRef = useRef<number | null>(null)
  const aiWorkerRef = useRef<Worker | null>(null)
  const aiRequestIdRef = useRef<number>(0)
  const historyFensRef = useRef<string[]>([
    onlineMatch ? onlineMatch.fen : new Chess().fen(),
  ])

  const [humanColor, setHumanColor] = useState<Color>(() =>
    resolveHumanColor(config, onlineMatch),
  )
  const [orientation, setOrientation] = useState<Color>(() => {
    if (onlineMatch) return onlineMatch.myColor
    if (isLocalMode) return 'w'
    return humanColor
  })
  const [viewMode, setViewMode] = useState<BoardViewMode>(() =>
    loadBoardViewMode(),
  )
  const [boardPx, setBoardPx] = useState<number>(320)

  const [fen, setFen] = useState<string>(() =>
    onlineMatch ? onlineMatch.fen : new Chess().fen(),
  )
  const [historyLen, setHistoryLen] = useState<number>(() => {
    if (!onlineMatch) return 0
    if (typeof onlineMatch.historyLen === 'number') {
      return onlineMatch.historyLen
    }
    const turnInFen = new Chess(onlineMatch.fen).turn()
    return turnInFen === 'b'
      ? Math.max(0, onlineMatch.moveCount * 2 - 1)
      : onlineMatch.moveCount * 2
  })
  const boardChess = useMemo(() => new Chess(fen), [fen])

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null)
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(() =>
    onlineMatch?.lastMove ? { ...onlineMatch.lastMove, id: 1 } : null,
  )
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null)
  const [tactical, setTactical] = useState<TacticalState>(() =>
    onlineMatch ? onlineMatch.tactical : createInitialTacticalState(),
  )
  const [activeCard, setActiveCard] = useState<TacticalCardType | null>(null)
  const [gameOver, setGameOver] = useState<GameOverInfo | null>(null)
  const [aiThinking, setAiThinking] = useState<boolean>(false)
  const [privacyTurn, setPrivacyTurn] = useState<Color | null>(null)
  const [shakeState, setShakeState] = useState<{
    key: number
    kind: 'card' | 'clash'
  }>({ key: 0, kind: 'card' })
  const [clashVfx, setClashVfx] = useState<{
    key: number
    square: Square
  } | null>(null)
  const [cutInEvent, setCutInEvent] = useState<AnimeCutInEvent | null>(null)
  const [impactFlashKey, setImpactFlashKey] = useState<number>(0)
  const [toast, setToast] = useState<ChessToast | null>(null)
  const [confirmMode, setConfirmMode] = useState<'resign' | 'restart' | null>(
    null,
  )

  // Online-specific state
  const [opponentOnline, setOpponentOnline] = useState<boolean>(true)
  const [drawOfferState, setDrawOfferState] = useState<
    'idle' | 'sent' | 'received'
  >('idle')
  const [rematchState, setRematchState] = useState<
    'idle' | 'sent' | 'received'
  >('idle')
  const [emoteMenuOpen, setEmoteMenuOpen] = useState<boolean>(false)
  const [emoteCooldown, setEmoteCooldown] = useState<boolean>(false)
  const [activeEmotes, setActiveEmotes] = useState<
    Partial<Record<Color, FloatingEmote>>
  >({})

  const [clockStarted, setClockStarted] = useState<boolean>(
    onlineMatch?.clockStarted ?? false,
  )
  const initialClocks = onlineMatch
    ? onlineMatch.clocksMs
    : {
        w: effectiveTimeControl * 1000,
        b: effectiveTimeControl * 1000,
      }
  const clocksRef = useRef<Record<Color, number>>(initialClocks)
  const [clocksMs, setClocksMs] = useState<Record<Color, number>>(initialClocks)

  // Mirror mutable values for stable online message listener
  const latestRef = useRef({
    tactical,
    lastMove,
    clockStarted,
    humanColor,
    gameOver,
    historyLen,
    rematchState,
  })
  useEffect(() => {
    latestRef.current = {
      tactical,
      lastMove,
      clockStarted,
      humanColor,
      gameOver,
      historyLen,
      rematchState,
    }
  }, [
    tactical,
    lastMove,
    clockStarted,
    humanColor,
    gameOver,
    historyLen,
    rematchState,
  ])

  const clearTimers = useCallback(() => {
    aiRequestIdRef.current += 1
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current)
      aiTimerRef.current = null
    }
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current)
      flipTimerRef.current = null
    }
    if (clashTimerRef.current !== null) {
      window.clearTimeout(clashTimerRef.current)
      clashTimerRef.current = null
    }
    if (cutInTimerRef.current !== null) {
      window.clearTimeout(cutInTimerRef.current)
      cutInTimerRef.current = null
    }
    if (impactTimerRef.current !== null) {
      window.clearTimeout(impactTimerRef.current)
      impactTimerRef.current = null
    }
    setCutInEvent(null)
    setImpactFlashKey(0)
  }, [])

  // Initialize dedicated Web Worker for non-blocking AI search (with clean cleanup)
  useEffect(() => {
    if (!isBotMode) return
    let worker: Worker | null = null
    try {
      worker = new Worker(new URL('./ai.worker.ts', import.meta.url), {
        type: 'module',
      })
      aiWorkerRef.current = worker
    } catch {
      aiWorkerRef.current = null
    }
    return () => {
      aiRequestIdRef.current += 1
      if (worker) {
        worker.terminate()
      }
      if (aiWorkerRef.current === worker) {
        aiWorkerRef.current = null
      }
    }
  }, [isBotMode])

  useEffect(() => {
    const emoteTimers = emoteTimersRef.current
    return () => {
      clearTimers()
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      if (presenceGraceRef.current !== null) {
        window.clearTimeout(presenceGraceRef.current)
      }
      for (const timer of Object.values(emoteTimers)) {
        window.clearTimeout(timer)
      }
    }
  }, [clearTimers])

  // Dynamic tight board sizing so strips hug board tightly inside 100dvh
  const hasCardBar = effectiveMode === 'cards'
  const hasHintBanner = effectiveMode === 'cards' && activeCard !== null
  const hasOnlineBar = isOnlineMode && !gameOver
  const hasDrawBanner = isOnlineMode && drawOfferState === 'received' && !gameOver
  const is3DActive = viewMode === '2.5d' && !isTabletopMode

  useEffect(() => {
    const el = arenaRef.current
    if (!el) return

    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      const styles = window.getComputedStyle(el)
      const padX =
        (parseFloat(styles.paddingLeft) || 0) +
        (parseFloat(styles.paddingRight) || 0)
      const padY =
        (parseFloat(styles.paddingTop) || 0) +
        (parseFloat(styles.paddingBottom) || 0)

      const stripsHeight = 48 + 48 // top + bottom player strips
      const cardBarHeight = hasCardBar ? 50 : 0
      const onlineBarHeight = hasOnlineBar ? 34 : 0
      const hintHeight = hasHintBanner ? 34 : 0
      const drawHeight = hasDrawBanner ? 38 : 0
      const slabExtra = is3DActive ? 12 : 0
      const verticalGaps =
        16 +
        (hasCardBar ? 6 : 0) +
        (hasOnlineBar ? 6 : 0) +
        (hasHintBanner ? 6 : 0) +
        (hasDrawBanner ? 6 : 0)

      const availW = rect.width - padX
      const availH =
        rect.height -
        padY -
        stripsHeight -
        cardBarHeight -
        onlineBarHeight -
        hintHeight -
        drawHeight -
        slabExtra -
        verticalGaps

      const raw = Math.floor(Math.min(availW, availH))
      const snapped = Math.max(192, Math.floor(raw / 8) * 8)
      setBoardPx(snapped)
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasCardBar, hasOnlineBar, hasHintBanner, hasDrawBanner, is3DActive])

  const showToast = useCallback(
    (text: string, tone: ChessToast['tone'] = 'emerald') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      const id = Date.now()
      setToast({ id, text, tone })
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev))
      }, 2400)
    },
    [],
  )

  const triggerShake = useCallback((kind: 'card' | 'clash') => {
    setShakeState((prev) => ({ key: prev.key + 1, kind }))
  }, [])

  const triggerClashVfx = useCallback((square: Square) => {
    if (clashTimerRef.current !== null) {
      window.clearTimeout(clashTimerRef.current)
    }
    const key = Date.now() + Math.random()
    setClashVfx({ key, square })
    clashTimerRef.current = window.setTimeout(() => {
      setClashVfx((prev) => (prev?.key === key ? null : prev))
    }, 420)
  }, [])

  const triggerAnimeDrama = useCallback(
    (title: string, kanji: string, tone: AnimeCutInTone) => {
      if (!isAnime) return
      if (cutInTimerRef.current !== null) {
        window.clearTimeout(cutInTimerRef.current)
      }
      if (impactTimerRef.current !== null) {
        window.clearTimeout(impactTimerRef.current)
      }
      const id = Date.now() + Math.random()
      setImpactFlashKey((k) => k + 1)
      setCutInEvent({ id, title, kanji, tone })
      impactTimerRef.current = window.setTimeout(() => {
        setImpactFlashKey(0)
      }, 85)
      cutInTimerRef.current = window.setTimeout(() => {
        setCutInEvent((prev) => (prev?.id === id ? null : prev))
      }, 680)
    },
    [isAnime],
  )

  const showEmoteOnSide = useCallback((side: Color, text: string) => {
    const id = Date.now() + Math.random()
    setActiveEmotes((prev) => ({ ...prev, [side]: { id, text, side } }))
    const prevTimer = emoteTimersRef.current[side]
    if (prevTimer) window.clearTimeout(prevTimer)
    emoteTimersRef.current[side] = window.setTimeout(() => {
      setActiveEmotes((prev) =>
        prev[side]?.id === id ? { ...prev, [side]: undefined } : prev,
      )
    }, 2650)
  }, [])

  const handleToggleViewMode = () => {
    if (isTabletopMode) return
    const next: BoardViewMode = viewMode === '2d' ? '2.5d' : '2d'
    setViewMode(next)
    saveBoardViewMode(next)
    sound.playSelect()
  }

  const turn = boardChess.turn()
  const fullMoveCount = Math.ceil(historyLen / 2)
  const botColor = otherColor(humanColor)
  const isPlayerTurn =
    !gameOver &&
    privacyTurn === null &&
    (isLocalMode || turn === humanColor)

  // Effective legal moves respecting Tactical Cards
  const effectiveLegalMoves = useMemo(() => {
    if (gameOver) return []
    return getEffectiveLegalMoves(boardChess, effectiveMode, tactical)
  }, [boardChess, effectiveMode, tactical, gameOver])

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || !isPlayerTurn || activeCard !== null) return []
    return effectiveLegalMoves.filter((m) => m.from === selectedSquare)
  }, [selectedSquare, effectiveLegalMoves, isPlayerTurn, activeCard])

  // Card targetable squares
  const validCardTargets = useMemo(() => {
    if (!activeCard || effectiveMode !== 'cards' || !isPlayerTurn) {
      return new Set<Square>()
    }
    return new Set<Square>(
      getValidCardTargets(boardChess, activeCard, turn, tactical),
    )
  }, [activeCard, boardChess, effectiveMode, isPlayerTurn, turn, tactical])

  // Check King square
  const checkKingSquare = useMemo(() => {
    if (boardChess.isCheck()) {
      return findKingSquare(boardChess, boardChess.turn())
    }
    return null
  }, [boardChess])

  // Fog of War visible squares (reveal whole board on Game Over)
  const visibleSquares = useMemo(() => {
    if (effectiveMode !== 'fog' || gameOver) return null
    const viewer = isLocalMode ? turn : humanColor
    return getFogVisibleSquares(boardChess, viewer)
  }, [boardChess, effectiveMode, isLocalMode, humanColor, turn, gameOver])

  // Captured pieces & material balance
  const capturedSummary = useMemo(() => {
    return computeCapturedSummary(boardChess)
  }, [boardChess])

  // Execute a validated chess.js move and handle VFX/audio/haptics/broadcast
  const commitMove = useCallback(
    (
      moveInput:
        | Move
        | {
            from: Square
            to: Square
            promotion?: Exclude<PieceSymbol, 'p' | 'k'>
          },
      currentTactical: TacticalState,
      options?: { isBotMove?: boolean; isRemoteMove?: boolean },
    ) => {
      const chess = chessRef.current
      const mover = chess.turn()
      const executed = chess.move(moveInput)
      if (!executed) return false

      const nextFen = chess.fen()
      const nextTactical =
        effectiveMode === 'cards'
          ? advanceTacticalAfterMove(currentTactical, mover)
          : currentTactical
      const isCapture = Boolean(
        executed.captured || executed.flags.includes('e'),
      )
      const isCastle: 'k' | 'q' | undefined = executed.flags.includes('k')
        ? 'k'
        : executed.flags.includes('q')
          ? 'q'
          : undefined

      moveSeqRef.current += 1
      const nextPlies = chess.history().length
      const nextTotalMoves = Math.ceil(nextPlies / 2)
      historyFensRef.current.push(nextFen)

      setFen(nextFen)
      setHistoryLen(nextPlies)
      setTactical(nextTactical)
      setLastMove({
        id: moveSeqRef.current,
        from: executed.from,
        to: executed.to,
        color: executed.color,
        captured: executed.captured,
        isCastle,
        isEnPassant: executed.flags.includes('e'),
      })
      setSelectedSquare(null)
      setPendingPromotion(null)
      setActiveCard(null)
      setClockStarted(true)
      setDrawOfferState('idle')

      // Broadcast move in online mode (include tactical state for strict card sync)
      if (isOnlineMode && onlineChannel && !options?.isRemoteMove) {
        void onlineChannel.send({
          type: 'move',
          senderId: onlineChannel.clientId,
          from: executed.from,
          to: executed.to,
          promotion: executed.promotion as
            | Exclude<PieceSymbol, 'p' | 'k'>
            | undefined,
          san: executed.san,
          fen: nextFen,
          clocksMs: { ...clocksRef.current },
          moveNumber: nextTotalMoves,
          tactical: effectiveMode === 'cards' ? nextTactical : undefined,
        })
      }

      // Check Fog visibility before firing capture VFX/sound so hidden captures never leak
      const viewerForFx = isLocalMode ? chess.turn() : humanColor
      const destVisibleForFx =
        effectiveMode !== 'fog' ||
        getFogVisibleSquares(chess, viewerForFx).has(executed.to) ||
        executed.color === viewerForFx

      if (isCapture && destVisibleForFx) {
        sound.playCapture()
        triggerShake('clash')
        triggerClashVfx(executed.to)
      } else {
        sound.playMove()
      }

      const endInfo = getGameOverInfo(chess, nextTotalMoves)
      if (endInfo) {
        setGameOver(endInfo)
        setAiThinking(false)
        setPrivacyTurn(null)
        if (endInfo.reason === 'checkmate') {
          triggerShake('clash')
          const victory =
            isBotMode || isOnlineMode ? endInfo.winner === humanColor : true
          triggerAnimeDrama(
            'کیش و مات!',
            '決着',
            victory ? 'violet' : 'crimson',
          )
          window.setTimeout(() => sound.playCheckmate(victory), 95)
        } else {
          window.setTimeout(() => sound.playDraw(), 95)
        }
        return true
      }

      if (chess.isCheck()) {
        window.setTimeout(() => sound.playCheck(), 75)
        triggerAnimeDrama('کیش!', '王手', 'crimson')
        if (effectiveMode !== 'fog') {
          showToast('کیش!', 'red')
        } else if (chess.turn() === humanColor || isLocalMode) {
          showToast(`شاه ${colorLabelFa(chess.turn())} در کیش است!`, 'red')
        }
      } else if (isCapture && executed.captured === 'q' && destVisibleForFx) {
        triggerAnimeDrama('شکار وزیر!', '撃破', 'crimson')
      }

      // Local 2P Fog privacy handoff or autoFlip (never in online or tabletop mode)
      if (isLocalMode && !options?.isBotMove && !isTabletopMode) {
        const nextTurn = chess.turn()
        if (effectiveMode === 'fog') {
          setPrivacyTurn(nextTurn)
        } else if (config.autoFlip) {
          flipTimerRef.current = window.setTimeout(() => {
            setOrientation(nextTurn)
          }, 260)
        }
      }

      return true
    },
    [
      config.autoFlip,
      effectiveMode,
      humanColor,
      isBotMode,
      isLocalMode,
      isOnlineMode,
      isTabletopMode,
      onlineChannel,
      showToast,
      triggerAnimeDrama,
      triggerClashVfx,
      triggerShake,
    ],
  )

  const applyFreshOnlineStart = useCallback(
    (myNewColor: Color, newFen: string, newTactical: TacticalState, newClocks: Record<Color, number>) => {
      matchIdRef.current += 1
      clearTimers()
      chessRef.current = new Chess(newFen)
      historyFensRef.current = [newFen]
      setHumanColor(myNewColor)
      setOrientation(myNewColor)
      setFen(newFen)
      setHistoryLen(0)
      setSelectedSquare(null)
      setLastMove(null)
      setClashVfx(null)
      setPendingPromotion(null)
      setTactical(newTactical)
      setActiveCard(null)
      setGameOver(null)
      setAiThinking(false)
      setPrivacyTurn(null)
      setConfirmMode(null)
      setDrawOfferState('idle')
      setRematchState('idle')
      setEmoteMenuOpen(false)
      setClockStarted(false)
      clocksRef.current = { ...newClocks }
      setClocksMs({ ...newClocks })
      setToast(null)
      sound.playPing()
    },
    [clearTimers],
  )

  // Local / Bot reset handler
  const resetMatch = useCallback(() => {
    matchIdRef.current += 1
    clearTimers()
    chessRef.current = new Chess()
    const freshFen = chessRef.current.fen()
    historyFensRef.current = [freshFen]
    const nextHuman = resolveHumanColor(config, null)
    setHumanColor(nextHuman)
    setOrientation(isLocalMode ? 'w' : nextHuman)
    setFen(freshFen)
    setHistoryLen(0)
    setSelectedSquare(null)
    setLastMove(null)
    setClashVfx(null)
    setPendingPromotion(null)
    setTactical(createInitialTacticalState())
    setActiveCard(null)
    setGameOver(null)
    setAiThinking(false)
    setPrivacyTurn(null)
    setConfirmMode(null)
    setClockStarted(false)
    const freshClocks = {
      w: effectiveTimeControl * 1000,
      b: effectiveTimeControl * 1000,
    }
    clocksRef.current = freshClocks
    setClocksMs(freshClocks)
    setToast(null)
  }, [clearTimers, config, effectiveTimeControl, isLocalMode])

  // Attach live Supabase Realtime handlers and clean up on unmount
  useEffect(() => {
    if (!onlineChannel || !onlineMatch) return

    const syncPresence = (members: OnlinePresenceMeta[]) => {
      const present = members.some(
        (m) => m.clientId === onlineMatch.opponentClientId,
      )
      if (present) {
        if (presenceGraceRef.current !== null) {
          window.clearTimeout(presenceGraceRef.current)
          presenceGraceRef.current = null
        }
        setOpponentOnline(true)
      } else {
        if (presenceGraceRef.current === null) {
          presenceGraceRef.current = window.setTimeout(() => {
            setOpponentOnline(false)
            presenceGraceRef.current = null
          }, 900)
        }
      }
    }

    onlineChannel.setHandlers({
      onPresenceSync: syncPresence,
      onStatusChange: (st) => {
        if (st === 'CLOSED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
          setOpponentOnline(false)
        }
      },
      onMessage: (msg: OnlineBroadcastPayload) => {
        const snap = latestRef.current

        if (msg.type === 'join_request') {
          if (msg.senderId !== onlineMatch.opponentClientId) {
            void onlineChannel.send({
              type: 'room_full',
              senderId: onlineChannel.clientId,
              targetId: msg.senderId,
            })
            return
          }
          // Host sends authoritative state for reconnect
          if (onlineMatch.role === 'host') {
            void onlineChannel.send({
              type: 'match_start',
              senderId: onlineChannel.clientId,
              targetId: msg.senderId,
              mode: onlineMatch.mode,
              timeControl: onlineMatch.timeControl,
              hostColor: snap.humanColor,
              guestColor: otherColor(snap.humanColor),
              hostName: onlineMatch.myName,
              guestName: onlineMatch.opponentName,
              hostClientId: onlineChannel.clientId,
              fen: chessRef.current.fen(),
              tactical: snap.tactical,
              clocksMs: { ...clocksRef.current },
              clockStarted: snap.clockStarted,
              lastMove: snap.lastMove
                ? {
                    from: snap.lastMove.from,
                    to: snap.lastMove.to,
                    color: snap.lastMove.color,
                    captured: snap.lastMove.captured,
                    isCastle: snap.lastMove.isCastle,
                    isEnPassant: snap.lastMove.isEnPassant,
                  }
                : null,
              moveCount: Math.ceil(snap.historyLen / 2),
              historyLen: snap.historyLen,
              isReconnect: true,
            })
          }
          return
        }

        if (msg.type === 'move') {
          // Apply authoritative clocks from sender
          clocksRef.current = { ...msg.clocksMs }
          setClocksMs({ ...msg.clocksMs })
          const ok = commitMove(
            {
              from: msg.from,
              to: msg.to,
              promotion: msg.promotion,
            },
            snap.tactical,
            { isRemoteMove: true },
          )
          if (msg.tactical) {
            setTactical(msg.tactical)
          }
          if (!ok && msg.fen) {
            // Fallback full FEN sync if out-of-step
            chessRef.current = new Chess(msg.fen)
            historyFensRef.current = [msg.fen]
            setFen(msg.fen)
            const t = chessRef.current.turn()
            setHistoryLen(
              t === 'b'
                ? Math.max(0, msg.moveNumber * 2 - 1)
                : msg.moveNumber * 2,
            )
          }
          return
        }

        if (msg.type === 'card_used') {
          setTactical(msg.tactical)
          sound.playCard()
          triggerShake('card')
          triggerAnimeDrama(
            `${getCardLabel(msg.card)}!`,
            '発動',
            msg.card === 'shield'
              ? 'cyan'
              : msg.card === 'freeze'
                ? 'crimson'
                : 'amber',
          )
          showToast(
            `حریف کارت «${getCardLabel(msg.card)}» را فعال کرد`,
            msg.card === 'shield'
              ? 'cyan'
              : msg.card === 'freeze'
                ? 'red'
                : 'amber',
          )
          return
        }

        if (msg.type === 'resign') {
          clearTimers()
          const winner = otherColor(msg.color)
          setGameOver({
            winner,
            reason: 'resign',
            reasonLabel: 'تسلیم حریف',
            totalMoves: Math.ceil(chessRef.current.history().length / 2),
          })
          sound.playCheckmate(winner === snap.humanColor)
          return
        }

        if (msg.type === 'timeout') {
          if (!snap.gameOver) {
            clearTimers()
            const winner = otherColor(msg.loserColor)
            setGameOver({
              winner,
              reason: 'timeout',
              reasonLabel: 'اتمام زمان',
              totalMoves: Math.ceil(chessRef.current.history().length / 2),
            })
            sound.playCheckmate(winner === snap.humanColor)
          }
          return
        }

        if (msg.type === 'draw_offer') {
          if (!snap.gameOver) {
            setDrawOfferState('received')
            sound.playPing()
            showToast('حریف پیشنهاد تساوی داده است', 'amber')
          }
          return
        }

        if (msg.type === 'draw_response') {
          if (msg.accepted) {
            clearTimers()
            setDrawOfferState('idle')
            setGameOver({
              winner: null,
              reason: 'draw',
              reasonLabel: 'تساوی توافقی',
              totalMoves: Math.ceil(chessRef.current.history().length / 2),
            })
            sound.playDraw()
          } else {
            setDrawOfferState('idle')
            showToast('حریف پیشنهاد تساوی را رد کرد', 'amber')
          }
          return
        }

        if (msg.type === 'rematch_request') {
          if (snap.rematchState === 'sent' && onlineMatch.role === 'host') {
            const myNewColor = otherColor(snap.humanColor)
            const oppNewColor = otherColor(myNewColor)
            const freshFen = new Chess().fen()
            const freshTactical = createInitialTacticalState()
            const freshClocks: Record<Color, number> = {
              w: onlineMatch.timeControl * 1000,
              b: onlineMatch.timeControl * 1000,
            }
            void onlineChannel.send({
              type: 'rematch_accept',
              senderId: onlineChannel.clientId,
              hostColor: myNewColor,
              guestColor: oppNewColor,
              fen: freshFen,
              tactical: freshTactical,
              clocksMs: freshClocks,
            })
            applyFreshOnlineStart(
              myNewColor,
              freshFen,
              freshTactical,
              freshClocks,
            )
            return
          }
          setRematchState('received')
          sound.playPing()
          return
        }

        if (msg.type === 'rematch_accept') {
          const myNewColor =
            onlineMatch.role === 'host' ? msg.hostColor : msg.guestColor
          applyFreshOnlineStart(
            myNewColor,
            msg.fen,
            msg.tactical,
            msg.clocksMs,
          )
          return
        }

        if (msg.type === 'emote') {
          sound.playPing()
          showEmoteOnSide(msg.fromColor, msg.text)
        }
      },
    })

    // Sync initial presence snapshot
    syncPresence(onlineChannel.getPresenceMembers())

    return () => {
      // Detach handlers only — App.tsx owns destroying the channel when leaving the match
      onlineChannel.setHandlers({})
    }
  }, [
    applyFreshOnlineStart,
    clearTimers,
    commitMove,
    onlineChannel,
    onlineMatch,
    showEmoteOnSide,
    showToast,
    triggerAnimeDrama,
    triggerShake,
  ])

  // Escape key cancels card targeting / emote menu / promotion modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingPromotion) setPendingPromotion(null)
        else if (activeCard) setActiveCard(null)
        else if (emoteMenuOpen) setEmoteMenuOpen(false)
        else if (confirmMode) setConfirmMode(null)
        else if (selectedSquare) setSelectedSquare(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pendingPromotion, activeCard, emoteMenuOpen, confirmMode, selectedSquare])

  // Chess Clock countdown (drift-free Date.now deltas)
  useEffect(() => {
    if (
      effectiveTimeControl === 0 ||
      !clockStarted ||
      gameOver !== null ||
      privacyTurn !== null
    ) {
      return
    }

    let lastTick = Date.now()
    const timer = window.setInterval(() => {
      const now = Date.now()
      const delta = now - lastTick
      lastTick = now
      const activeSide = chessRef.current.turn()
      const nextRemaining = Math.max(0, clocksRef.current[activeSide] - delta)
      const updated = {
        ...clocksRef.current,
        [activeSide]: nextRemaining,
      }
      clocksRef.current = updated
      setClocksMs(updated)

      if (nextRemaining <= 0) {
        window.clearInterval(timer)
        const winner = otherColor(activeSide)
        const totalMoves = Math.ceil(chessRef.current.history().length / 2)
        if (isOnlineMode && onlineChannel) {
          void onlineChannel.send({
            type: 'timeout',
            senderId: onlineChannel.clientId,
            loserColor: activeSide,
          })
        }
        setGameOver({
          winner,
          reason: 'timeout',
          reasonLabel: 'اتمام زمان',
          totalMoves,
        })
        setAiThinking(false)
        clearTimers()
        sound.playCheckmate(
          isBotMode || isOnlineMode ? winner === humanColor : true,
        )
      }
    }, 150)

    return () => window.clearInterval(timer)
  }, [
    clearTimers,
    clockStarted,
    effectiveTimeControl,
    fen,
    gameOver,
    humanColor,
    isBotMode,
    isOnlineMode,
    onlineChannel,
    privacyTurn,
  ])

  // Non-blocking AI turn loop powered by dedicated Web Worker (+ main-thread fallback)
  useEffect(() => {
    if (
      !isBotMode ||
      gameOver !== null ||
      pendingPromotion !== null ||
      chessRef.current.turn() !== botColor
    ) {
      return
    }

    const currentMatchId = matchIdRef.current
    const requestId = ++aiRequestIdRef.current
    const currentFen = chessRef.current.fen()
    const historyFens = [...historyFensRef.current]
    const wantCard = effectiveMode === 'cards' && !tactical.cardUsedThisTurn
    let cancelled = false

    setAiThinking(true)

    const isStale = () =>
      cancelled ||
      matchIdRef.current !== currentMatchId ||
      aiRequestIdRef.current !== requestId

    const applyMoveResult = (
      chosen: Move | null,
      workingTactical: TacticalState,
    ) => {
      if (isStale()) return
      setAiThinking(false)
      if (chosen) {
        commitMove(chosen, workingTactical, { isBotMove: true })
      }
    }

    const runFallbackSearch = (
      workingTactical: TacticalState,
      allowCard: boolean,
    ) => {
      if (isStale()) return
      const chess = new Chess(currentFen)
      if (allowCard && effectiveMode === 'cards' && !workingTactical.cardUsedThisTurn) {
        const cardChoice = pickAiCardAction(
          chess,
          workingTactical,
          config.difficulty,
          botColor,
        )
        if (cardChoice) {
          const updatedTactical = applyCardEffect(
            workingTactical,
            cardChoice.card,
            cardChoice.target,
            botColor,
          )
          setTactical(updatedTactical)
          sound.playCard()
          triggerShake('card')
          triggerAnimeDrama(
            `${getCardLabel(cardChoice.card)}!`,
            '発動',
            cardChoice.card === 'shield'
              ? 'cyan'
              : cardChoice.card === 'freeze'
                ? 'crimson'
                : 'amber',
          )
          showToast(
            `حریف کارت «${getCardLabel(cardChoice.card)}» را فعال کرد`,
            cardChoice.card === 'shield'
              ? 'cyan'
              : cardChoice.card === 'freeze'
                ? 'red'
                : 'amber',
          )
          aiTimerRef.current = window.setTimeout(() => {
            if (isStale()) return
            const chosen = pickAiMove(
              currentFen,
              config.difficulty,
              effectiveMode,
              updatedTactical,
              { historyFens },
            )
            applyMoveResult(chosen, updatedTactical)
          }, 520)
          return
        }
      }

      const chosen = pickAiMove(
        currentFen,
        config.difficulty,
        effectiveMode,
        workingTactical,
        { historyFens },
      )
      applyMoveResult(chosen, workingTactical)
    }

    const thinkDelay = config.difficulty === 'easy' ? 240 : 220
    aiTimerRef.current = window.setTimeout(() => {
      if (isStale()) return

      const worker = aiWorkerRef.current
      if (!worker) {
        runFallbackSearch(tactical, wantCard)
        return
      }

      const dispatchWorker = (
        action: 'move' | 'card_and_move',
        workingTactical: TacticalState,
      ) => {
        const reqPayload: AiWorkerRequest = {
          requestId,
          action,
          fen: currentFen,
          difficulty: config.difficulty,
          mode: effectiveMode,
          tactical: workingTactical,
          botColor,
          historyFens,
        }

        worker.onmessage = (ev: MessageEvent<AiWorkerResponse>) => {
          const resp = ev.data
          if (resp.requestId !== requestId || isStale()) return

          if (resp.cardDecision) {
            const updatedTactical = applyCardEffect(
              workingTactical,
              resp.cardDecision.card,
              resp.cardDecision.target,
              botColor,
            )
            setTactical(updatedTactical)
            sound.playCard()
            triggerShake('card')
            triggerAnimeDrama(
              `${getCardLabel(resp.cardDecision.card)}!`,
              '発動',
              resp.cardDecision.card === 'shield'
                ? 'cyan'
                : resp.cardDecision.card === 'freeze'
                  ? 'crimson'
                  : 'amber',
            )
            showToast(
              `حریف کارت «${getCardLabel(resp.cardDecision.card)}» را فعال کرد`,
              resp.cardDecision.card === 'shield'
                ? 'cyan'
                : resp.cardDecision.card === 'freeze'
                  ? 'red'
                  : 'amber',
            )
            aiTimerRef.current = window.setTimeout(() => {
              if (isStale()) return
              dispatchWorker('move', updatedTactical)
            }, 520)
            return
          }

          applyMoveResult(resp.move, workingTactical)
        }

        worker.onerror = () => {
          if (isStale()) return
          runFallbackSearch(workingTactical, false)
        }

        worker.postMessage(reqPayload)
      }

      dispatchWorker(wantCard ? 'card_and_move' : 'move', tactical)
    }, thinkDelay)

    return () => {
      cancelled = true
      if (aiRequestIdRef.current === requestId) {
        aiRequestIdRef.current += 1
      }
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current)
        aiTimerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botColor, config.difficulty, effectiveMode, fen, gameOver, isBotMode, pendingPromotion])

  // Handle pressing a square on the board
  const handleSquarePress = useCallback(
    (square: Square) => {
      if (!isPlayerTurn || aiThinking || gameOver || pendingPromotion) return

      const chess = chessRef.current

      // 1. Tactical Card Targeting mode
      if (activeCard !== null && effectiveMode === 'cards') {
        if (validCardTargets.has(square)) {
          const updated = applyCardEffect(tactical, activeCard, square, turn)
          setTactical(updated)
          setActiveCard(null)
          setSelectedSquare(null)
          sound.playCard()
          triggerShake('card')
          triggerAnimeDrama(
            `${getCardLabel(activeCard)}!`,
            '発動',
            activeCard === 'shield'
              ? 'cyan'
              : activeCard === 'freeze'
                ? 'crimson'
                : 'amber',
          )
          showToast(
            `کارت «${getCardLabel(activeCard)}» روی ${square.toUpperCase()} فعال شد`,
            activeCard === 'shield'
              ? 'cyan'
              : activeCard === 'freeze'
                ? 'red'
                : 'amber',
          )
          if (isOnlineMode && onlineChannel) {
            void onlineChannel.send({
              type: 'card_used',
              senderId: onlineChannel.clientId,
              card: activeCard,
              target: square,
              tactical: updated,
            })
          }
        } else {
          setActiveCard(null)
          showToast('هدف نامعتبر — کارت لغو شد', 'amber')
        }
        return
      }

      // 2. Move execution if a piece is already selected
      if (selectedSquare) {
        if (selectedSquare === square) {
          setSelectedSquare(null)
          return
        }

        const candidateMoves = effectiveLegalMoves.filter(
          (m) => m.from === selectedSquare && m.to === square,
        )

        if (candidateMoves.length > 0) {
          const isPromo = candidateMoves.some((m) => Boolean(m.promotion))
          if (isPromo) {
            sound.playSelect()
            setPendingPromotion({
              from: selectedSquare,
              to: square,
              color: turn,
            })
            return
          }

          commitMove(candidateMoves[0], tactical)
          return
        }
      }

      // 3. Select a friendly piece
      const piece = chess.get(square)
      if (piece && piece.color === turn) {
        const pieceMoves = effectiveLegalMoves.filter((m) => m.from === square)
        if (
          effectiveMode === 'cards' &&
          pieceMoves.length === 0 &&
          tactical.freezes.some(
            (f) => f.square === square && f.targetColor === turn,
          )
        ) {
          showToast('این مهره قفل شده و در این نوبت حرکت نمی‌کند', 'red')
          return
        }
        setSelectedSquare(square)
        sound.playSelect()
      } else {
        setSelectedSquare(null)
      }
    },
    [
      activeCard,
      aiThinking,
      commitMove,
      effectiveLegalMoves,
      effectiveMode,
      gameOver,
      isOnlineMode,
      isPlayerTurn,
      onlineChannel,
      pendingPromotion,
      selectedSquare,
      showToast,
      tactical,
      triggerAnimeDrama,
      triggerShake,
      turn,
      validCardTargets,
    ],
  )

  const handleToggleCard = (card: TacticalCardType) => {
    if (!isPlayerTurn || aiThinking || gameOver) return
    if (tactical.cardUsedThisTurn || !tactical.inventory[turn][card]) return

    if (activeCard === card) {
      setActiveCard(null)
      return
    }

    const targets = getValidCardTargets(boardChess, card, turn, tactical)
    if (targets.length === 0) {
      showToast('هدف معتبری برای این کارت وجود ندارد', 'amber')
      return
    }

    setSelectedSquare(null)
    setActiveCard(card)
    sound.playSelect()
  }

  const handlePromotionPick = (piece: Exclude<PieceSymbol, 'p' | 'k'>) => {
    if (!pendingPromotion) return
    commitMove(
      {
        from: pendingPromotion.from,
        to: pendingPromotion.to,
        promotion: piece,
      },
      tactical,
    )
  }

  const canUndo =
    !isOnlineMode &&
    effectiveMode === 'classic' &&
    !aiThinking &&
    !gameOver &&
    !pendingPromotion &&
    privacyTurn === null &&
    (isBotMode
      ? turn === humanColor && historyLen >= 2
      : historyLen >= 1)

  const handleUndo = () => {
    if (!canUndo) return
    aiRequestIdRef.current += 1
    const chess = chessRef.current
    const pliesToUndo = isBotMode ? 2 : 1
    for (let i = 0; i < pliesToUndo; i++) {
      chess.undo()
      if (historyFensRef.current.length > 1) {
        historyFensRef.current.pop()
      }
    }
    const hist = chess.history({ verbose: true })
    const prev = hist[hist.length - 1]
    moveSeqRef.current += 1
    setFen(chess.fen())
    setHistoryLen(hist.length)
    setLastMove(
      prev
        ? {
            id: moveSeqRef.current,
            from: prev.from,
            to: prev.to,
            color: prev.color,
            captured: prev.captured,
          }
        : null,
    )
    setSelectedSquare(null)
    setActiveCard(null)
    setClashVfx(null)
    if (hist.length === 0) {
      setClockStarted(false)
      const freshClocks = {
        w: effectiveTimeControl * 1000,
        b: effectiveTimeControl * 1000,
      }
      clocksRef.current = freshClocks
      setClocksMs(freshClocks)
    } else if (isLocalMode && config.autoFlip && !isTabletopMode) {
      setOrientation(chess.turn())
    }
    sound.playSelect()
  }

  const handleResignConfirm = () => {
    setConfirmMode(null)
    clearTimers()
    const loser = isLocalMode ? turn : humanColor
    const winner = otherColor(loser)
    setAiThinking(false)
    setGameOver({
      winner,
      reason: 'resign',
      reasonLabel: 'تسلیم',
      totalMoves: fullMoveCount,
    })
    if (isOnlineMode && onlineChannel) {
      void onlineChannel.send({
        type: 'resign',
        senderId: onlineChannel.clientId,
        color: loser,
      })
    }
    sound.playCheckmate(isLocalMode)
  }

  const handleOfferDraw = () => {
    if (!isOnlineMode || !onlineChannel || gameOver || drawOfferState !== 'idle') {
      return
    }
    setDrawOfferState('sent')
    void onlineChannel.send({
      type: 'draw_offer',
      senderId: onlineChannel.clientId,
      fromColor: humanColor,
    })
    sound.playSelect()
    showToast('پیشنهاد تساوی ارسال شد', 'amber')
  }

  const handleDrawResponse = (accepted: boolean) => {
    if (!isOnlineMode || !onlineChannel) return
    setDrawOfferState('idle')
    void onlineChannel.send({
      type: 'draw_response',
      senderId: onlineChannel.clientId,
      accepted,
    })
    if (accepted) {
      clearTimers()
      setGameOver({
        winner: null,
        reason: 'draw',
        reasonLabel: 'تساوی توافقی',
        totalMoves: fullMoveCount,
      })
      sound.playDraw()
    }
  }

  const handleRequestRematch = () => {
    if (!isOnlineMode || !onlineChannel) {
      resetMatch()
      return
    }
    setRematchState('sent')
    void onlineChannel.send({
      type: 'rematch_request',
      senderId: onlineChannel.clientId,
      fromColor: humanColor,
    })
    sound.playSelect()
  }

  const handleAcceptRematch = () => {
    if (!isOnlineMode || !onlineChannel || !onlineMatch) return
    // Swap colors for rematch
    const myNewColor = otherColor(humanColor)
    const oppNewColor = otherColor(myNewColor)
    const hostColor = onlineMatch.role === 'host' ? myNewColor : oppNewColor
    const guestColor = onlineMatch.role === 'host' ? oppNewColor : myNewColor
    const freshFen = new Chess().fen()
    const freshTactical = createInitialTacticalState()
    const freshClocks: Record<Color, number> = {
      w: effectiveTimeControl * 1000,
      b: effectiveTimeControl * 1000,
    }

    void onlineChannel.send({
      type: 'rematch_accept',
      senderId: onlineChannel.clientId,
      hostColor,
      guestColor,
      fen: freshFen,
      tactical: freshTactical,
      clocksMs: freshClocks,
    })

    applyFreshOnlineStart(myNewColor, freshFen, freshTactical, freshClocks)
  }

  const handleSendEmote = (emoteId: string, text: string) => {
    if (!isOnlineMode || !onlineChannel || emoteCooldown) return
    setEmoteMenuOpen(false)
    setEmoteCooldown(true)
    showEmoteOnSide(humanColor, text)
    sound.playPing()
    void onlineChannel.send({
      type: 'emote',
      senderId: onlineChannel.clientId,
      emoteId,
      text,
      fromColor: humanColor,
    })
    window.setTimeout(() => setEmoteCooldown(false), 2500)
  }

  const handlePrivacyReveal = () => {
    const next = privacyTurn
    setPrivacyTurn(null)
    if (next && config.autoFlip && !isTabletopMode) {
      setOrientation(next)
    }
  }

  // Player strip helper values
  const topColor = otherColor(orientation)
  const bottomColor = orientation

  const renderPlayerStrip = (sideColor: Color, position: 'top' | 'bottom') => {
    const isSideBot = isBotMode && sideColor === botColor
    const isSideOpponent = isOnlineMode && sideColor !== humanColor
    const isActiveTurn = !gameOver && turn === sideColor && privacyTurn === null
    const captured =
      sideColor === 'w'
        ? capturedSummary.capturedByWhite
        : capturedSummary.capturedByBlack
    const advantage =
      sideColor === 'w'
        ? capturedSummary.whiteAdvantage
        : capturedSummary.blackAdvantage
    const enemyColor = otherColor(sideColor)
    const remainingMs = clocksMs[sideColor]
    const lowTime = effectiveTimeControl > 0 && remainingMs < 30_000
    const criticalTime = effectiveTimeControl > 0 && remainingMs < 10_000
    const rotateStrip = isTabletopMode && position === 'top'
    const activeEmote = activeEmotes[sideColor]

    const name = isOnlineMode && onlineMatch
      ? sideColor === humanColor
        ? `${onlineMatch.myName} (شما)`
        : onlineMatch.opponentName
      : isSideBot
        ? `هوش مصنوعی (${DIFFICULTY_LABELS_FA[config.difficulty]})`
        : isBotMode
          ? `شما (${colorLabelFa(sideColor)})`
          : `بازیکن ${colorLabelFa(sideColor)}`

    return (
      <div className="relative shrink-0">
        {/* Floating Quick Emote Pill */}
        {activeEmote && (
          <div
            key={activeEmote.id}
            className={`animate-emote-pop pointer-events-none absolute z-30 ${
              position === 'top' ? '-bottom-8 left-3' : '-top-8 right-3'
            }`}
          >
            <div className="rounded-full border border-emerald-400/50 bg-[#0D1A15] px-3 py-1 text-xs font-extrabold text-emerald-100 shadow-lg">
              {activeEmote.text}
            </div>
          </div>
        )}

        <div
          className={`flex h-12 w-full items-center justify-between gap-2 rounded-xl border px-2.5 transition-colors ${
            isActiveTurn
              ? 'manga-panel-active border-emerald-500/55 bg-[#141918]'
              : 'manga-panel border-zinc-800/80 bg-[#121216]'
          } ${rotateStrip ? 'rotate-180' : ''}`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {/* Avatar */}
            <div
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                sideColor === 'w'
                  ? 'border-zinc-600 bg-zinc-200/10'
                  : 'border-zinc-700 bg-zinc-900'
              }`}
            >
              {isSideBot ? (
                <Cpu className="h-4 w-4 text-emerald-400" />
              ) : (
                <User className="h-4 w-4 text-zinc-200" />
              )}
              <span
                className={`absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 rounded-full border border-zinc-950 ${
                  sideColor === 'w' ? 'bg-zinc-100' : 'bg-zinc-700'
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-bold text-zinc-100">
                  {name}
                </span>
                {isSideOpponent && (
                  <span
                    title={
                      opponentOnline ? 'آنلاین' : 'ارتباط حریف قطع شد...'
                    }
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${
                      opponentOnline
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        opponentOnline ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {opponentOnline ? 'آنلاین' : 'ارتباط قطع'}
                    </span>
                  </span>
                )}
                {isSideBot && aiThinking && (
                  <span className="shrink-0 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                    در حال فکر...
                  </span>
                )}
                {!isSideBot && !isSideOpponent && isActiveTurn && !aiThinking && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                )}
              </div>

              {/* Captured strip + material advantage */}
              <div className="flex h-4 items-center gap-1 overflow-hidden">
                {captured.length > 0 ? (
                  <div className="flex items-center -space-x-1 space-x-reverse">
                    {captured.slice(0, 12).map((p, idx) => (
                      <span
                        key={`${p}-${idx}`}
                        className="inline-flex h-3.5 w-3.5 items-center justify-center"
                      >
                        <ChessPiece type={p} color={enemyColor} />
                      </span>
                    ))}
                    {captured.length > 12 && (
                      <span className="pr-1 text-[9px] text-zinc-400">
                        +{toPersianDigits(captured.length - 12)}
                      </span>
                    )}
                  </div>
                ) : null}
                {advantage > 0 && (
                  <span className="tabular-nums-fa rounded bg-zinc-800 px-1 text-[10px] font-bold leading-4 text-emerald-300">
                    +{toPersianDigits(advantage)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Clock */}
          <div
            dir="ltr"
            className={`tabular-nums-fa flex h-8 min-w-[66px] shrink-0 items-center justify-center rounded-lg border px-2 font-mono text-xs font-extrabold ${
              effectiveTimeControl === 0
                ? 'border-zinc-800 bg-zinc-900/70 text-zinc-500'
                : criticalTime && isActiveTurn
                  ? 'border-red-500/80 bg-red-500/20 text-red-300'
                  : lowTime && isActiveTurn
                    ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                    : isActiveTurn
                      ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-900/90 text-zinc-400'
            }`}
          >
            {effectiveTimeControl === 0 ? '∞' : formatClock(remainingMs)}
          </div>
        </div>
      </div>
    )
  }

  // Whose cards are displayed in the tactical bar?
  const cardOwnerColor = isLocalMode ? turn : humanColor
  const canInteractWithCards =
    effectiveMode === 'cards' &&
    !gameOver &&
    !aiThinking &&
    privacyTurn === null &&
    (isLocalMode || turn === humanColor) &&
    !tactical.cardUsedThisTurn

  const activeCardDef = activeCard
    ? TACTICAL_CARDS.find((c) => c.id === activeCard) ?? null
    : null

  return (
    <div className="arena-bg flex h-[100dvh] w-full flex-col items-center overflow-hidden overflow-x-hidden select-none">
      {/* Unified Single Centered Column — top bar & board align edge-to-edge */}
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[460px] flex-col md:max-w-[540px] lg:max-w-[580px]">
        {/* Compact Top Bar — safely padded, edge-aligned with board */}
        <header className="pt-safe w-full shrink-0 border-b border-zinc-800/80 bg-[#09090B]/95 px-2.5 pb-1.5">
          <div className="flex min-h-[36px] w-full items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={onBackToHub}
              aria-label="بازگشت به هاب"
              className="flex h-8 items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2 text-[11px] font-bold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-95"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">هاب</span>
            </button>

            <div className="flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#121216] px-1.5 py-1 text-[10px] font-bold text-zinc-300">
              {effectiveMode === 'fog' && (
                <CloudFog className="h-3 w-3 shrink-0 text-zinc-400" />
              )}
              <span className="truncate">{MODE_LABELS_FA[effectiveMode]}</span>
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
            {/* 2D / 2.5D Toggle */}
            <button
              type="button"
              disabled={isTabletopMode}
              onClick={handleToggleViewMode}
              aria-label="تغییر نمای دو بعدی و دو و نیم بعدی"
              title={
                isTabletopMode
                  ? 'در حالت رومیزی نمای دوبعدی فعال است'
                  : 'تغییر نما 2D / 2.5D'
              }
              className={`flex h-8 items-center gap-1 rounded-xl border px-1.5 font-mono text-[10px] font-extrabold transition-colors active:scale-95 disabled:opacity-35 ${
                is3DActive
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-800 bg-[#121216] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>{is3DActive ? '2.5D' : '2D'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVisualTheme}
              aria-label="تغییر تم ظاهری"
              title={isAnime ? 'تم انیمه (تغییر به تاکتیکال)' : 'تم تاکتیکال (تغییر به انیمه)'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors active:scale-95 ${
                isAnime
                  ? 'border-[#8B5CF6] bg-[#160F29] text-[#F43F5E]'
                  : 'border-zinc-800 bg-[#121216] text-zinc-400 hover:border-zinc-700'
              }`}
            >
              <Flame className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'فعال کردن صدا' : 'قطع صدا'}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 active:scale-95"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-zinc-500" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>

            <button
              type="button"
              disabled={isTabletopMode}
              onClick={() => setOrientation((o) => otherColor(o))}
              aria-label="چرخاندن صفحه"
              title="چرخاندن صفحه"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 active:scale-95 disabled:opacity-35"
            >
              <RotateCw className="h-4 w-4" />
            </button>

            {!isOnlineMode && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                aria-label="بازگشت حرکت"
                title={
                  effectiveMode === 'classic'
                    ? 'بازگشت حرکت'
                    : 'بازگشت فقط در حالت کلاسیک فعال است'
                }
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 active:scale-95 disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                gameOver
                  ? handleRequestRematch()
                  : isOnlineMode || historyLen > 0
                    ? setConfirmMode('resign')
                    : setConfirmMode('restart')
              }
              aria-label={gameOver ? 'بازی مجدد' : 'تسلیم یا شروع مجدد'}
              title={gameOver ? 'بازی مجدد' : 'تسلیم / شروع مجدد'}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-red-500/50 hover:text-red-300 active:scale-95"
            >
              {gameOver ? (
                <RotateCcw className="h-4 w-4 text-emerald-400" />
              ) : (
                <Flag className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena Column — edge-aligned with top bar */}
      <main
        ref={arenaRef}
        className="pb-safe relative flex min-h-0 w-full flex-1 flex-col items-stretch justify-center gap-1.5 px-2.5 pt-1.5"
      >
        {/* Floating Tactical Toast */}
        {toast && (
          <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center px-4">
            <div
              key={toast.id}
              className={`animate-toast-enter rounded-full border px-3.5 py-1.5 text-[11px] font-bold shadow-lg ${
                toast.tone === 'cyan'
                  ? 'border-cyan-400/50 bg-[#0D1A1E] text-cyan-200'
                  : toast.tone === 'red'
                    ? 'border-red-500/50 bg-[#1E0F10] text-red-200'
                    : toast.tone === 'amber'
                      ? 'border-amber-500/50 bg-[#1C160C] text-amber-200'
                      : 'border-emerald-500/50 bg-[#0C1B15] text-emerald-200'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Opponent / Top Player Strip */}
        {renderPlayerStrip(topColor, 'top')}

        {/* Online Draw Offer Banner */}
        {hasDrawBanner && (
          <div className="flex h-9 shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-2.5 text-[11px]">
            <span className="truncate font-bold text-amber-200">
              حریف پیشنهاد تساوی داده است
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleDrawResponse(true)}
                className="flex items-center gap-0.5 rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-zinc-950"
              >
                <Check className="h-3 w-3" />
                قبول
              </button>
              <button
                type="button"
                onClick={() => handleDrawResponse(false)}
                className="flex items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-300"
              >
                <X className="h-3 w-3" />
                رد
              </button>
            </div>
          </div>
        )}

        {/* Tightly-sized Board */}
        <ChessBoard
          chess={boardChess}
          fen={fen}
          boardPx={boardPx}
          orientation={orientation}
          themeId={config.theme}
          visualTheme={visualTheme}
          mode={effectiveMode}
          viewMode={viewMode}
          tabletopMode={isTabletopMode}
          selectedSquare={selectedSquare}
          legalMovesForSelected={legalMovesForSelected}
          lastMove={lastMove}
          checkKingSquare={checkKingSquare}
          visibleSquares={visibleSquares}
          tactical={tactical}
          activeCard={activeCard}
          validCardTargets={validCardTargets}
          shakeState={shakeState}
          clashVfx={clashVfx}
          cutInEvent={cutInEvent}
          impactFlashKey={impactFlashKey}
          hideForPrivacy={privacyTurn !== null}
          interactive={isPlayerTurn && !aiThinking && !gameOver}
          onSquarePress={handleSquarePress}
        />

        {/* Active Card Targeting Hint Banner */}
        {effectiveMode === 'cards' && activeCardDef && (
          <div className="flex h-8 shrink-0 items-center justify-between gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[11px]">
            <span className="truncate font-semibold text-zinc-200">
              {activeCardDef.hint}
            </span>
            <button
              type="button"
              onClick={() => setActiveCard(null)}
              className="flex shrink-0 items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-zinc-300"
            >
              <X className="h-3 w-3" />
              لغو
            </button>
          </div>
        )}

        {/* Player / Bottom Strip */}
        {renderPlayerStrip(bottomColor, 'bottom')}

        {/* Online Quick Actions Strip (Emotes + Draw Offer) */}
        {hasOnlineBar && (
          <div className="relative flex h-8 shrink-0 items-center justify-between gap-2">
            {/* Emote Popover */}
            {emoteMenuOpen && (
              <div className="animate-modal-enter absolute bottom-10 right-0 z-40 flex flex-wrap gap-1.5 rounded-2xl border border-zinc-700 bg-[#121216] p-2 shadow-2xl">
                {QUICK_EMOTES.map((emote) => (
                  <button
                    key={emote.id}
                    type="button"
                    disabled={emoteCooldown}
                    onClick={() => handleSendEmote(emote.id, emote.text)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-zinc-100 transition-colors hover:border-emerald-500/60 hover:bg-emerald-500/12 active:scale-95 disabled:opacity-45"
                  >
                    {emote.text}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={emoteCooldown}
              onClick={() => setEmoteMenuOpen((o) => !o)}
              className={`flex h-full items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition-colors active:scale-95 disabled:opacity-45 ${
                emoteMenuOpen
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-zinc-800 bg-[#121216] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
              <span>{emoteCooldown ? 'صبر کنید...' : 'کل‌کل سریع'}</span>
            </button>

            <div className="flex h-full items-center gap-1.5">
              {!opponentOnline && (
                <span className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2 py-1 text-[10px] font-semibold text-amber-300">
                  ارتباط حریف قطع شد...
                </span>
              )}
              <button
                type="button"
                disabled={drawOfferState !== 'idle'}
                onClick={handleOfferDraw}
                className="flex h-full items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2.5 text-[11px] font-bold text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-200 active:scale-95 disabled:opacity-45"
              >
                <Handshake className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  {drawOfferState === 'sent' ? 'ارسال شد' : 'پیشنهاد تساوی'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Compact Tactical Cards Bar (Cards mode only) */}
        {effectiveMode === 'cards' && (
          <div className="grid h-12 shrink-0 grid-cols-3 gap-1.5">
            {TACTICAL_CARDS.map((card) => {
              const available = tactical.inventory[cardOwnerColor][card.id]
              const isSelected = activeCard === card.id
              const disabled = !available || !canInteractWithCards

              const accentStyle =
                card.accent === 'cyan'
                  ? isSelected
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : available
                      ? 'border-cyan-500/35 bg-[#11171A] text-cyan-200 hover:border-cyan-400/70'
                      : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'
                  : card.accent === 'red'
                    ? isSelected
                      ? 'border-red-400 bg-red-500/20 text-red-200'
                      : available
                        ? 'border-red-500/35 bg-[#181213] text-red-200 hover:border-red-400/70'
                        : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'
                    : isSelected
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : available
                        ? 'border-amber-500/35 bg-[#17140F] text-amber-200 hover:border-amber-400/70'
                        : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'

              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleToggleCard(card.id)}
                  className={`flex h-full flex-col items-center justify-center rounded-xl border px-1 transition-colors active:scale-[0.97] disabled:opacity-45 ${accentStyle}`}
                >
                  <div className="flex items-center gap-1">
                    <CardIcon card={card.id} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate text-[11px] font-extrabold">
                      {card.label}
                    </span>
                  </div>
                  <span className="text-[9px] font-medium opacity-75">
                    {!available
                      ? 'استفاده شد'
                      : isSelected
                        ? 'انتخاب هدف...'
                        : tactical.cardUsedThisTurn &&
                            (isLocalMode || turn === humanColor)
                          ? 'نوبت بعد'
                          : 'آماده'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </main>
      </div>

      {/* Modals & Overlays (privacy overlay strictly disabled in online & tabletop mode) */}
      {privacyTurn !== null && !gameOver && !isOnlineMode && !isTabletopMode && (
        <PrivacyOverlay nextTurn={privacyTurn} onReveal={handlePrivacyReveal} />
      )}

      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          rotated={isTabletopMode && pendingPromotion.color === 'b'}
          onSelect={handlePromotionPick}
          onCancel={() => setPendingPromotion(null)}
        />
      )}

      {confirmMode === 'resign' && (
        <ConfirmActionModal
          title="پایان یا شروع مجدد بازی"
          description={`می‌توانید برای بازیکن ${colorLabelFa(
            isLocalMode ? turn : humanColor,
          )} تسلیم شوید${!isOnlineMode ? ' یا بازی را از نو شروع کنید.' : '.'}`}
          confirmLabel="تسلیم شدن"
          confirmTone="red"
          secondaryActionLabel={!isOnlineMode ? 'شروع مجدد' : undefined}
          onSecondaryAction={!isOnlineMode ? resetMatch : undefined}
          onConfirm={handleResignConfirm}
          onCancel={() => setConfirmMode(null)}
        />
      )}

      {confirmMode === 'restart' && (
        <ConfirmActionModal
          title="شروع مجدد بازی"
          description="صفحه با همین تنظیمات از نو چیده می‌شود."
          confirmLabel="شروع مجدد"
          confirmTone="amber"
          onConfirm={resetMatch}
          onCancel={() => setConfirmMode(null)}
        />
      )}

      {gameOver && (
        <GameOverModal
          info={gameOver}
          isBotMode={isBotMode}
          isOnlineMode={isOnlineMode}
          humanColor={humanColor}
          rematchState={rematchState}
          onRematch={handleRequestRematch}
          onAcceptRematch={handleAcceptRematch}
          onSettings={onOpenSettings}
        />
      )}
    </div>
  )
}
