import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import { AnimeCutIn, type AnimeCutInEvent } from '../chess/AnimeCutIn'
import { toPersianDigits } from '../chess/utils'
import { sound } from '../../utils/sound'
import type { VisualTheme } from '../../utils/theme'
import {
  PantomimeConfirmModal,
  PantomimeGameOverModal,
  PantomimeScoreboardModal,
} from './PantomimeModals'
import {
  applyTurnResultToTeams,
  calculateBlitzTurnResult,
  calculateClassicTurnResult,
  createInitialTeams,
  getCategoryLabel,
  getTiedFirstPlaceTeamIds,
  loadSeenWordIds,
  pickNextWord,
  pickRandomChallenge,
  saveSeenWordIds,
} from './rules'
import {
  BLITZ_FREE_SKIPS,
  CATEGORY_MAP,
  CHALLENGE_BONUS_POINTS,
  DIFFICULTY_LABELS,
  DIFFICULTY_POINTS,
  MODE_SHORT_LABELS,
  TEAM_COLOR_META,
  type PantomimeCategoryId,
  type PantomimeChallenge,
  type PantomimeConfig,
  type PantomimeDifficulty,
  type PantomimeTeam,
  type PantomimeTurnHistory,
  type PantomimeTurnResult,
  type PantomimeWord,
} from './types'

interface PantomimeGameProps {
  config: PantomimeConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onBackToHub: () => void
  onOpenSettings: () => void
}

type TurnPhase = 'select' | 'reveal' | 'playing' | 'summary' | 'game-over'

function formatTimerSeconds(totalSec: number): string {
  const safe = Math.max(0, totalSec)
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${toPersianDigits(String(mins).padStart(2, '0'))}:${toPersianDigits(
    String(secs).padStart(2, '0'),
  )}`
}

export function PantomimeGame({
  config,
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onBackToHub,
  onOpenSettings,
}: PantomimeGameProps) {
  const isAnime = visualTheme === 'anime'

  const [teams, setTeams] = useState<PantomimeTeam[]>(() =>
    createInitialTeams(config),
  )
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenWordIds())
  const [history, setHistory] = useState<PantomimeTurnHistory[]>([])

  // Round & turn progression (supports Sudden-Death Tiebreaker)
  const [roundNumber, setRoundNumber] = useState<number>(1)
  const [turnQueue, setTurnQueue] = useState<string[]>(() =>
    createInitialTeams(config).map((t) => t.id),
  )
  const [queueCursor, setQueueCursor] = useState<number>(0)
  const [isTiebreaker, setIsTiebreaker] = useState<boolean>(false)
  const [phase, setPhase] = useState<TurnPhase>('select')

  // Turn selection state
  const [selectedCategory, setSelectedCategory] = useState<
    PantomimeCategoryId | 'random'
  >('random')
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<PantomimeDifficulty>('medium')
  const [currentChallenge, setCurrentChallenge] =
    useState<PantomimeChallenge | null>(() =>
      config.mode === 'challenge' ? pickRandomChallenge() : null,
    )
  const [challengeAccepted, setChallengeAccepted] = useState<boolean>(
    config.mode === 'challenge',
  )
  const [challengeBroken, setChallengeBroken] = useState<boolean>(false)

  // Active word & privacy state
  const [currentWord, setCurrentWord] = useState<PantomimeWord | null>(null)
  const [wordRevealed, setWordRevealed] = useState<boolean>(false)
  const [rerollUsed, setRerollUsed] = useState<boolean>(false)
  const [refereePeek, setRefereePeek] = useState<boolean>(false)

  // Countdown & referee counters
  const [secondsLeft, setSecondsLeft] = useState<number>(config.turnSeconds)
  const [isPaused, setIsPaused] = useState<boolean>(false)
  const [foulCount, setFoulCount] = useState<number>(0)
  const [blitzGuessed, setBlitzGuessed] = useState<number>(0)
  const [blitzSkipped, setBlitzSkipped] = useState<number>(0)
  const [lastResult, setLastResult] = useState<PantomimeTurnResult | null>(null)

  // Modals & VFX
  const [showScoreboard, setShowScoreboard] = useState<boolean>(false)
  const [confirmExit, setConfirmExit] = useState<boolean>(false)
  const [flashState, setFlashState] = useState<{
    key: number
    kind: 'green' | 'red'
  } | null>(null)
  const [shakeKey, setShakeKey] = useState<number>(0)
  const [cutInEvent, setCutInEvent] = useState<AnimeCutInEvent | null>(null)
  const [impactFlashKey, setImpactFlashKey] = useState<number>(0)

  const cutInTimerRef = useRef<number | null>(null)
  const impactTimerRef = useRef<number | null>(null)
  const flashTimerRef = useRef<number | null>(null)
  const historySeqRef = useRef<number>(1)

  const activeTeamId = turnQueue[queueCursor] ?? teams[0]?.id
  const activeTeam = teams.find((t) => t.id === activeTeamId) ?? teams[0]
  const activeColor = TEAM_COLOR_META[activeTeam.colorId]

  // Keep latest values accessible inside interval callback without stale closures
  const latestRef = useRef({
    teams,
    activeTeam,
    currentWord,
    currentChallenge,
    challengeAccepted,
    challengeBroken,
    foulCount,
    blitzGuessed,
    blitzSkipped,
    roundNumber,
    isTiebreaker,
    isAnime,
  })
  useEffect(() => {
    latestRef.current = {
      teams,
      activeTeam,
      currentWord,
      currentChallenge,
      challengeAccepted,
      challengeBroken,
      foulCount,
      blitzGuessed,
      blitzSkipped,
      roundNumber,
      isTiebreaker,
      isAnime,
    }
  }, [
    teams,
    activeTeam,
    currentWord,
    currentChallenge,
    challengeAccepted,
    challengeBroken,
    foulCount,
    blitzGuessed,
    blitzSkipped,
    roundNumber,
    isTiebreaker,
    isAnime,
  ])

  useEffect(() => {
    return () => {
      if (cutInTimerRef.current !== null)
        window.clearTimeout(cutInTimerRef.current)
      if (impactTimerRef.current !== null)
        window.clearTimeout(impactTimerRef.current)
      if (flashTimerRef.current !== null)
        window.clearTimeout(flashTimerRef.current)
    }
  }, [])

  const triggerCutIn = useCallback(
    (title: string, kanji: string, tone: AnimeCutInEvent['tone']) => {
      if (!latestRef.current.isAnime) return
      if (cutInTimerRef.current !== null)
        window.clearTimeout(cutInTimerRef.current)
      if (impactTimerRef.current !== null)
        window.clearTimeout(impactTimerRef.current)
      const id = Date.now() + Math.random()
      setImpactFlashKey((k) => k + 1)
      setCutInEvent({ id, title, kanji, tone })
      impactTimerRef.current = window.setTimeout(() => setImpactFlashKey(0), 85)
      cutInTimerRef.current = window.setTimeout(() => {
        setCutInEvent((prev) => (prev?.id === id ? null : prev))
      }, 680)
    },
    [],
  )

  const triggerFlash = useCallback((kind: 'green' | 'red') => {
    if (flashTimerRef.current !== null)
      window.clearTimeout(flashTimerRef.current)
    const key = Date.now() + Math.random()
    setFlashState({ key, kind })
    if (kind === 'red') setShakeKey((k) => k + 1)
    flashTimerRef.current = window.setTimeout(() => setFlashState(null), 360)
  }, [])

  const finalizeTurn = useCallback(
    (opts: { guessed: boolean; timedOut?: boolean }) => {
      const snap = latestRef.current
      if (!snap.currentWord) return

      let result: PantomimeTurnResult
      if (config.mode === 'blitz') {
        result = calculateBlitzTurnResult({
          team: snap.activeTeam,
          guessedCount: snap.blitzGuessed,
          skippedCount: snap.blitzSkipped,
          foulCount: snap.foulCount,
          penaltyAfterFreeSkips: config.blitzPenaltyAfterFreeSkips,
          lastWordText: snap.currentWord.text,
        })
      } else {
        result = calculateClassicTurnResult({
          team: snap.activeTeam,
          mode: config.mode,
          word: snap.currentWord,
          guessed: opts.guessed,
          challenge: snap.currentChallenge,
          challengeAccepted: snap.challengeAccepted,
          challengeCompleted:
            opts.guessed && snap.challengeAccepted && !snap.challengeBroken,
          foulCount: snap.foulCount,
        })
      }

      setTeams((prev) => applyTurnResultToTeams(prev, result))
      setHistory((prev) => [
        ...prev,
        {
          id: historySeqRef.current++,
          round: snap.roundNumber,
          isTiebreaker: snap.isTiebreaker,
          teamId: snap.activeTeam.id,
          teamName: snap.activeTeam.name,
          teamColorId: snap.activeTeam.colorId,
          mode: config.mode,
          wordText: snap.currentWord!.text,
          categoryLabel: getCategoryLabel(snap.currentWord!.category),
          difficulty: snap.currentWord!.difficulty,
          guessed: result.guessed,
          basePoints: result.basePoints,
          challengeTitle: result.challengeTitle,
          challengeBonus: result.challengeBonus,
          foulCount: result.foulCount,
          skipPenalty: result.skipPenalty,
          blitzGuessedCount: result.blitzGuessedCount,
          netPoints: result.netPoints,
        },
      ])
      setLastResult(result)
      setIsPaused(false)
      setRefereePeek(false)
      setPhase('summary')

      if (opts.timedOut) {
        sound.playTimeUp()
        triggerFlash('red')
        triggerCutIn('پایان زمان!', '時間切れ', 'amber')
      } else if (result.guessed && config.mode !== 'blitz') {
        sound.playPantomimeSuccess(result.basePoints >= 6 ? 4 : 2)
        triggerFlash('green')
        if (result.challengeBonus > 0) {
          triggerCutIn('چالش کامل!', '覚醒', 'violet')
        } else if (result.basePoints >= 6) {
          triggerCutIn('شاهکار! +۶', '伝説', 'amber')
        }
      } else if (config.mode === 'blitz') {
        sound.playTimeUp()
      } else {
        sound.playFoulBuzzer()
        triggerFlash('red')
      }
    },
    [config.blitzPenaltyAfterFreeSkips, config.mode, triggerCutIn, triggerFlash],
  )

  // Countdown interval during active play (zero set-state-in-effect warnings)
  useEffect(() => {
    if (phase !== 'playing' || isPaused) return
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval)
          // Schedule finalize outside state updater cleanly
          window.setTimeout(() => finalizeTurn({ guessed: false, timedOut: true }), 0)
          return 0
        }
        const next = prev - 1
        if (next <= 10) {
          sound.playTimerTick(next)
        }
        return next
      })
    }, 1000)

    return () => window.clearInterval(interval)
  }, [phase, isPaused, finalizeTurn])

  const drawWordForTurn = useCallback(
    (excludeId?: string): PantomimeWord => {
      const picked = pickNextWord({
        enabledCategories: config.enabledCategories,
        category: config.mode === 'blitz' ? 'random' : selectedCategory,
        difficulty: config.mode === 'blitz' ? 'any' : selectedDifficulty,
        seenIds,
        excludeId,
      })
      setSeenIds(picked.nextSeenIds)
      saveSeenWordIds(picked.nextSeenIds)
      return picked.word
    },
    [
      config.enabledCategories,
      config.mode,
      seenIds,
      selectedCategory,
      selectedDifficulty,
    ],
  )

  const handlePrepareReveal = () => {
    sound.playSelect()
    const word = drawWordForTurn()
    setCurrentWord(word)
    setWordRevealed(false)
    setRerollUsed(false)
    setRefereePeek(false)
    setChallengeBroken(false)
    setFoulCount(0)
    setBlitzGuessed(0)
    setBlitzSkipped(0)
    setSecondsLeft(config.turnSeconds)
    setIsPaused(false)
    setPhase('reveal')
  }

  const handleRerollWord = () => {
    if (rerollUsed || !currentWord) return
    sound.playCard()
    const next = drawWordForTurn(currentWord.id)
    setCurrentWord(next)
    setRerollUsed(true)
  }

  const handleStartTimer = () => {
    sound.playTimerStart()
    setRefereePeek(config.mode === 'blitz') // In Blitz actor reads screen live
    setIsPaused(false)
    setSecondsLeft(config.turnSeconds)
    setPhase('playing')
  }

  const handleFoul = () => {
    sound.playFoulBuzzer()
    setFoulCount((c) => c + 1)
    triggerFlash('red')
    triggerCutIn('خطا! -۱', '反則', 'crimson')
  }

  const handleBlitzCorrect = () => {
    if (!currentWord) return
    const nextCombo = blitzGuessed + 1
    sound.playPantomimeSuccess(nextCombo)
    triggerFlash('green')
    setBlitzGuessed(nextCombo)
    if (nextCombo === 5 || (nextCombo > 5 && nextCombo % 3 === 0)) {
      triggerCutIn('رگبار کلمه!', '連撃', 'cyan')
    }
    const next = drawWordForTurn(currentWord.id)
    setCurrentWord(next)
  }

  const handleBlitzSkip = () => {
    if (!currentWord) return
    sound.playSelect()
    const nextSkipped = blitzSkipped + 1
    setBlitzSkipped(nextSkipped)
    if (
      config.blitzPenaltyAfterFreeSkips &&
      nextSkipped > BLITZ_FREE_SKIPS
    ) {
      triggerFlash('red')
    }
    const next = drawWordForTurn(currentWord.id)
    setCurrentWord(next)
  }

  const handleNextTurn = () => {
    sound.playSelect()
    const nextCursor = queueCursor + 1
    if (nextCursor < turnQueue.length) {
      setQueueCursor(nextCursor)
      setSelectedCategory('random')
      setCurrentChallenge(
        config.mode === 'challenge'
          ? pickRandomChallenge(currentChallenge?.id)
          : null,
      )
      setChallengeAccepted(config.mode === 'challenge')
      setChallengeBroken(false)
      setPhase('select')
      return
    }

    // End of round!
    if (!isTiebreaker && roundNumber < config.roundsPerTeam) {
      setRoundNumber((r) => r + 1)
      setQueueCursor(0)
      setSelectedCategory('random')
      setCurrentChallenge(
        config.mode === 'challenge'
          ? pickRandomChallenge(currentChallenge?.id)
          : null,
      )
      setChallengeAccepted(config.mode === 'challenge')
      setChallengeBroken(false)
      setPhase('select')
      return
    }

    // End of match (or end of tiebreaker round)
    const ties = getTiedFirstPlaceTeamIds(teams)
    if (ties.length === 0) {
      sound.playPantomimeVictory()
      triggerCutIn('قهرمان دورهمی!', '決着', 'violet')
    } else {
      sound.playCheck()
    }
    setPhase('game-over')
  }

  const tiedTeamIds = useMemo(
    () => (phase === 'game-over' ? getTiedFirstPlaceTeamIds(teams) : []),
    [phase, teams],
  )

  const handleStartTiebreaker = () => {
    if (tiedTeamIds.length < 2) return
    sound.playTimerStart()
    setIsTiebreaker(true)
    setTurnQueue(tiedTeamIds)
    setQueueCursor(0)
    setRoundNumber((r) => r + 1)
    setSelectedCategory('random')
    setCurrentChallenge(
      config.mode === 'challenge' ? pickRandomChallenge() : null,
    )
    setChallengeAccepted(config.mode === 'challenge')
    setChallengeBroken(false)
    setPhase('select')
  }

  const handleRematch = () => {
    sound.playCard()
    const freshTeams = createInitialTeams(config)
    setTeams(freshTeams)
    setHistory([])
    setRoundNumber(1)
    setTurnQueue(freshTeams.map((t) => t.id))
    setQueueCursor(0)
    setIsTiebreaker(false)
    setSelectedCategory('random')
    setSelectedDifficulty('medium')
    setCurrentChallenge(
      config.mode === 'challenge' ? pickRandomChallenge() : null,
    )
    setChallengeAccepted(config.mode === 'challenge')
    setChallengeBroken(false)
    setCurrentWord(null)
    setWordRevealed(false)
    setLastResult(null)
    setConfirmExit(false)
    setShowScoreboard(false)
    setPhase('select')
  }

  // Countdown SVG ring math
  const radius = 64
  const circumference = 2 * Math.PI * radius
  const progress = Math.max(
    0,
    Math.min(1, secondsLeft / Math.max(1, config.turnSeconds)),
  )
  const dashOffset = circumference * (1 - progress)
  const isCritical = secondsLeft <= 10
  const isWarning = secondsLeft <= 20 && secondsLeft > 10
  const ringStroke = isCritical
    ? '#F43F5E'
    : isWarning
      ? '#F59E0B'
      : isAnime
        ? '#8B5CF6'
        : '#10B981'

  const freeSkipsLeft = Math.max(0, BLITZ_FREE_SKIPS - blitzSkipped)
  const currentPotentialPoints = currentWord
    ? DIFFICULTY_POINTS[currentWord.difficulty] +
      (config.mode === 'challenge' && challengeAccepted && !challengeBroken
        ? CHALLENGE_BONUS_POINTS
        : 0)
    : 0

  return (
    <div className="arena-bg relative flex h-[100dvh] w-full flex-col items-center overflow-hidden overflow-x-hidden select-none">
      {/* Screen flash feedback */}
      {flashState && (
        <div
          key={flashState.key}
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-40 ${
            flashState.kind === 'green'
              ? 'animate-panto-flash-green bg-emerald-500/45'
              : 'animate-panto-flash-red bg-rose-600/50'
          }`}
        />
      )}

      {/* Unified Column Container */}
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[460px] flex-col md:max-w-[560px]">
        {/* Compact Top Bar */}
        <header className="pt-safe w-full shrink-0 border-b border-zinc-800/80 bg-[#09090B]/95 px-2.5 pb-1.5">
          <div className="flex min-h-[36px] w-full items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmExit(true)}
                aria-label="بازگشت به هاب"
                className="flex h-8 items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2 text-[11px] font-bold text-zinc-200 active:scale-95"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">هاب</span>
              </button>
              <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#121216] px-2 py-1 text-[10px] font-extrabold text-zinc-300">
                <span className="text-emerald-400">
                  {MODE_SHORT_LABELS[config.mode]}
                </span>
                <span className="text-zinc-600">•</span>
                <span className="tabular-nums-fa">
                  {isTiebreaker
                    ? 'دور طلایی'
                    : `دور ${toPersianDigits(roundNumber)} از ${toPersianDigits(
                        config.roundsPerTeam,
                      )}`}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowScoreboard(true)}
                aria-label="جدول امتیازات"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-amber-400 active:scale-95"
              >
                <Trophy className="h-4 w-4" />
              </button>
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
            </div>
          </div>
        </header>

        {/* Compact Live Team Score Strip */}
        <div className="shrink-0 px-2.5 pt-2">
          <div className="grid auto-cols-fr grid-flow-col gap-1.5">
            {teams.map((t) => {
              const col = TEAM_COLOR_META[t.colorId]
              const isActive =
                phase !== 'game-over' && t.id === activeTeam.id
              return (
                <div
                  key={t.id}
                  className={`flex min-w-0 items-center justify-between gap-1 rounded-xl border px-2 py-1.5 transition-colors ${
                    isActive
                      ? `manga-panel-active ${col.border} ${col.bg}`
                      : 'border-zinc-800 bg-[#121216]/90 opacity-75'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${col.dot}`}
                    />
                    <span className="truncate text-[10px] font-extrabold text-zinc-100">
                      {t.name}
                    </span>
                  </div>
                  <span className="tabular-nums-fa shrink-0 font-mono text-xs font-black text-white">
                    {toPersianDigits(t.score)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Dynamic Center Stage */}
        <main
          key={shakeKey > 0 ? `panto-stage-${shakeKey}` : 'panto-stage'}
          className={`pb-safe relative flex min-h-0 flex-1 flex-col justify-between gap-2.5 px-2.5 pt-2.5 ${
            shakeKey > 0 ? 'animate-board-shake' : ''
          }`}
        >
          {/* PHASE A: SELECT CATEGORY / DIFFICULTY / CHALLENGE */}
          {phase === 'select' && (
            <>
              <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pb-1">
                <div
                  className={`manga-panel rounded-2xl border p-3.5 text-center ${activeColor.border} ${activeColor.bg}`}
                >
                  <p className="text-[11px] font-bold text-zinc-300">
                    {isTiebreaker ? 'نوبت دور طلایی (تساوی‌شکن)' : 'نوبت اجرا'}
                  </p>
                  <h2 className="mt-0.5 text-xl font-black text-white">
                    {activeTeam.name}
                  </h2>
                </div>

                {/* Challenge Card (Challenge Mode Only) */}
                {config.mode === 'challenge' && currentChallenge && (
                  <div className="manga-panel rounded-2xl border border-rose-500/45 bg-rose-950/25 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-rose-300">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>چالش ویژه (+۲ امتیاز اضافه)</span>
                        </div>
                        <p className="mt-1 text-sm font-black text-white">
                          {currentChallenge.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {currentChallenge.hint}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentChallenge(
                            pickRandomChallenge(currentChallenge.id),
                          )
                        }
                        aria-label="تغییر چالش"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 active:scale-95"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChallengeAccepted((a) => !a)}
                      className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-black transition-colors active:scale-[0.98] ${
                        challengeAccepted
                          ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {challengeAccepted && <Check className="h-3.5 w-3.5" />}
                      <span>
                        {challengeAccepted
                          ? 'چالش قبول شد (+۲ امتیاز)'
                          : 'رد چالش (بازی معمولی)'}
                      </span>
                    </button>
                  </div>
                )}

                {config.mode === 'blitz' ? (
                  <div className="manga-panel flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-[#121216] p-5 text-center">
                    <Zap className="h-10 w-10 text-amber-400" />
                    <h3 className="text-base font-black text-white">
                      رگبار {toPersianDigits(config.turnSeconds)} ثانیه‌ای
                    </h3>
                    <p className="max-w-xs text-xs leading-6 text-zinc-400">
                      تا می‌تونید کلمه حدس بزنید! هر کلمه درست ۱+ امتیاز،{' '}
                      {toPersianDigits(BLITZ_FREE_SKIPS)} رد رایگان دارید.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Category Picker */}
                    <div className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-3">
                      <div className="mb-2 text-[11px] font-extrabold text-zinc-300">
                        انتخاب دسته‌بندی
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('random')}
                          className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-black transition-colors active:scale-95 ${
                            selectedCategory === 'random'
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                          }`}
                        >
                          شانسی (تصادفی)
                        </button>
                        {config.enabledCategories.map((catId) => {
                          const cat = CATEGORY_MAP[catId]
                          const active = selectedCategory === catId
                          return (
                            <button
                              key={catId}
                              type="button"
                              onClick={() => setSelectedCategory(catId)}
                              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95 ${
                                active
                                  ? cat.chipActive
                                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                              }`}
                            >
                              {cat.shortLabel}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Difficulty Picker */}
                    <div className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-3">
                      <div className="mb-2 text-[11px] font-extrabold text-zinc-300">
                        درجه سختی
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['easy', 'medium', 'hard'] as const).map((diff) => {
                          const active = selectedDifficulty === diff
                          const pts = DIFFICULTY_POINTS[diff]
                          const tone =
                            diff === 'easy'
                              ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                              : diff === 'medium'
                                ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                                : 'border-rose-500 bg-rose-500/20 text-rose-200'
                          return (
                            <button
                              key={diff}
                              type="button"
                              onClick={() => setSelectedDifficulty(diff)}
                              className={`flex flex-col items-center justify-center rounded-xl border py-2.5 transition-colors active:scale-95 ${
                                active
                                  ? tone
                                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                              }`}
                            >
                              <span className="text-xs font-black">
                                {DIFFICULTY_LABELS[diff]}
                              </span>
                              <span className="tabular-nums-fa mt-0.5 text-[10px] font-bold opacity-85">
                                +{toPersianDigits(pts)} امتیاز
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handlePrepareReveal}
                className="manga-btn flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 shadow-lg active:scale-[0.98]"
              >
                <span>دریافت کلمه</span>
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
            </>
          )}

          {/* PHASE B: PRIVACY REVEAL */}
          {phase === 'reveal' && currentWord && (
            <>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
                {!wordRevealed ? (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playCard()
                      setWordRevealed(true)
                    }}
                    className={`manga-panel flex w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-6 py-12 text-center active:scale-[0.98] ${activeColor.border} bg-[#121216]`}
                  >
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900">
                      <Eye className="h-8 w-8 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-zinc-400">
                        گوشی را به بازیگر{' '}
                        <span className="font-black text-white">
                          {activeTeam.name}
                        </span>{' '}
                        بدهید
                      </p>
                      <p className="mt-2 text-lg font-black text-emerald-300">
                        لمس برای نمایش کلمه
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="animate-modal-enter manga-panel flex w-full flex-col items-center gap-3 rounded-3xl border border-zinc-700 bg-[#121216] px-5 py-7 text-center shadow-2xl">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                          CATEGORY_MAP[currentWord.category].chipActive
                        }`}
                      >
                        {CATEGORY_MAP[currentWord.category].label}
                      </span>
                      {config.mode !== 'blitz' && (
                        <span className="tabular-nums-fa rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                          +{toPersianDigits(DIFFICULTY_POINTS[currentWord.difficulty])}{' '}
                          امتیاز
                        </span>
                      )}
                    </div>

                    <div className="my-2 text-2xl font-black leading-10 text-white sm:text-3xl">
                      {currentWord.text}
                    </div>

                    {config.mode === 'challenge' &&
                      challengeAccepted &&
                      currentChallenge && (
                        <div className="w-full rounded-xl border border-rose-500/45 bg-rose-500/12 px-3 py-2 text-xs font-extrabold text-rose-200">
                          چالش: {currentChallenge.title} (+۲)
                        </div>
                      )}

                    <button
                      type="button"
                      disabled={rerollUsed}
                      onClick={handleRerollWord}
                      className="mt-1 flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 active:scale-95 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        {rerollUsed
                          ? 'تعویض کلمه استفاده شد'
                          : 'تعویض کلمه (۱ بار رایگان)'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!wordRevealed}
                onClick={handleStartTimer}
                className="manga-btn flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 shadow-lg active:scale-[0.98] disabled:opacity-40"
              >
                <Play className="h-4.5 w-4.5 fill-current" />
                <span>شروع تایمر!</span>
              </button>
            </>
          )}

          {/* PHASE C: ACTIVE COUNTDOWN & REFEREE CONTROLS */}
          {phase === 'playing' && currentWord && (
            <>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
                {/* Circular Countdown Ring */}
                <div className="relative flex h-40 w-40 items-center justify-center">
                  <svg
                    viewBox="0 0 156 156"
                    className="h-full w-full -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="78"
                      cy="78"
                      r={radius}
                      fill="none"
                      stroke="#1F1F26"
                      strokeWidth="10"
                    />
                    <circle
                      cx="78"
                      cy="78"
                      r={radius}
                      fill="none"
                      stroke={ringStroke}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-[stroke-dashoffset,stroke] duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span
                      className={`tabular-nums-fa font-mono text-3xl font-black tracking-tight ${
                        isCritical
                          ? 'animate-pulse text-rose-400'
                          : isWarning
                            ? 'text-amber-300'
                            : 'text-white'
                      }`}
                    >
                      {formatTimerSeconds(secondsLeft)}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold text-zinc-400">
                      {isPaused ? 'متوقف شد' : activeTeam.name}
                    </span>
                  </div>
                </div>

                {/* Word Peek Pill (hidden by default in Classic/Challenge, visible in Blitz) */}
                {config.mode === 'blitz' ? (
                  <div className="manga-panel w-full rounded-2xl border border-zinc-700 bg-[#121216] px-4 py-4 text-center">
                    <div className="mb-1 flex items-center justify-center gap-2 text-[10px] font-bold text-zinc-400">
                      <span>{CATEGORY_MAP[currentWord.category].label}</span>
                      <span className="text-zinc-600">•</span>
                      <span className="tabular-nums-fa text-emerald-300">
                        {toPersianDigits(blitzGuessed)} کلمه درست
                      </span>
                    </div>
                    <p className="text-xl font-black leading-8 text-white sm:text-2xl">
                      {currentWord.text}
                    </p>
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    <button
                      type="button"
                      onClick={() => setRefereePeek((p) => !p)}
                      className="manga-panel flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-[#121216] px-4 py-3 text-center active:scale-[0.99]"
                    >
                      {refereePeek ? (
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-base font-black text-white">
                            {currentWord.text}
                          </span>
                          <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-500">
                            <EyeOff className="h-3 w-3" />
                            لمس برای مخفی کردن
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-300">
                          <Eye className="h-4 w-4 text-amber-400" />
                          <span>مشاهده کلمه (داور)</span>
                        </div>
                      )}
                    </button>

                    {config.mode === 'challenge' &&
                      challengeAccepted &&
                      currentChallenge && (
                        <button
                          type="button"
                          onClick={() => setChallengeBroken((b) => !b)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-bold transition-colors ${
                            challengeBroken
                              ? 'border-zinc-700 bg-zinc-900 text-zinc-400'
                              : 'border-rose-500/45 bg-rose-500/12 text-rose-200'
                          }`}
                        >
                          <span className="truncate">
                            چالش: {currentChallenge.title}
                          </span>
                          <span className="shrink-0 font-black">
                            {challengeBroken ? 'نقض شد (۰+)' : 'فعال (+۲)'}
                          </span>
                        </button>
                      )}
                  </div>
                )}

                {/* Pause & Foul Row */}
                <div className="grid w-full grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSelect()
                      setIsPaused((p) => !p)
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-[#121216] py-2.5 text-xs font-extrabold text-zinc-200 active:scale-95"
                  >
                    {isPaused ? (
                      <>
                        <Play className="h-4 w-4 text-emerald-400" />
                        <span>ادامه</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-4 w-4 text-amber-400" />
                        <span>توقف</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleFoul}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/35 py-2.5 text-xs font-extrabold text-rose-200 active:scale-95"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>ثبت خطا (-۱)</span>
                    {foulCount > 0 && (
                      <span className="tabular-nums-fa rounded-md bg-rose-500 px-1.5 font-mono text-[10px] font-black text-white">
                        {toPersianDigits(foulCount)}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Primary Referee Action Buttons */}
              <div className="shrink-0 space-y-2">
                {config.mode === 'blitz' ? (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handleBlitzCorrect}
                      className="manga-btn col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 active:scale-[0.98]"
                    >
                      <Check className="h-5 w-5" />
                      <span>درست! (+۱)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBlitzSkip}
                      className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/50 bg-amber-500/12 py-2 text-amber-200 active:scale-95"
                    >
                      <div className="flex items-center gap-1 text-xs font-black">
                        <SkipForward className="h-3.5 w-3.5" />
                        <span>رد</span>
                      </div>
                      <span className="tabular-nums-fa text-[9px] font-bold opacity-85">
                        {freeSkipsLeft > 0
                          ? `${toPersianDigits(freeSkipsLeft)} رایگان`
                          : config.blitzPenaltyAfterFreeSkips
                            ? '-۱ امتیاز'
                            : 'آزاد'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => finalizeTurn({ guessed: true })}
                      className="manga-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 active:scale-[0.98]"
                    >
                      <Check className="h-5 w-5" />
                      <span>
                        حدس زدن! (+{toPersianDigits(currentPotentialPoints)})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => finalizeTurn({ guessed: false })}
                      aria-label="انصراف"
                      className="flex items-center justify-center gap-1 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 text-xs font-bold text-zinc-300 active:scale-95"
                    >
                      <X className="h-4 w-4" />
                      <span>انصراف</span>
                    </button>
                  </div>
                )}

                {config.mode === 'blitz' && (
                  <button
                    type="button"
                    onClick={() => finalizeTurn({ guessed: blitzGuessed > 0 })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950/70 py-1.5 text-[11px] font-bold text-zinc-400 active:scale-95"
                  >
                    پایان نوبت
                  </button>
                )}
              </div>
            </>
          )}

          {/* PHASE D: TURN SUMMARY */}
          {phase === 'summary' && lastResult && (
            <>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
                <div className="animate-modal-enter manga-panel w-full rounded-3xl border border-zinc-700 bg-[#121216] p-5 text-center shadow-2xl">
                  <span
                    className={`inline-flex rounded-full border px-3 py-0.5 text-[11px] font-extrabold ${
                      lastResult.netPoints > 0
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : lastResult.netPoints < 0
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    نتیجه نوبت {lastResult.teamName}
                  </span>

                  <div
                    className={`tabular-nums-fa mt-3 font-mono text-4xl font-black ${
                      lastResult.netPoints > 0
                        ? 'text-emerald-400'
                        : lastResult.netPoints < 0
                          ? 'text-rose-400'
                          : 'text-zinc-300'
                    }`}
                  >
                    {lastResult.netPoints > 0
                      ? `+${toPersianDigits(lastResult.netPoints)}`
                      : toPersianDigits(lastResult.netPoints)}
                  </div>

                  {lastResult.mode !== 'blitz' && (
                    <p className="mt-1 text-xs font-bold text-zinc-300">
                      کلمه: <span className="text-white">{lastResult.wordText}</span>
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs">
                    {lastResult.mode === 'blitz' ? (
                      <>
                        <div className="flex justify-between">
                          <span className="text-zinc-400">کلمات درست</span>
                          <span className="tabular-nums-fa font-bold text-emerald-300">
                            +{toPersianDigits(lastResult.blitzGuessedCount)}
                          </span>
                        </div>
                        {lastResult.skipPenalty > 0 && (
                          <div className="flex justify-between">
                            <span className="text-zinc-400">جریمه رد اضافی</span>
                            <span className="tabular-nums-fa font-bold text-rose-300">
                              -{toPersianDigits(lastResult.skipPenalty)}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex justify-between">
                        <span className="text-zinc-400">امتیاز کلمه</span>
                        <span className="tabular-nums-fa font-bold text-emerald-300">
                          +{toPersianDigits(lastResult.basePoints)}
                        </span>
                      </div>
                    )}

                    {lastResult.challengeBonus > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-400">پاداش چالش</span>
                        <span className="tabular-nums-fa font-bold text-amber-300">
                          +{toPersianDigits(lastResult.challengeBonus)}
                        </span>
                      </div>
                    )}

                    {lastResult.foulCount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-400">جریمه خطا</span>
                        <span className="tabular-nums-fa font-bold text-rose-300">
                          -{toPersianDigits(lastResult.foulCount)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between border-t border-zinc-800 pt-2 font-black">
                      <span className="text-zinc-300">مجموع امتیاز</span>
                      <span className="tabular-nums-fa text-white">
                        {toPersianDigits(lastResult.previousScore)} ←{' '}
                        {toPersianDigits(lastResult.newScore)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextTurn}
                className="manga-btn flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 active:scale-[0.98]"
              >
                <span>
                  {queueCursor + 1 < turnQueue.length
                    ? 'نوبت تیم بعدی'
                    : !isTiebreaker && roundNumber < config.roundsPerTeam
                      ? `شروع دور ${toPersianDigits(roundNumber + 1)}`
                      : 'مشاهده نتایج نهایی'}
                </span>
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
            </>
          )}

          {/* Manga Impact Frame & Cut-In */}
          {isAnime && impactFlashKey > 0 && (
            <div
              key={`panto-impact-${impactFlashKey}`}
              aria-hidden="true"
              className="animate-impact-frame pointer-events-none absolute inset-0 z-50 bg-[#FAFAFA]/80 mix-blend-difference"
            />
          )}
          {isAnime && <AnimeCutIn event={cutInEvent} />}
        </main>
      </div>

      {/* Modals */}
      {showScoreboard && (
        <PantomimeScoreboardModal
          teams={teams}
          history={history}
          onClose={() => setShowScoreboard(false)}
        />
      )}

      {confirmExit && (
        <PantomimeConfirmModal
          title="خروج از مسابقه؟"
          description="با بازگشت به هاب، امتیازهای فعلی ذخیره نمی‌شود."
          confirmLabel="خروج به هاب"
          onConfirm={onBackToHub}
          onCancel={() => setConfirmExit(false)}
        />
      )}

      {phase === 'game-over' && (
        <PantomimeGameOverModal
          teams={teams}
          tiedTeamIds={tiedTeamIds}
          onTiebreaker={handleStartTiebreaker}
          onRematch={handleRematch}
          onSettings={onOpenSettings}
        />
      )}
    </div>
  )
}
