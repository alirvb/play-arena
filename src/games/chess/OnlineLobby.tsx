import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess, type Color } from 'chess.js'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Link2,
  Loader2,
  LogIn,
  PlusCircle,
  Share2,
  User,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react'
import { isSupabaseConfigured } from '../../lib/supabase'
import { sound } from '../../utils/sound'
import {
  createRoomChannel,
  generateRoomCode,
  getOrCreateClientId,
  isValidRoomCode,
  type OnlineBroadcastPayload,
  type OnlineChannelHandle,
  type OnlineMatchSnapshot,
  type OnlinePresenceMeta,
} from './online'
import { createInitialTacticalState } from './rules'
import {
  DEFAULT_NICKNAME,
  MODE_LABELS_FA,
  type ChessConfig,
  type GameMode,
  type PlayerColorChoice,
  type TimeControl,
} from './types'
import {
  loadNickname,
  otherColor,
  saveNickname,
} from './utils'

interface OnlineLobbyProps {
  config: ChessConfig
  initialRoomCode?: string | null
  muted: boolean
  onToggleMute: () => void
  onConfigChange: (next: ChessConfig) => void
  onBack: () => void
  onMatchReady: (
    snapshot: OnlineMatchSnapshot,
    handle: OnlineChannelHandle,
  ) => void
}

const LOBBY_MODES: readonly GameMode[] = ['classic', 'fog', 'cards']
const LOBBY_TIMES: readonly { value: TimeControl; label: string }[] = [
  { value: 0, label: 'نامحدود' },
  { value: 180, label: '۳ د' },
  { value: 300, label: '۵ د' },
  { value: 600, label: '۱۰ د' },
]
const LOBBY_COLORS: readonly { value: PlayerColorChoice; label: string }[] = [
  { value: 'w', label: 'سفید' },
  { value: 'b', label: 'سیاه' },
  { value: 'random', label: 'تصادفی' },
]

type LobbyTab = 'host' | 'join'
type LobbyStatus = 'idle' | 'hosting' | 'joining' | 'error'

function resolveHostColor(choice: PlayerColorChoice): Color {
  if (choice === 'random') return Math.random() < 0.5 ? 'w' : 'b'
  return choice
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function OnlineLobby({
  config,
  initialRoomCode = null,
  muted,
  onToggleMute,
  onConfigChange,
  onBack,
  onMatchReady,
}: OnlineLobbyProps) {
  const [tab, setTab] = useState<LobbyTab>(() =>
    initialRoomCode ? 'join' : 'host',
  )
  const [nickname, setNickname] = useState<string>(() => loadNickname())
  const [joinCode, setJoinCode] = useState<string>(() =>
    initialRoomCode && isValidRoomCode(initialRoomCode) ? initialRoomCode : '',
  )
  const [hostCode, setHostCode] = useState<string>('')
  const [status, setStatus] = useState<LobbyStatus>(() =>
    initialRoomCode && isValidRoomCode(initialRoomCode)
      ? isSupabaseConfigured
        ? 'joining'
        : 'error'
      : 'idle',
  )
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    initialRoomCode && isValidRoomCode(initialRoomCode) && !isSupabaseConfigured
      ? 'اتصال به سرور آنلاین پیکربندی نشده است.'
      : null,
  )
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null)
  const [channelReady, setChannelReady] = useState<boolean>(false)

  const handleRef = useRef<OnlineChannelHandle | null>(null)
  const handedOffRef = useRef<boolean>(false)
  const retryTimerRef = useRef<number | null>(null)
  const pairedGuestRef = useRef<string | null>(null)
  const autoJoinedRef = useRef<boolean>(false)
  const clientIdRef = useRef<string>(getOrCreateClientId())

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearInterval(retryTimerRef.current)
      retryTimerRef.current = null
    }
  }, [])

  const teardownChannel = useCallback(() => {
    clearRetryTimer()
    if (handleRef.current && !handedOffRef.current) {
      handleRef.current.destroy()
      handleRef.current = null
    }
    pairedGuestRef.current = null
    setChannelReady(false)
  }, [clearRetryTimer])

  useEffect(() => {
    return () => {
      teardownChannel()
      if (!handedOffRef.current) {
        autoJoinedRef.current = false
      }
    }
  }, [teardownChannel])

  const getCleanNickname = useCallback(() => {
    const clean = nickname.trim().slice(0, 20) || DEFAULT_NICKNAME
    saveNickname(clean)
    return clean
  }, [nickname])

  const startHosting = useCallback(() => {
    if (!isSupabaseConfigured) {
      setErrorMsg('اتصال به سرور آنلاین پیکربندی نشده است.')
      setStatus('error')
      return
    }

    teardownChannel()
    handedOffRef.current = false
    setErrorMsg(null)
    setStatus('hosting')

    const code = generateRoomCode()
    setHostCode(code)
    const myName = getCleanNickname()
    const clientId = clientIdRef.current
    const hostColor = resolveHostColor(config.playerColor)
    const guestColor = otherColor(hostColor)
    const freshChess = new Chess()
    const initialFen = freshChess.fen()
    const initialTactical = createInitialTacticalState()
    const initialClocks: Record<Color, number> = {
      w: config.timeControl * 1000,
      b: config.timeControl * 1000,
    }

    const handle = createRoomChannel({
      roomCode: code,
      clientId,
      role: 'host',
      nickname: myName,
      onStatusChange: (st) => {
        if (st === 'SUBSCRIBED') {
          setChannelReady(true)
        } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
          setErrorMsg('خطا در اتصال به کانال آنلاین. دوباره تلاش کنید.')
          setStatus('error')
          teardownChannel()
        }
      },
      onPresenceSync: () => {
        // Host waits for join_request handshake
      },
      onMessage: (msg: OnlineBroadcastPayload) => {
        if (msg.type !== 'join_request') return

        // Guard against a 3rd player hijacking a paired room
        if (pairedGuestRef.current && pairedGuestRef.current !== msg.senderId) {
          const active = handleRef.current
          if (active) {
            void active.send({
              type: 'room_full',
              senderId: clientId,
              targetId: msg.senderId,
            })
          }
          return
        }

        const active = handleRef.current
        if (!active) return

        pairedGuestRef.current = msg.senderId
        const guestName = msg.nickname.trim().slice(0, 20) || 'حریف'

        const startPayload: OnlineBroadcastPayload = {
          type: 'match_start',
          senderId: clientId,
          targetId: msg.senderId,
          mode: config.mode,
          timeControl: config.timeControl,
          hostColor,
          guestColor,
          hostName: myName,
          guestName,
          hostClientId: clientId,
          fen: initialFen,
          tactical: initialTactical,
          clocksMs: initialClocks,
          clockStarted: false,
          lastMove: null,
          moveCount: 0,
          historyLen: 0,
          isReconnect: false,
        }

        void active.send(startPayload)
        sound.playPing()
        handedOffRef.current = true
        onMatchReady(
          {
            roomCode: code,
            role: 'host',
            myColor: hostColor,
            opponentColor: guestColor,
            myName,
            opponentName: guestName,
            opponentClientId: msg.senderId,
            mode: config.mode,
            timeControl: config.timeControl,
            fen: initialFen,
            tactical: initialTactical,
            clocksMs: initialClocks,
            clockStarted: false,
            lastMove: null,
            moveCount: 0,
            historyLen: 0,
          },
          active,
        )
      },
    })

    if (!handle) {
      setErrorMsg('سرویس آنلاین در دسترس نیست.')
      setStatus('error')
      return
    }
    handleRef.current = handle
  }, [
    config.mode,
    config.playerColor,
    config.timeControl,
    getCleanNickname,
    onMatchReady,
    teardownChannel,
  ])

  const joinRoomByCode = useCallback(
    (rawCode: string) => {
      const code = rawCode.replace(/\D/g, '').slice(0, 4)
      if (!isValidRoomCode(code)) {
        setErrorMsg('لطفاً یک کد ۴ رقمی معتبر وارد کنید.')
        setStatus('error')
        return
      }
      if (!isSupabaseConfigured) {
        setErrorMsg('اتصال به سرور آنلاین پیکربندی نشده است.')
        setStatus('error')
        return
      }

      teardownChannel()
      handedOffRef.current = false
      setErrorMsg(null)
      setStatus('joining')
      setJoinCode(code)

      const myName = getCleanNickname()
      const clientId = clientIdRef.current
      let resolved = false
      let attempts = 0

      const sendJoinRequest = (h: OnlineChannelHandle) => {
        void h.send({
          type: 'join_request',
          senderId: clientId,
          nickname: myName,
          timestamp: Date.now(),
        })
      }

      const checkCapacityAndFail = (members: OnlinePresenceMeta[]) => {
        const others = members.filter((m) => m.clientId !== clientId)
        if (others.length >= 2 && !resolved) {
          resolved = true
          clearRetryTimer()
          setErrorMsg('اتاق پر است (ظرفیت ۲ نفر تکمیل شده).')
          setStatus('error')
          teardownChannel()
          return true
        }
        return false
      }

      const handle = createRoomChannel({
        roomCode: code,
        clientId,
        role: 'guest',
        nickname: myName,
        onStatusChange: (st) => {
          if (st === 'SUBSCRIBED') {
            setChannelReady(true)
            // Brief check after subscribe before sending join_request
            window.setTimeout(() => {
              const active = handleRef.current
              if (resolved || !active) return
              if (checkCapacityAndFail(active.getPresenceMembers())) return
              sendJoinRequest(active)
              attempts = 1
              retryTimerRef.current = window.setInterval(() => {
                const current = handleRef.current
                if (resolved || current !== active || !current) {
                  clearRetryTimer()
                  return
                }
                if (attempts >= 10) {
                  resolved = true
                  clearRetryTimer()
                  setErrorMsg('اتاق پیدا نشد یا میزبان آنلاین نیست.')
                  setStatus('error')
                  teardownChannel()
                  return
                }
                attempts += 1
                sendJoinRequest(current)
              }, 1400)
            }, 180)
          } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
            if (!resolved) {
              resolved = true
              setErrorMsg('خطا در اتصال به سرور آنلاین.')
              setStatus('error')
              teardownChannel()
            }
          }
        },
        onPresenceSync: (members) => {
          if (resolved) return
          checkCapacityAndFail(members)
        },
        onMessage: (msg: OnlineBroadcastPayload) => {
          if (resolved) return
          if (msg.type === 'room_full' && msg.targetId === clientId) {
            resolved = true
            setErrorMsg('اتاق پر است (ظرفیت ۲ نفر تکمیل شده).')
            setStatus('error')
            teardownChannel()
            return
          }
          if (msg.type === 'match_start' && msg.targetId === clientId) {
            const active = handleRef.current
            if (!active) return
            resolved = true
            clearRetryTimer()
            sound.playPing()
            handedOffRef.current = true
            onMatchReady(
              {
                roomCode: code,
                role: 'guest',
                myColor: msg.guestColor,
                opponentColor: msg.hostColor,
                myName,
                opponentName: msg.hostName,
                opponentClientId: msg.hostClientId,
                mode: msg.mode,
                timeControl: msg.timeControl,
                fen: msg.fen,
                tactical: msg.tactical,
                clocksMs: msg.clocksMs,
                clockStarted: msg.clockStarted,
                lastMove: msg.lastMove,
                moveCount: msg.moveCount,
                historyLen: msg.historyLen,
                isReconnect: msg.isReconnect,
              },
              active,
            )
          }
        },
      })

      if (!handle) {
        setErrorMsg('سرویس آنلاین در دسترس نیست.')
        setStatus('error')
        return
      }
      handleRef.current = handle
    },
    [
      clearRetryTimer,
      getCleanNickname,
      onMatchReady,
      teardownChannel,
    ],
  )

  // Auto-join when arriving via ?room=XXXX invite URL
  useEffect(() => {
    if (
      autoJoinedRef.current ||
      !initialRoomCode ||
      !isValidRoomCode(initialRoomCode) ||
      !isSupabaseConfigured
    ) {
      return
    }
    autoJoinedRef.current = true
    const timer = window.setTimeout(() => {
      joinRoomByCode(initialRoomCode)
    }, 0)
    return () => {
      window.clearTimeout(timer)
    }
  }, [initialRoomCode, joinRoomByCode])

  const inviteUrl =
    hostCode && typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${hostCode}`
      : ''

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    const ok = await copyText(text)
    if (ok) {
      sound.playSelect()
      setCopiedType(type)
      window.setTimeout(() => {
        setCopiedType((prev) => (prev === type ? null : prev))
      }, 1800)
    }
  }

  const handleShare = async () => {
    if (!inviteUrl) return
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'دعوت به شطرنج تاکتیکی',
          text: `بیا شطرنج بزنیم! کد اتاق: ${hostCode}`,
          url: inviteUrl,
        })
        return
      } catch {
        // User cancelled or share failed — fall back to clipboard copy
      }
    }
    await handleCopy(inviteUrl, 'link')
  }

  const handleSwitchTab = (next: LobbyTab) => {
    if (next === tab) return
    teardownChannel()
    setStatus('idle')
    setErrorMsg(null)
    setHostCode('')
    setTab(next)
    sound.playSelect()
  }

  const handleCancel = () => {
    teardownChannel()
    setStatus('idle')
    setErrorMsg(null)
    setHostCode('')
  }

  const handleBack = () => {
    teardownChannel()
    onBack()
  }

  return (
    <div className="arena-bg flex min-h-[100dvh] flex-col">
      {/* Header */}
      <header className="pt-safe sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090B]/95">
        <div className="mx-auto flex w-full max-w-[460px] items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-95"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت</span>
          </button>

          <div className="text-center">
            <h1 className="text-sm font-extrabold text-zinc-100">لابی آنلاین</h1>
            <p className="text-[10px] text-zinc-500">اتصال مستقیم با کد ۴ رقمی</p>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'فعال کردن صدا' : 'قطع صدا'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 active:scale-95"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-zinc-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col gap-4 px-4 py-5 pb-10">
        {!isSupabaseConfigured && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-6 text-amber-200">
            <div className="mb-1 flex items-center gap-2 font-extrabold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>سرور آنلاین پیکربندی نشده است</span>
            </div>
            <p className="text-[11px] text-amber-200/85">
              برای فعال‌سازی بازی آنلاین، متغیرهای محیطی{' '}
              <code dir="ltr" className="font-mono text-amber-100">
                VITE_SUPABASE_URL
              </code>{' '}
              و{' '}
              <code dir="ltr" className="font-mono text-amber-100">
                VITE_SUPABASE_PUBLISHABLE_KEY
              </code>{' '}
              را تنظیم کنید.
            </p>
          </div>
        )}

        {/* Nickname Card */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <label
            htmlFor="arena-nickname"
            className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-300"
          >
            <User className="h-3.5 w-3.5 text-emerald-400" />
            <span>نام نمایشی (اختیاری)</span>
          </label>
          <input
            id="arena-nickname"
            type="text"
            maxLength={20}
            value={nickname}
            disabled={status === 'hosting' || status === 'joining'}
            onChange={(e) => {
              setNickname(e.target.value)
              saveNickname(e.target.value)
            }}
            placeholder={DEFAULT_NICKNAME}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-semibold text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/70 focus:outline-none disabled:opacity-60"
          />
        </section>

        {/* Host / Join Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-[#121216] p-1.5">
          <button
            type="button"
            onClick={() => handleSwitchTab('host')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-colors ${
              tab === 'host'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            <span>ساخت اتاق جدید</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('join')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-colors ${
              tab === 'join'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <LogIn className="h-4 w-4" />
            <span>ورود با کد ۴ رقمی</span>
          </button>
        </div>

        {/* HOST TAB */}
        {tab === 'host' && (
          <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
            {/* Interactive match settings */}
            <div className="mb-4 space-y-2.5">
              <div>
                <div className="mb-1 text-[10px] font-bold text-zinc-400">
                  حالت بازی
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LOBBY_MODES.map((m) => {
                    const active = config.mode === m
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={status === 'hosting'}
                        onClick={() => {
                          sound.playSelect()
                          onConfigChange({ ...config, mode: m })
                        }}
                        className={`rounded-xl border py-1.5 text-[11px] font-bold transition-colors active:scale-[0.98] disabled:opacity-55 ${
                          active
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        {MODE_LABELS_FA[m]}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold text-zinc-400">
                  زمان مسابقه
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {LOBBY_TIMES.map((opt) => {
                    const active = config.timeControl === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={status === 'hosting'}
                        onClick={() => {
                          sound.playSelect()
                          onConfigChange({ ...config, timeControl: opt.value })
                        }}
                        className={`rounded-xl border py-1.5 text-[11px] font-bold transition-colors active:scale-[0.98] disabled:opacity-55 ${
                          active
                            ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold text-zinc-400">
                  رنگ میزبان
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LOBBY_COLORS.map((opt) => {
                    const active = config.playerColor === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={status === 'hosting'}
                        onClick={() => {
                          sound.playSelect()
                          onConfigChange({ ...config, playerColor: opt.value })
                        }}
                        className={`rounded-xl border py-1.5 text-[11px] font-bold transition-colors active:scale-[0.98] disabled:opacity-55 ${
                          active
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {status === 'hosting' && hostCode ? (
              <div className="space-y-3.5">
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 px-4 py-5 text-center">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    کد اتاق بازی
                  </div>
                  <div
                    dir="ltr"
                    className="mt-1.5 font-mono text-4xl font-black tracking-[0.28em] text-zinc-100"
                  >
                    {hostCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(hostCode, 'code')}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-zinc-950/80 px-3.5 py-1.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-zinc-900 active:scale-95"
                  >
                    {copiedType === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>کپی شد!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>کپی کد اتاق</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Invite URL */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                    <Link2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>لینک دعوت مستقیم</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      dir="ltr"
                      className="flex-1 truncate rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300"
                    >
                      {inviteUrl}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(inviteUrl, 'link')}
                      aria-label="کپی لینک دعوت"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-zinc-600 active:scale-95"
                    >
                      {copiedType === 'link' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 py-2.5 text-xs font-bold text-amber-200 transition-colors hover:border-amber-500/60 active:scale-[0.98]"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>اشتراک‌گذاری لینک دعوت</span>
                  </button>
                </div>

                {/* Waiting status */}
                <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 py-3 text-xs font-bold text-zinc-200">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>
                    {channelReady
                      ? 'در انتظار پیوستن حریف...'
                      : 'در حال اتصال به سرور...'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200"
                >
                  لغو و بستن اتاق
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-zinc-400">
                  یک کد ۴ رقمی اختصاصی ساخته می‌شود تا دوستتان با وارد کردن کد یا
                  باز کردن لینک دعوت، مستقیم به نبرد بپیوندد.
                </p>
                <button
                  type="button"
                  disabled={!isSupabaseConfigured}
                  onClick={startHosting}
                  className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
                >
                  <Wifi className="h-4.5 w-4.5" />
                  <span>ساخت اتاق و دریافت کد</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* JOIN TAB */}
        {tab === 'join' && (
          <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
            <label
              htmlFor="arena-room-code"
              className="mb-2 block text-xs font-bold text-zinc-300"
            >
              کد ۴ رقمی اتاق میزبان
            </label>
            <input
              id="arena-room-code"
              type="text"
              inputMode="numeric"
              maxLength={4}
              dir="ltr"
              disabled={status === 'joining'}
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                if (errorMsg) {
                  setErrorMsg(null)
                  setStatus('idle')
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && joinCode.length === 4) {
                  joinRoomByCode(joinCode)
                }
              }}
              placeholder="4821"
              className="w-full rounded-2xl border border-zinc-700 bg-zinc-950 py-3.5 text-center font-mono text-3xl font-black tracking-[0.35em] text-zinc-100 placeholder:text-zinc-700 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
            />

            {status === 'joining' ? (
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 py-3 text-xs font-bold text-emerald-200">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {channelReady
                      ? `در حال پیوستن به اتاق ${joinCode}...`
                      : 'در حال برقراری ارتباط...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200"
                >
                  انصراف
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!isSupabaseConfigured || joinCode.length !== 4}
                onClick={() => joinRoomByCode(joinCode)}
                className="manga-btn mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
              >
                <LogIn className="h-4.5 w-4.5" />
                <span>ورود به بازی</span>
              </button>
            )}
          </section>
        )}

        {/* Error alert */}
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/12 px-3.5 py-2.5 text-xs font-bold text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </main>
    </div>
  )
}
