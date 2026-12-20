import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Dices,
  Flame,
  Flag,
  MessageSquare,
  RotateCcw,
  Shield,
  SkipForward,
  Skull,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { sound } from '../../utils/sound'
import type { VisualTheme } from '../../utils/theme'
import type { AnimeCutInEvent, AnimeCutInTone } from '../chess/AnimeCutIn'
import { toPersianDigits } from '../chess/utils'
import { pickBestBotDie, pickBotPreRollPower } from './ai'
import { getSnakeBezier, sampleCubicBezier, tileToSvgCenter } from './boardConfig'
import {
  type SnakesBroadcastPayload,
  type SnakesChannelHandle,
  type SnakesOnlineSnapshot,
  type SnakesPresenceMeta,
} from './online'
import {
  advanceTrapsAfterTurn,
  createInitialInventory,
  createLocalOrBotPlayers,
  isValidTrapTile,
  resolveSnakesMove,
  rollSingleDie,
} from './rules'
import { SnakesBoard } from './SnakesBoard'
import { SnakesConfirmModal, SnakesGameOverModal } from './SnakesModals'
import {
  SNAKES_MODE_LABELS,
  SNAKES_POWERS,
  SNAKES_QUICK_EMOTES,
  SNAKES_TOKEN_PALETTES,
  type ActiveTrap,
  type SnakesConfig,
  type SnakesGameOverInfo,
  type SnakesMoveResolution,
  type SnakesPlayer,
  type SnakesPowerType,
  type SnakesToast,
} from './types'

interface SnakesGameProps {
  config: SnakesConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  onlineMatch?: SnakesOnlineSnapshot | null
  onlineChannel?: SnakesChannelHandle | null
  muted: boolean
  onToggleMute: () => void
  onBackToHub: () => void
  onOpenSettings: () => void
}

const PIP_LAYOUTS: Record<number, readonly [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
}

function DiceFaceSvg({
  value,
  rolling = false,
  isAnime = false,
  className = 'h-9 w-9',
}: {
  value: number
  rolling?: boolean
  isAnime?: boolean
  className?: string
}) {
  const pips = PIP_LAYOUTS[value] ?? PIP_LAYOUTS[1]
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} ${rolling ? 'animate-dice-tumble' : ''}`}
      aria-hidden="true"
    >
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="20"
        fill={isAnime ? '#17102E' : '#18181B'}
        stroke={isAnime ? '#A78BFA' : '#10B981'}
        strokeWidth="6"
      />
      {pips.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="9"
          fill={value === 6 ? '#F59E0B' : '#FAFAFA'}
        />
      ))}
    </svg>
  )
}

function PowerIcon({
  power,
  className,
}: {
  power: SnakesPowerType
  className?: string
}) {
  if (power === 'doubleDice') return <Dices className={className} />
  if (power === 'snakeShield') return <Shield className={className} />
  return <Skull className={className} />
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

interface FloatingEmote {
  id: number
  text: string
  playerId: string
}

export function SnakesGame({
  config,
  visualTheme,
  onToggleVisualTheme,
  onlineMatch = null,
  onlineChannel = null,
  muted,
  onToggleMute,
  onBackToHub,
  onOpenSettings,
}: SnakesGameProps) {
  const isAnime = visualTheme === 'anime'
  const isOnlineMode = Boolean(onlineMatch && onlineChannel)
  const effectiveMode = onlineMatch ? onlineMatch.mode : config.mode
  const effectiveRules = onlineMatch ? onlineMatch.rules : config.rules
  const isOnlineHost = onlineMatch?.role === 'host'
  const isOnlineGuest = onlineMatch?.role === 'guest'

  const [players, setPlayers] = useState<SnakesPlayer[]>(() =>
    onlineMatch ? onlineMatch.players : createLocalOrBotPlayers(config),
  )
  const [displayPositions, setDisplayPositions] = useState<
    Record<string, number>
  >(() => {
    const initial: Record<string, number> = {}
    const list = onlineMatch
      ? onlineMatch.players
      : createLocalOrBotPlayers(config)
    for (const p of list) initial[p.id] = p.position
    return initial
  })
  const [displayCoordsOverride, setDisplayCoordsOverride] = useState<
    Record<string, { x: number; y: number }>
  >({})
  const [hoppingPlayerId, setHoppingPlayerId] = useState<string | null>(null)

  const [turnIndex, setTurnIndex] = useState<number>(
    onlineMatch?.turnIndex ?? 0,
  )
  const [turnCount, setTurnCount] = useState<number>(
    onlineMatch?.turnCount ?? 0,
  )
  const [traps, setTraps] = useState<ActiveTrap[]>(onlineMatch?.traps ?? [])
  const [usedPowerThisTurn, setUsedPowerThisTurn] = useState<boolean>(false)
  const [trapTargeting, setTrapTargeting] = useState<boolean>(false)
  const [doubleDiceChoices, setDoubleDiceChoices] = useState<
    [number, number] | null
  >(null)

  const [dieValue, setDieValue] = useState<number>(6)
  const [isRolling, setIsRolling] = useState<boolean>(false)
  const [isAnimating, setIsAnimating] = useState<boolean>(false)
  const [gameOver, setGameOver] = useState<SnakesGameOverInfo | null>(null)
  const [confirmExit, setConfirmExit] = useState<boolean>(false)

  const [toast, setToast] = useState<SnakesToast | null>(null)
  const [shakeState, setShakeState] = useState<{
    key: number
    kind: 'card' | 'clash'
  }>({ key: 0, kind: 'card' })
  const [slashVfx, setSlashVfx] = useState<{
    key: number
    tile: number
    color: 'crimson' | 'cyan'
  } | null>(null)
  const [cutInEvent, setCutInEvent] = useState<AnimeCutInEvent | null>(null)
  const [impactFlashKey, setImpactFlashKey] = useState<number>(0)

  const [emoteMenuOpen, setEmoteMenuOpen] = useState<boolean>(false)
  const [emoteCooldown, setEmoteCooldown] = useState<boolean>(false)
  const [activeEmote, setActiveEmote] = useState<FloatingEmote | null>(null)

  const arenaRef = useRef<HTMLDivElement | null>(null)
  const [boardPx, setBoardPx] = useState<number>(320)

  const mountedRef = useRef<boolean>(true)
  const runIdRef = useRef<number>(1)
  const toastTimerRef = useRef<number | null>(null)
  const slashTimerRef = useRef<number | null>(null)
  const cutInTimerRef = useRef<number | null>(null)
  const impactTimerRef = useRef<number | null>(null)
  const emoteTimerRef = useRef<number | null>(null)
  const botTimerRef = useRef<number | null>(null)

  const activePlayer = players[turnIndex] ?? players[0]
  const isMyTurn =
    !gameOver &&
    (isOnlineMode
      ? activePlayer?.id === onlineMatch?.myPlayerId
      : !activePlayer?.isBot)

  // Mirror state for online listener without stale closures
  const latestRef = useRef({
    players,
    turnIndex,
    turnCount,
    traps,
    gameOver,
    isAnimating,
  })
  useEffect(() => {
    latestRef.current = {
      players,
      turnIndex,
      turnCount,
      traps,
      gameOver,
      isAnimating,
    }
  }, [players, turnIndex, turnCount, traps, gameOver, isAnimating])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      runIdRef.current += 1
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      if (slashTimerRef.current !== null) window.clearTimeout(slashTimerRef.current)
      if (cutInTimerRef.current !== null) window.clearTimeout(cutInTimerRef.current)
      if (impactTimerRef.current !== null) window.clearTimeout(impactTimerRef.current)
      if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current)
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current)
    }
  }, [])

  // ResizeObserver snapped strictly to integer multiple of 10px (zero sub-pixel seams!)
  const hasPowerBar = effectiveMode === 'tactical' && !gameOver
  const hasOnlineBar = isOnlineMode && !gameOver
  const hasHintBanner = trapTargeting || doubleDiceChoices !== null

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

      const playerStripH = players.length > 2 ? 70 : 40
      const dockH = 58
      const powerBarH = hasPowerBar ? 46 : 0
      const onlineBarH = hasOnlineBar ? 32 : 0
      const hintH = hasHintBanner ? 48 : 0
      const gaps =
        18 +
        (hasPowerBar ? 6 : 0) +
        (hasOnlineBar ? 6 : 0) +
        (hasHintBanner ? 6 : 0)

      const availW = rect.width - padX
      const availH =
        rect.height -
        padY -
        playerStripH -
        dockH -
        powerBarH -
        onlineBarH -
        hintH -
        gaps

      const raw = Math.floor(Math.min(availW, availH))
      const snapped = Math.max(200, Math.floor(raw / 10) * 10)
      setBoardPx(snapped)
    }

    updateSize()
    const obs = new ResizeObserver(updateSize)
    obs.observe(el)
    return () => obs.disconnect()
  }, [players.length, hasPowerBar, hasOnlineBar, hasHintBanner])

  const showToast = useCallback(
    (text: string, tone: SnakesToast['tone'] = 'emerald') => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      const id = Date.now() + Math.random()
      setToast({ id, text, tone })
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev))
      }, 2200)
    },
    [],
  )

  const triggerShake = useCallback((kind: 'card' | 'clash') => {
    setShakeState((prev) => ({ key: prev.key + 1, kind }))
  }, [])

  const triggerSlashVfx = useCallback(
    (tile: number, color: 'crimson' | 'cyan') => {
      if (slashTimerRef.current !== null) window.clearTimeout(slashTimerRef.current)
      const key = Date.now() + Math.random()
      setSlashVfx({ key, tile, color })
      slashTimerRef.current = window.setTimeout(() => {
        setSlashVfx((prev) => (prev?.key === key ? null : prev))
      }, 420)
    },
    [],
  )

  const triggerAnimeDrama = useCallback(
    (title: string, kanji: string, tone: AnimeCutInTone) => {
      if (!isAnime) return
      if (cutInTimerRef.current !== null) window.clearTimeout(cutInTimerRef.current)
      if (impactTimerRef.current !== null) window.clearTimeout(impactTimerRef.current)
      const id = Date.now() + Math.random()
      setImpactFlashKey((k) => k + 1)
      setCutInEvent({ id, title, kanji, tone })
      impactTimerRef.current = window.setTimeout(() => setImpactFlashKey(0), 85)
      cutInTimerRef.current = window.setTimeout(() => {
        setCutInEvent((prev) => (prev?.id === id ? null : prev))
      }, 680)
    },
    [isAnime],
  )

  const showFloatingEmote = useCallback((playerId: string, text: string) => {
    const id = Date.now() + Math.random()
    setActiveEmote({ id, playerId, text })
    if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current)
    emoteTimerRef.current = window.setTimeout(() => {
      setActiveEmote((prev) => (prev?.id === id ? null : prev))
    }, 2650)
  }, [])

  /**
   * Play smooth GPU animations for a resolved turn (dice tumble -> tile hops -> ladder/snake/trap -> stomp -> finish).
   */
  const playResolutionAnimation = useCallback(
    async (
      res: SnakesMoveResolution,
      updatedPlayers: SnakesPlayer[],
      updatedTraps: ActiveTrap[],
      nextTurnIdx: number,
      nextTurnCount: number,
      runId: number,
      winnerId?: string,
    ) => {
      const alive = () => mountedRef.current && runIdRef.current === runId

      setIsAnimating(true)
      setDoubleDiceChoices(null)
      setTrapTargeting(false)

      // 1. Dice tumble reveal (~420ms)
      setIsRolling(true)
      sound.playDiceRoll()
      const spinInterval = window.setInterval(() => {
        setDieValue(rollSingleDie())
      }, 75)
      await sleep(420)
      window.clearInterval(spinInterval)
      if (!alive()) return
      setIsRolling(false)
      setDieValue(res.diceValue)

      // 2. Triple-six forfeit check
      if (res.forfeitedTripleSix) {
        showToast('سه ۶ پیاپی! حرکت باطل شد', 'crimson')
        sound.playTrapTrigger()
        triggerShake('card')
        await sleep(500)
        if (!alive()) return
      } else {
        // 3. Step-by-step hopping (~115ms per tile)
        setHoppingPlayerId(res.playerId)
        for (let i = 0; i < res.hopPath.length; i++) {
          if (!alive()) return
          const tile = res.hopPath[i]
          setDisplayPositions((prev) => ({ ...prev, [res.playerId]: tile }))
          sound.playTokenHop(i)
          await sleep(118)
        }
        setHoppingPlayerId(null)
        if (!alive()) return

        // 4. Special tile events
        if (res.triggeredTrap) {
          sound.playTrapTrigger()
          triggerShake('clash')
          triggerSlashVfx(res.triggeredTrap.tile, 'crimson')
          showToast('کمین مار! ۷ خانه عقب', 'amber')
          await sleep(220)
          if (!alive()) return
          setDisplayPositions((prev) => ({
            ...prev,
            [res.playerId]: res.triggeredTrap!.knockedTo,
          }))
          await sleep(240)
        } else if (res.usedLadder) {
          const { from, to, isMega } = res.usedLadder
          sound.playLadderClimb(isMega)
          if (isMega) {
            triggerAnimeDrama('صعود صاعقه‌ای!', '飛躍', 'violet')
            showToast('نردبان بزرگ! صعود به ' + toPersianDigits(to), 'emerald')
          }
          const a = tileToSvgCenter(from)
          const b = tileToSvgCenter(to)
          setDisplayCoordsOverride((prev) => ({ ...prev, [res.playerId]: a }))
          await sleep(30)
          if (!alive()) return
          setDisplayCoordsOverride((prev) => ({ ...prev, [res.playerId]: b }))
          await sleep(360)
          if (!alive()) return
          setDisplayCoordsOverride((prev) => {
            const copy = { ...prev }
            delete copy[res.playerId]
            return copy
          })
          setDisplayPositions((prev) => ({ ...prev, [res.playerId]: to }))
          await sleep(120)
        } else if (res.shieldBlockedSnake) {
          sound.playSnakeSlay()
          triggerShake('clash')
          triggerSlashVfx(res.shieldBlockedSnake.from, 'cyan')
          triggerAnimeDrama('مارکش!', '撃破', 'cyan')
          showToast('سپر مارکش نیش مار را خنثی کرد!', 'cyan')
          await sleep(380)
        } else if (res.hitSnake) {
          const { from, to, isBoss } = res.hitSnake
          sound.playSnakeBite(isBoss)
          triggerShake('clash')
          triggerSlashVfx(from, 'crimson')
          if (isBoss || from - to >= 18) {
            triggerAnimeDrama('نیش افعی!', '毒牙', 'crimson')
          }
          showToast(
            `نیش مار! سقوط به ${toPersianDigits(to)}`,
            'crimson',
          )
          const bez = getSnakeBezier(from, to)
          const steps = 6
          for (let s = 1; s <= steps; s++) {
            if (!alive()) return
            const pt = sampleCubicBezier(bez, s / steps)
            setDisplayCoordsOverride((prev) => ({
              ...prev,
              [res.playerId]: pt,
            }))
            await sleep(82)
          }
          if (!alive()) return
          setDisplayCoordsOverride((prev) => {
            const copy = { ...prev }
            delete copy[res.playerId]
            return copy
          })
          setDisplayPositions((prev) => ({ ...prev, [res.playerId]: to }))
          await sleep(120)
        }

        // 5. Stomp knockbacks
        if (res.stompedPlayers.length > 0 && alive()) {
          sound.playStomp()
          triggerShake('clash')
          triggerAnimeDrama('ضربه سنگین!', '強襲', 'crimson')
          showToast('له کردن حریف! ۴ خانه عقب', 'amber')
          setDisplayPositions((prev) => {
            const next = { ...prev }
            for (const st of res.stompedPlayers) {
              next[st.playerId] = st.to
            }
            return next
          })
          await sleep(240)
        }
      }

      if (!alive()) return

      // Commit authoritative state
      setPlayers(updatedPlayers)
      setTraps(updatedTraps)
      setTurnCount(nextTurnCount)
      const syncedPos: Record<string, number> = {}
      for (const p of updatedPlayers) syncedPos[p.id] = p.position
      setDisplayPositions(syncedPos)
      setUsedPowerThisTurn(false)

      if (winnerId || res.won) {
        const winner = updatedPlayers.find((p) => p.id === (winnerId ?? res.playerId))
        if (winner) {
          triggerAnimeDrama('سلطان آرنا!', '決着', 'violet')
          sound.playSnakesVictory()
          setGameOver({
            winnerId: winner.id,
            winnerName: winner.name,
            winnerColorId: winner.colorId,
            totalTurns: nextTurnCount,
            reason: 'reach-100',
          })
        }
        setIsAnimating(false)
        return
      }

      if (res.bonusTurn) {
        showToast('۶ آوردی! نوبت جایزه', 'amber')
      }
      setTurnIndex(nextTurnIdx)
      setIsAnimating(false)
    },
    [showToast, triggerAnimeDrama, triggerShake, triggerSlashVfx],
  )

  /**
   * Commit a move locally (and broadcast if online).
   */
  const executeRollMove = useCallback(
    async (diceValue: number, actorId: string) => {
      const snap = latestRef.current
      if (snap.gameOver || snap.isAnimating) return
      const actor = snap.players.find((p) => p.id === actorId)
      if (!actor) return

      const res = resolveSnakesMove(
        actor,
        diceValue,
        snap.players,
        snap.traps,
        effectiveRules,
      )

      const updatedPlayers = snap.players.map((p) => {
        if (p.id === actor.id) {
          return {
            ...p,
            position: res.finalPos,
            hasShield: res.updatedShield,
            consecutiveSixes: res.updatedConsecutiveSixes,
          }
        }
        const stomp = res.stompedPlayers.find((s) => s.playerId === p.id)
        if (stomp) {
          return { ...p, position: stomp.to }
        }
        return p
      })

      const updatedTraps = advanceTrapsAfterTurn(
        snap.traps,
        res.triggeredTrap?.tile,
      )
      const nextTurnIdx = res.won
        ? snap.turnIndex
        : res.bonusTurn
          ? snap.turnIndex
          : (snap.turnIndex + 1) % snap.players.length
      const nextTurnCount = snap.turnCount + 1

      if (isOnlineMode && onlineChannel) {
        void onlineChannel.send({
          type: 'turn_move',
          senderId: onlineChannel.clientId,
          resolution: res,
          players: updatedPlayers,
          traps: updatedTraps,
          nextTurnIndex: nextTurnIdx,
          turnCount: nextTurnCount,
          winnerId: res.won ? actor.id : undefined,
        })
      }

      await playResolutionAnimation(
        res,
        updatedPlayers,
        updatedTraps,
        nextTurnIdx,
        nextTurnCount,
        runIdRef.current,
        res.won ? actor.id : undefined,
      )
    },
    [effectiveRules, isOnlineMode, onlineChannel, playResolutionAnimation],
  )

  const handleResetMatch = useCallback(
    (broadcastRematch = false) => {
      runIdRef.current += 1
      const freshPlayers = isOnlineMode && onlineMatch
        ? onlineMatch.players.map((p) => ({
            ...p,
            position: 1,
            hasShield: false,
            consecutiveSixes: 0,
            inventory: createInitialInventory(effectiveMode === 'tactical'),
          }))
        : createLocalOrBotPlayers(config)

      const pos: Record<string, number> = {}
      for (const p of freshPlayers) pos[p.id] = 1

      setPlayers(freshPlayers)
      setDisplayPositions(pos)
      setDisplayCoordsOverride({})
      setHoppingPlayerId(null)
      setTurnIndex(0)
      setTurnCount(0)
      setTraps([])
      setUsedPowerThisTurn(false)
      setTrapTargeting(false)
      setDoubleDiceChoices(null)
      setIsRolling(false)
      setIsAnimating(false)
      setGameOver(null)
      setConfirmExit(false)
      setSlashVfx(null)
      setCutInEvent(null)
      setImpactFlashKey(0)
      setToast(null)

      if (broadcastRematch && isOnlineMode && onlineChannel) {
        void onlineChannel.send({
          type: 'rematch_start',
          senderId: onlineChannel.clientId,
          players: freshPlayers,
          turnIndex: 0,
          traps: [],
          turnCount: 0,
        })
      }
      sound.playPing()
    },
    [config, effectiveMode, isOnlineMode, onlineChannel, onlineMatch],
  )

  // Attach Supabase Realtime handlers (App.tsx owns channel destroy on exit)
  useEffect(() => {
    if (!onlineChannel || !onlineMatch) return

    const syncPresence = (members: SnakesPresenceMeta[]) => {
      const onlineSet = new Set(members.map((m) => m.clientId))
      onlineSet.add(onlineChannel.clientId)
      setPlayers((prev) =>
        prev.map((p) =>
          p.onlineClientId
            ? { ...p, isOnline: onlineSet.has(p.onlineClientId) }
            : p,
        ),
      )
    }

    onlineChannel.setHandlers({
      onPresenceSync: syncPresence,
      onMessage: (msg: SnakesBroadcastPayload) => {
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

        if (msg.type === 'power_used') {
          setPlayers(msg.players)
          setTraps(msg.traps)
          const label =
            msg.power === 'doubleDice'
              ? 'تاس دوگانه'
              : msg.power === 'snakeShield'
                ? 'سپر مارکش'
                : 'کمین مار'
          if (msg.power === 'ambushTrap') sound.playTrapArm()
          else sound.playCard()
          triggerShake('card')
          showToast(`قدرت «${label}» فعال شد`, 'violet')
          return
        }

        if (msg.type === 'double_dice_rolled') {
          sound.playDiceRoll()
          showToast(
            `تاس دوگانه: ${toPersianDigits(msg.dice[0])} و ${toPersianDigits(
              msg.dice[1],
            )}`,
            'violet',
          )
          return
        }

        if (msg.type === 'turn_move') {
          void playResolutionAnimation(
            msg.resolution,
            msg.players,
            msg.traps,
            msg.nextTurnIndex,
            msg.turnCount,
            runIdRef.current,
            msg.winnerId,
          )
          return
        }

        if (msg.type === 'skip_turn') {
          setTurnIndex(msg.nextTurnIndex)
          setTraps(msg.traps)
          setTurnCount(msg.turnCount)
          setUsedPowerThisTurn(false)
          setTrapTargeting(false)
          setDoubleDiceChoices(null)
          showToast('نوبت بازیکن آفلاین رد شد', 'amber')
          return
        }

        if (msg.type === 'rematch_start') {
          runIdRef.current += 1
          const pos: Record<string, number> = {}
          for (const p of msg.players) pos[p.id] = p.position
          setPlayers(msg.players)
          setDisplayPositions(pos)
          setDisplayCoordsOverride({})
          setTurnIndex(msg.turnIndex)
          setTurnCount(msg.turnCount)
          setTraps(msg.traps)
          setUsedPowerThisTurn(false)
          setTrapTargeting(false)
          setDoubleDiceChoices(null)
          setIsAnimating(false)
          setIsRolling(false)
          setGameOver(null)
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
    isOnlineHost,
    onlineChannel,
    onlineMatch,
    playResolutionAnimation,
    showFloatingEmote,
    showToast,
    triggerShake,
  ])

  const applyPower = useCallback(
    (power: SnakesPowerType, trapTile?: number) => {
      const snap = latestRef.current
      const actor = snap.players[snap.turnIndex]
      if (!actor || !actor.inventory[power]) return

      let updatedTraps = snap.traps
      const updatedPlayers = snap.players.map((p) => {
        if (p.id !== actor.id) return p
        return {
          ...p,
          hasShield: power === 'snakeShield' ? true : p.hasShield,
          inventory: {
            ...p.inventory,
            [power]: false,
          },
        }
      })

      if (power === 'ambushTrap' && trapTile !== undefined) {
        updatedTraps = [
          ...snap.traps,
          {
            id: `trap-${Date.now()}-${Math.random()}`,
            tile: trapTile,
            ownerId: actor.id,
            ownerColorId: actor.colorId,
            remainingTurns: snap.players.length * 2,
          },
        ]
        sound.playTrapArm()
        showToast(`کمین مار در خانه ${toPersianDigits(trapTile)} کاشته شد`, 'amber')
      } else if (power === 'snakeShield') {
        sound.playCard()
        triggerAnimeDrama('سپر مارکش!', '発動', 'cyan')
        showToast('سپر مارکش فعال شد!', 'cyan')
      } else if (power === 'doubleDice') {
        sound.playCard()
        const dice: [number, number] = [rollSingleDie(), rollSingleDie()]
        setDoubleDiceChoices(dice)
        if (isOnlineMode && onlineChannel) {
          void onlineChannel.send({
            type: 'double_dice_rolled',
            senderId: onlineChannel.clientId,
            playerId: actor.id,
            dice,
          })
        }
      }

      setPlayers(updatedPlayers)
      setTraps(updatedTraps)
      setUsedPowerThisTurn(true)
      setTrapTargeting(false)
      triggerShake('card')

      if (isOnlineMode && onlineChannel) {
        void onlineChannel.send({
          type: 'power_used',
          senderId: onlineChannel.clientId,
          playerId: actor.id,
          power,
          players: updatedPlayers,
          traps: updatedTraps,
        })
      }
    },
    [isOnlineMode, onlineChannel, showToast, triggerAnimeDrama, triggerShake],
  )

  // Bot AI turn loop (async natural pacing ~550ms)
  useEffect(() => {
    if (
      isOnlineMode ||
      gameOver !== null ||
      isAnimating ||
      !activePlayer?.isBot
    ) {
      return
    }

    const currentRun = runIdRef.current
    let cancelled = false

    botTimerRef.current = window.setTimeout(() => {
      if (cancelled || runIdRef.current !== currentRun) return
      const snap = latestRef.current
      const bot = snap.players[snap.turnIndex]
      if (!bot || !bot.isBot) return

      const powerDecision = pickBotPreRollPower(
        bot,
        snap.players,
        snap.traps,
        effectiveMode,
        config.difficulty,
        usedPowerThisTurn,
      )

      if (powerDecision) {
        if (powerDecision.power === 'doubleDice') {
          const dice: [number, number] = [rollSingleDie(), rollSingleDie()]
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === bot.id
                ? { ...p, inventory: { ...p.inventory, doubleDice: false } }
                : p,
            ),
          )
          setUsedPowerThisTurn(true)
          sound.playCard()
          showToast(
            `${bot.name}: تاس دوگانه (${toPersianDigits(
              dice[0],
            )} و ${toPersianDigits(dice[1])})`,
            'violet',
          )
          const chosenDie = pickBestBotDie(
            bot,
            dice,
            snap.players,
            snap.traps,
            effectiveRules,
            config.difficulty,
          )
          botTimerRef.current = window.setTimeout(() => {
            if (cancelled || runIdRef.current !== currentRun) return
            void executeRollMove(chosenDie, bot.id)
          }, 520)
          return
        }

        applyPower(powerDecision.power, powerDecision.trapTile)
        botTimerRef.current = window.setTimeout(() => {
          if (cancelled || runIdRef.current !== currentRun) return
          void executeRollMove(rollSingleDie(), bot.id)
        }, 560)
        return
      }

      void executeRollMove(rollSingleDie(), bot.id)
    }, 550)

    return () => {
      cancelled = true
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current)
        botTimerRef.current = null
      }
    }
  }, [
    activePlayer?.isBot,
    applyPower,
    config.difficulty,
    effectiveMode,
    effectiveRules,
    executeRollMove,
    gameOver,
    isAnimating,
    isOnlineMode,
    showToast,
    turnIndex,
    usedPowerThisTurn,
  ])

  const handleRollClick = () => {
    if (!isMyTurn || isAnimating || doubleDiceChoices !== null) return
    setTrapTargeting(false)
    void executeRollMove(rollSingleDie(), activePlayer.id)
  }

  const handlePowerButton = (power: SnakesPowerType) => {
    if (!isMyTurn || isAnimating || usedPowerThisTurn || doubleDiceChoices !== null) {
      return
    }
    if (!activePlayer.inventory[power]) return

    if (power === 'ambushTrap') {
      if (trapTargeting) {
        setTrapTargeting(false)
      } else {
        setTrapTargeting(true)
        sound.playSelect()
      }
      return
    }

    if (power === 'snakeShield' && activePlayer.hasShield) {
      showToast('سپر مارکش همین حالا فعال است', 'cyan')
      return
    }

    applyPower(power)
  }

  const handleTilePress = (tile: number) => {
    if (!trapTargeting || !isMyTurn || isAnimating) return
    if (isValidTrapTile(tile, traps)) {
      applyPower('ambushTrap', tile)
    } else {
      setTrapTargeting(false)
      showToast('خانه نامعتبر — کاشت کمین لغو شد', 'amber')
    }
  }

  const handleSkipOfflinePlayer = () => {
    if (!isOnlineMode || !onlineChannel || !activePlayer || activePlayer.isOnline) {
      return
    }
    const nextIdx = (turnIndex + 1) % players.length
    const nextTraps = advanceTrapsAfterTurn(traps)
    const nextCount = turnCount + 1
    setTurnIndex(nextIdx)
    setTraps(nextTraps)
    setTurnCount(nextCount)
    setUsedPowerThisTurn(false)
    setTrapTargeting(false)
    setDoubleDiceChoices(null)
    void onlineChannel.send({
      type: 'skip_turn',
      senderId: onlineChannel.clientId,
      skippedPlayerId: activePlayer.id,
      nextTurnIndex: nextIdx,
      traps: nextTraps,
      turnCount: nextCount,
    })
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

  const canUsePowers =
    effectiveMode === 'tactical' &&
    isMyTurn &&
    !isAnimating &&
    !usedPowerThisTurn &&
    doubleDiceChoices === null

  return (
    <div className="arena-bg flex h-[100dvh] w-full flex-col items-center overflow-hidden overflow-x-hidden select-none">
      {/* Unified Centered Column matching Chess */}
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[460px] flex-col md:max-w-[560px]">
        {/* Top Bar */}
        <header className="pt-safe w-full shrink-0 border-b border-zinc-800/80 bg-[#09090B]/95 px-2.5 pb-1.5">
          <div className="flex min-h-[36px] w-full items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onBackToHub}
                aria-label="بازگشت به هاب"
                className="flex h-8 items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2 text-[11px] font-bold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-95"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">هاب</span>
              </button>
              <div className="flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#121216] px-2 py-1 text-[10px] font-bold text-zinc-300">
                <span>{SNAKES_MODE_LABELS[effectiveMode]}</span>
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
                onClick={() =>
                  gameOver
                    ? handleResetMatch(isOnlineHost)
                    : setConfirmExit(true)
                }
                aria-label={gameOver ? 'بازی مجدد' : 'شروع مجدد یا خروج'}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-rose-500/50 hover:text-rose-300 active:scale-95"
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

        {/* Arena Body */}
        <main
          ref={arenaRef}
          className="pb-safe relative flex min-h-0 w-full flex-1 flex-col items-stretch justify-center gap-1.5 px-2.5 pt-1.5"
        >
          {/* Toast */}
          {toast && (
            <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center px-4">
              <div
                key={toast.id}
                className={`animate-toast-enter rounded-full border px-3.5 py-1.5 text-[11px] font-bold shadow-lg ${
                  toast.tone === 'cyan'
                    ? 'border-cyan-400/50 bg-[#0D1A1E] text-cyan-200'
                    : toast.tone === 'crimson'
                      ? 'border-rose-500/50 bg-[#1E0F10] text-rose-200'
                      : toast.tone === 'violet'
                        ? 'border-violet-400/50 bg-[#160F29] text-violet-200'
                        : toast.tone === 'amber'
                          ? 'border-amber-500/50 bg-[#1C160C] text-amber-200'
                          : 'border-emerald-500/50 bg-[#0C1B15] text-emerald-200'
                }`}
              >
                {toast.text}
              </div>
            </div>
          )}

          {/* Compact 2–4 Player Strip */}
          <div
            className={`grid shrink-0 gap-1.5 ${
              players.length === 2 ? 'grid-cols-2' : 'grid-cols-2'
            }`}
          >
            {players.map((p, idx) => {
              const pal = SNAKES_TOKEN_PALETTES[p.colorId]
              const isTurn = !gameOver && idx === turnIndex
              const isPlayerEmote = activeEmote?.playerId === p.id
              return (
                <div key={p.id} className="relative min-w-0">
                  {isPlayerEmote && activeEmote && (
                    <div
                      key={activeEmote.id}
                      className="animate-emote-pop pointer-events-none absolute -bottom-7 right-1 z-40 whitespace-nowrap rounded-full border border-emerald-400/60 bg-[#0D1A15] px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-100 shadow-lg"
                    >
                      {activeEmote.text}
                    </div>
                  )}

                  <div
                    className={`flex h-9 items-center justify-between gap-1.5 rounded-xl border px-2 transition-colors ${
                      isTurn
                        ? 'manga-panel-active border-emerald-500/70 bg-[#141A18]'
                        : 'manga-panel border-zinc-800/80 bg-[#121216]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        style={{
                          backgroundColor: pal.fill,
                          borderColor: isTurn ? '#FAFAFA' : pal.rim,
                        }}
                        className="h-3.5 w-3.5 shrink-0 rounded-full border-2"
                      />
                      <span className="truncate text-[11px] font-bold text-zinc-100">
                        {p.name}
                      </span>
                      {p.hasShield && (
                        <Shield className="h-3 w-3 shrink-0 text-cyan-400" />
                      )}
                      {isOnlineMode && !p.isOnline && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      )}
                    </div>
                    <span className="tabular-nums-fa shrink-0 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-zinc-200">
                      {toPersianDigits(displayPositions[p.id] ?? p.position)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* 10×10 Boustrophedon Board */}
          <SnakesBoard
            boardPx={boardPx}
            visualTheme={visualTheme}
            players={players}
            displayPositions={displayPositions}
            displayCoordsOverride={displayCoordsOverride}
            hoppingPlayerId={hoppingPlayerId}
            activePlayerId={gameOver ? null : activePlayer?.id ?? null}
            traps={traps}
            trapTargeting={trapTargeting}
            shakeState={shakeState}
            slashVfx={slashVfx}
            cutInEvent={cutInEvent}
            impactFlashKey={impactFlashKey}
            onTilePress={handleTilePress}
          />

          {/* Double Dice Picker OR Trap Targeting Banner */}
          {doubleDiceChoices !== null && (
            <div className="manga-panel flex h-11 shrink-0 items-center justify-between gap-2 rounded-xl border border-violet-500/60 bg-[#150E26] px-3">
              <span className="text-[11px] font-extrabold text-violet-200">
                یکی از تاس‌ها را انتخاب کنید:
              </span>
              <div className="flex items-center gap-2">
                {doubleDiceChoices.map((val, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void executeRollMove(val, activePlayer.id)}
                    className="flex items-center gap-1 rounded-lg border border-violet-400/70 bg-zinc-950 px-2 py-0.5 text-xs font-black text-zinc-100 hover:bg-violet-500/20 active:scale-95"
                  >
                    <DiceFaceSvg
                      value={val}
                      isAnime={isAnime}
                      className="h-6 w-6"
                    />
                    <span>{toPersianDigits(val)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {trapTargeting && (
            <div className="flex h-10 shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-[#1B140A] px-3 text-[11px]">
              <span className="truncate font-bold text-amber-200">
                یک خانه خالی (۲ تا ۹۹) برای کاشت کمین لمس کنید
              </span>
              <button
                type="button"
                onClick={() => setTrapTargeting(false)}
                className="flex shrink-0 items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-200"
              >
                <X className="h-3 w-3" />
                لغو
              </button>
            </div>
          )}

          {/* Tactical Power Cards Bar */}
          {hasPowerBar && (
            <div className="grid h-11 shrink-0 grid-cols-3 gap-1.5">
              {SNAKES_POWERS.map((pw) => {
                const avail = activePlayer?.inventory[pw.id] ?? false
                const isSelected = pw.id === 'ambushTrap' && trapTargeting
                const disabled = !avail || !canUsePowers
                const accent =
                  pw.accent === 'violet'
                    ? isSelected
                      ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                      : avail
                        ? 'border-violet-500/35 bg-[#130F1F] text-violet-200'
                        : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'
                    : pw.accent === 'cyan'
                      ? avail
                        ? 'border-cyan-500/35 bg-[#0F171A] text-cyan-200'
                        : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'
                      : isSelected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : avail
                          ? 'border-amber-500/35 bg-[#17130D] text-amber-200'
                          : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-600'

                return (
                  <button
                    key={pw.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handlePowerButton(pw.id)}
                    className={`flex h-full flex-col items-center justify-center rounded-xl border px-1 transition-colors active:scale-[0.97] disabled:opacity-45 ${accent}`}
                  >
                    <div className="flex items-center gap-1">
                      <PowerIcon power={pw.id} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate text-[10px] font-extrabold sm:text-[11px]">
                        {pw.label}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Bottom Roll Dice Control Dock */}
          <div className="manga-panel flex h-14 shrink-0 items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#121216] px-3">
            <div className="flex items-center gap-2.5">
              <DiceFaceSvg
                value={dieValue}
                rolling={isRolling}
                isAnime={isAnime}
                className="h-10 w-10 shrink-0"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold text-zinc-100">
                  {activePlayer ? `نوبت: ${activePlayer.name}` : 'پایان بازی'}
                </div>
                <div className="text-[10px] text-zinc-400">
                  {isAnimating
                    ? 'در حال حرکت...'
                    : doubleDiceChoices
                      ? 'انتخاب تاس'
                      : isMyTurn
                        ? 'برای تاس زدن لمس کنید'
                        : activePlayer?.isBot
                          ? 'در حال تصمیم‌گیری...'
                          : 'منتظر نوبت حریف'}
                </div>
              </div>
            </div>

            {isOnlineMode && activePlayer && !activePlayer.isOnline && !gameOver ? (
              <button
                type="button"
                onClick={handleSkipOfflinePlayer}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-500/15 px-3 text-xs font-black text-amber-200 active:scale-95"
              >
                <SkipForward className="h-4 w-4" />
                <span>رد نوبت</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isMyTurn || isAnimating || doubleDiceChoices !== null}
                onClick={handleRollClick}
                className="manga-btn flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-95 disabled:opacity-40"
              >
                <Dices className="h-4 w-4" />
                <span>تاس بینداز</span>
              </button>
            )}
          </div>

          {/* Online Quick Emotes Bar */}
          {hasOnlineBar && (
            <div className="relative flex h-8 shrink-0 items-center justify-between gap-2">
              {emoteMenuOpen && (
                <div className="animate-modal-enter absolute bottom-9 right-0 z-40 flex flex-wrap gap-1.5 rounded-2xl border border-zinc-700 bg-[#121216] p-2 shadow-2xl">
                  {SNAKES_QUICK_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      disabled={emoteCooldown}
                      onClick={() => handleSendEmote(em.id, em.text)}
                      className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-zinc-100 hover:border-emerald-500/60 active:scale-95 disabled:opacity-45"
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
                className="flex h-full items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3 text-[11px] font-bold text-zinc-300 hover:border-zinc-700 active:scale-95 disabled:opacity-45"
              >
                <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
                <span>{emoteCooldown ? 'صبر کنید...' : 'کل‌کل سریع'}</span>
              </button>
              <span className="tabular-nums-fa text-[10px] font-semibold text-zinc-500">
                نوبت {toPersianDigits(turnCount + 1)}
              </span>
            </div>
          )}
        </main>
      </div>

      {confirmExit && (
        <SnakesConfirmModal
          title="شروع مجدد یا خروج؟"
          description={
            isOnlineMode
              ? 'می‌خواهید از این اتاق آنلاین خارج شوید؟'
              : 'می‌توانید همین بازی را از خانه ۱ دوباره شروع کنید.'
          }
          confirmLabel={isOnlineMode ? 'خروج' : 'شروع مجدد'}
          onConfirm={() => {
            if (isOnlineMode) onBackToHub()
            else handleResetMatch(false)
          }}
          onCancel={() => setConfirmExit(false)}
        />
      )}

      {gameOver && (
        <SnakesGameOverModal
          info={gameOver}
          isOnlineHost={isOnlineHost}
          isOnlineGuest={isOnlineGuest}
          onRematch={() => handleResetMatch(isOnlineHost)}
          onSettings={onOpenSettings}
        />
      )}
    </div>
  )
}
