import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Link2,
  Loader2,
  LogIn,
  Play,
  PlusCircle,
  Share2,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react'
import { isSupabaseConfigured } from '../../lib/supabase'
import { sound } from '../../utils/sound'
import { DEFAULT_NICKNAME } from '../chess/types'
import { loadNickname, saveNickname, toPersianDigits } from '../chess/utils'
import {
  createSnakesRoomChannel,
  generateRoomCode,
  getOrCreateClientId,
  isValidRoomCode,
  type SnakesBroadcastPayload,
  type SnakesChannelHandle,
  type SnakesLobbyMember,
  type SnakesOnlineSnapshot,
  type SnakesPresenceMeta,
} from './online'
import { createInitialInventory } from './rules'
import {
  SNAKES_MODE_LABELS,
  SNAKES_TOKEN_PALETTES,
  TOKEN_COLOR_ORDER,
  type SnakesConfig,
  type SnakesMode,
  type SnakesPlayer,
  type SnakesRuleOptions,
} from './types'

interface SnakesOnlineLobbyProps {
  config: SnakesConfig
  initialRoomCode?: string | null
  muted: boolean
  onToggleMute: () => void
  onConfigChange: (next: SnakesConfig) => void
  onBack: () => void
  onMatchReady: (
    snapshot: SnakesOnlineSnapshot,
    handle: SnakesChannelHandle,
  ) => void
}

type LobbyTab = 'host' | 'join'
type LobbyStatus = 'idle' | 'hosting' | 'joining' | 'joined' | 'error'

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // fallback below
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

export function SnakesOnlineLobby({
  config,
  initialRoomCode = null,
  muted,
  onToggleMute,
  onConfigChange,
  onBack,
  onMatchReady,
}: SnakesOnlineLobbyProps) {
  const [tab, setTab] = useState<LobbyTab>(() =>
    initialRoomCode ? 'join' : 'host',
  )
  const [nickname, setNickname] = useState<string>(() => loadNickname())
  const [joinCode, setJoinCode] = useState<string>(() =>
    initialRoomCode && isValidRoomCode(initialRoomCode) ? initialRoomCode : '',
  )
  const [activeRoomCode, setActiveRoomCode] = useState<string>('')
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
  const [roster, setRoster] = useState<SnakesLobbyMember[]>([])
  const [syncedMode, setSyncedMode] = useState<SnakesMode>(config.mode)
  const [syncedRules, setSyncedRules] = useState<SnakesRuleOptions>(
    config.rules,
  )

  const handleRef = useRef<SnakesChannelHandle | null>(null)
  const handedOffRef = useRef<boolean>(false)
  const retryTimerRef = useRef<number | null>(null)
  const autoJoinedRef = useRef<boolean>(false)
  const clientIdRef = useRef<string>(getOrCreateClientId())

  // Mirror mutable state for host listener without stale closures
  const hostStateRef = useRef({
    mode: config.mode,
    rules: config.rules,
    roster: [] as SnakesLobbyMember[],
  })
  useEffect(() => {
    hostStateRef.current = {
      mode: config.mode,
      rules: config.rules,
      roster,
    }
  }, [config.mode, config.rules, roster])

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
    setChannelReady(false)
    setRoster([])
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
    const clean = nickname.trim().slice(0, 18) || DEFAULT_NICKNAME
    saveNickname(clean)
    return clean
  }, [nickname])

  const broadcastLobbySync = useCallback(
    (
      members: SnakesLobbyMember[],
      mode: SnakesMode,
      rules: SnakesRuleOptions,
    ) => {
      const h = handleRef.current
      if (!h) return
      void h.send({
        type: 'lobby_sync',
        senderId: h.clientId,
        mode,
        rules,
        members,
      })
    },
    [],
  )

  const reassignColors = (members: SnakesLobbyMember[]): SnakesLobbyMember[] =>
    members.map((m, idx) => ({
      ...m,
      colorId: TOKEN_COLOR_ORDER[idx % TOKEN_COLOR_ORDER.length],
    }))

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
    setActiveRoomCode(code)
    const myName = getCleanNickname()
    const clientId = clientIdRef.current
    const hostMember: SnakesLobbyMember = {
      clientId,
      nickname: myName,
      role: 'host',
      colorId: TOKEN_COLOR_ORDER[0],
      isOnline: true,
    }
    setRoster([hostMember])
    hostStateRef.current = {
      mode: config.mode,
      rules: config.rules,
      roster: [hostMember],
    }

    const handle = createSnakesRoomChannel({
      roomCode: code,
      clientId,
      role: 'host',
      nickname: myName,
      onStatusChange: (st) => {
        if (st === 'SUBSCRIBED') {
          setChannelReady(true)
        } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
          setErrorMsg('خطا در اتصال به سرور آنلاین.')
          setStatus('error')
          teardownChannel()
        }
      },
      onPresenceSync: (members: SnakesPresenceMeta[]) => {
        const onlineSet = new Set(members.map((m) => m.clientId))
        onlineSet.add(clientId)
        setRoster((prev) => {
          const updated = prev.map((m) => ({
            ...m,
            isOnline: onlineSet.has(m.clientId),
          }))
          broadcastLobbySync(
            updated,
            hostStateRef.current.mode,
            hostStateRef.current.rules,
          )
          return updated
        })
      },
      onMessage: (msg: SnakesBroadcastPayload) => {
        if (msg.type !== 'join_request') return
        const active = handleRef.current
        if (!active) return

        const currentRoster = hostStateRef.current.roster
        const existingIdx = currentRoster.findIndex(
          (m) => m.clientId === msg.senderId,
        )

        // Room cap: 4 players max
        if (existingIdx === -1 && currentRoster.length >= 4) {
          void active.send({
            type: 'room_rejected',
            senderId: clientId,
            targetId: msg.senderId,
            reason: 'full',
          })
          return
        }

        const nextMembers =
          existingIdx >= 0
            ? currentRoster.map((m, idx) =>
                idx === existingIdx
                  ? {
                      ...m,
                      nickname: msg.nickname.trim().slice(0, 18) || m.nickname,
                      isOnline: true,
                    }
                  : m,
              )
            : reassignColors([
                ...currentRoster,
                {
                  clientId: msg.senderId,
                  nickname: msg.nickname.trim().slice(0, 18) || 'بازیکن',
                  role: 'guest',
                  colorId: 'emerald',
                  isOnline: true,
                },
              ])

        hostStateRef.current.roster = nextMembers
        setRoster(nextMembers)
        sound.playPing()
        broadcastLobbySync(
          nextMembers,
          hostStateRef.current.mode,
          hostStateRef.current.rules,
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
    broadcastLobbySync,
    config.mode,
    config.rules,
    getCleanNickname,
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
      setActiveRoomCode(code)
      setJoinCode(code)

      const myName = getCleanNickname()
      const clientId = clientIdRef.current
      let resolvedLobby = false
      let attempts = 0

      const sendJoin = (h: SnakesChannelHandle) => {
        void h.send({
          type: 'join_request',
          senderId: clientId,
          nickname: myName,
          timestamp: Date.now(),
        })
      }

      const handle = createSnakesRoomChannel({
        roomCode: code,
        clientId,
        role: 'guest',
        nickname: myName,
        onStatusChange: (st) => {
          if (st === 'SUBSCRIBED') {
            setChannelReady(true)
            window.setTimeout(() => {
              const active = handleRef.current
              if (resolvedLobby || !active) return
              const others = active
                .getPresenceMembers()
                .filter((m) => m.clientId !== clientId)
              if (others.length >= 4) {
                resolvedLobby = true
                setErrorMsg('اتاق پر است (ظرفیت ۴ نفر تکمیل شده).')
                setStatus('error')
                teardownChannel()
                return
              }
              sendJoin(active)
              attempts = 1
              retryTimerRef.current = window.setInterval(() => {
                const current = handleRef.current
                if (resolvedLobby || current !== active || !current) {
                  clearRetryTimer()
                  return
                }
                if (attempts >= 9) {
                  resolvedLobby = true
                  clearRetryTimer()
                  setErrorMsg('اتاق پیدا نشد یا میزبان آنلاین نیست.')
                  setStatus('error')
                  teardownChannel()
                  return
                }
                attempts += 1
                sendJoin(current)
              }, 1400)
            }, 180)
          } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
            if (!resolvedLobby) {
              resolvedLobby = true
              setErrorMsg('خطا در اتصال به سرور آنلاین.')
              setStatus('error')
              teardownChannel()
            }
          }
        },
        onPresenceSync: () => {
          // Roster comes authoritatively from host lobby_sync
        },
        onMessage: (msg: SnakesBroadcastPayload) => {
          if (msg.type === 'room_rejected' && msg.targetId === clientId) {
            resolvedLobby = true
            clearRetryTimer()
            setErrorMsg(
              msg.reason === 'in_progress'
                ? 'بازی در حال اجراست.'
                : 'اتاق پر است (ظرفیت ۴ نفر تکمیل شده).',
            )
            setStatus('error')
            teardownChannel()
            return
          }

          if (msg.type === 'lobby_sync') {
            resolvedLobby = true
            clearRetryTimer()
            setRoster(msg.members)
            setSyncedMode(msg.mode)
            setSyncedRules(msg.rules)
            setStatus('joined')
            return
          }

          if (msg.type === 'match_start') {
            const active = handleRef.current
            if (!active) return
            const me = msg.players.find((p) => p.onlineClientId === clientId)
            if (!me) {
              setErrorMsg('بازی در حال اجراست.')
              setStatus('error')
              teardownChannel()
              return
            }
            resolvedLobby = true
            clearRetryTimer()
            sound.playPing()
            handedOffRef.current = true
            onMatchReady(
              {
                roomCode: code,
                role: 'guest',
                myClientId: clientId,
                myPlayerId: me.id,
                mode: msg.mode,
                rules: msg.rules,
                players: msg.players,
                turnIndex: msg.turnIndex,
                traps: msg.traps,
                turnCount: msg.turnCount,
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
    [clearRetryTimer, getCleanNickname, onMatchReady, teardownChannel],
  )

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
    return () => window.clearTimeout(timer)
  }, [initialRoomCode, joinRoomByCode])

  const handleHostStartMatch = () => {
    const active = handleRef.current
    if (!active || roster.length < 2) return
    const invEnabled = config.mode === 'tactical'
    const players: SnakesPlayer[] = roster.map((m, idx) => ({
      id: `p-${idx}`,
      name: m.nickname,
      colorId: TOKEN_COLOR_ORDER[idx % TOKEN_COLOR_ORDER.length],
      position: 1,
      isBot: false,
      onlineClientId: m.clientId,
      isOnline: m.isOnline,
      hasShield: false,
      inventory: createInitialInventory(invEnabled),
      consecutiveSixes: 0,
    }))

    void active.send({
      type: 'match_start',
      senderId: active.clientId,
      mode: config.mode,
      rules: config.rules,
      players,
      turnIndex: 0,
      traps: [],
      turnCount: 0,
    })

    sound.playCard()
    handedOffRef.current = true
    onMatchReady(
      {
        roomCode: activeRoomCode,
        role: 'host',
        myClientId: active.clientId,
        myPlayerId: players[0].id,
        mode: config.mode,
        rules: config.rules,
        players,
        turnIndex: 0,
        traps: [],
        turnCount: 0,
      },
      active,
    )
  }

  const updateHostMode = (mode: SnakesMode) => {
    const next = { ...config, mode }
    onConfigChange(next)
    sound.playSelect()
    if (status === 'hosting') {
      broadcastLobbySync(roster, mode, config.rules)
    }
  }

  const toggleHostRule = (key: keyof SnakesRuleOptions) => {
    const rules = { ...config.rules, [key]: !config.rules[key] }
    onConfigChange({ ...config, rules })
    sound.playSelect()
    if (status === 'hosting') {
      broadcastLobbySync(roster, config.mode, rules)
    }
  }

  const inviteUrl =
    activeRoomCode && typeof window !== 'undefined'
      ? `${window.location.origin}/?game=snakes&room=${activeRoomCode}`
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
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: 'دعوت به مار و پله تاکتیکی',
          text: `بیا مار و پله بزنیم! کد اتاق: ${activeRoomCode}`,
          url: inviteUrl,
        })
        return
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy(inviteUrl, 'link')
  }

  const handleSwitchTab = (next: LobbyTab) => {
    if (next === tab) return
    teardownChannel()
    setStatus('idle')
    setErrorMsg(null)
    setActiveRoomCode('')
    setTab(next)
    sound.playSelect()
  }

  const handleCancel = () => {
    teardownChannel()
    setStatus('idle')
    setErrorMsg(null)
    setActiveRoomCode('')
  }

  const displayRules = tab === 'host' ? config.rules : syncedRules
  const displayMode = tab === 'host' ? config.mode : syncedMode

  return (
    <div className="arena-bg flex min-h-[100dvh] flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090B]/95">
        <div className="mx-auto flex w-full max-w-[460px] items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              teardownChannel()
              onBack()
            }}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-95"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت</span>
          </button>

          <div className="text-center">
            <h1 className="text-sm font-extrabold text-zinc-100">
              لابی مار و پله
            </h1>
            <p className="text-[10px] text-zinc-500">آنلاین ۲ تا ۴ نفره</p>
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
              متغیرهای{' '}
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

        {/* Nickname */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <label
            htmlFor="snakes-nickname"
            className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-300"
          >
            <User className="h-3.5 w-3.5 text-emerald-400" />
            <span>نام نمایشی</span>
          </label>
          <input
            id="snakes-nickname"
            type="text"
            maxLength={18}
            disabled={status === 'hosting' || status === 'joining' || status === 'joined'}
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value)
              saveNickname(e.target.value)
            }}
            placeholder={DEFAULT_NICKNAME}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-semibold text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/70 focus:outline-none disabled:opacity-60"
          />
        </section>

        {/* Host / Join Tabs */}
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
            <span>ساخت اتاق</span>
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
            <span>ورود با کد</span>
          </button>
        </div>

        {/* HOST VIEW */}
        {tab === 'host' && (
          <section className="manga-panel space-y-3.5 rounded-2xl border border-zinc-800 bg-[#121216] p-4">
            {/* Inline Mode & Rule Toggles */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                {(['classic', 'tactical'] as SnakesMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateHostMode(m)}
                    className={`rounded-xl border py-2 text-xs font-bold transition-colors ${
                      config.mode === m
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
                    }`}
                  >
                    {SNAKES_MODE_LABELS[m]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['extraTurnOnSix', 'جایزه ۶'],
                    ['stompEnabled', 'له کردن'],
                    ['exactFinish', 'دقیق ۱۰۰'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleHostRule(key)}
                    className={`rounded-lg border py-1.5 text-[10px] font-bold transition-colors ${
                      config.rules[key]
                        ? 'border-amber-500/60 bg-amber-500/12 text-amber-200'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {status === 'hosting' && activeRoomCode ? (
              <div className="space-y-3">
                {/* 4-digit Room Code */}
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 px-4 py-4 text-center">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    کد اتاق بازی
                  </div>
                  <div
                    dir="ltr"
                    className="mt-1 font-mono text-4xl font-black tracking-[0.28em] text-zinc-100"
                  >
                    {activeRoomCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeRoomCode, 'code')}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-zinc-950/80 px-3 py-1.5 text-xs font-bold text-emerald-300 active:scale-95"
                  >
                    {copiedType === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>کپی شد!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>کپی کد</span>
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
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200"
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
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 py-2 text-xs font-bold text-amber-200 active:scale-[0.98]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>اشتراک‌گذاری لینک دعوت</span>
                  </button>
                </div>

                {/* Live Roster */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-zinc-300">
                    <span className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      بازیکنان ({toPersianDigits(roster.length)} از ۴)
                    </span>
                    {!channelReady && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {roster.map((m) => {
                      const pal = SNAKES_TOKEN_PALETTES[m.colorId]
                      return (
                        <div
                          key={m.clientId}
                          className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              style={{
                                backgroundColor: pal.fill,
                                borderColor: pal.rim,
                              }}
                              className="h-3.5 w-3.5 rounded-full border"
                            />
                            <span className="font-bold text-zinc-100">
                              {m.nickname}
                            </span>
                            {m.role === 'host' && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                میزبان
                              </span>
                            )}
                          </div>
                          <span
                            className={`h-2 w-2 rounded-full ${
                              m.isOnline ? 'bg-emerald-400' : 'bg-zinc-600'
                            }`}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={roster.length < 2}
                  onClick={handleHostStartMatch}
                  className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
                >
                  <Play className="h-4.5 w-4.5 fill-current" />
                  <span>
                    {roster.length < 2
                      ? 'در انتظار حداقل ۲ بازیکن...'
                      : 'شروع بازی'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200"
                >
                  بستن اتاق
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!isSupabaseConfigured}
                onClick={startHosting}
                className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
              >
                <Wifi className="h-4.5 w-4.5" />
                <span>ساخت اتاق و دریافت کد</span>
              </button>
            )}
          </section>
        )}

        {/* JOIN VIEW */}
        {tab === 'join' && (
          <section className="manga-panel space-y-3 rounded-2xl border border-zinc-800 bg-[#121216] p-4">
            {status === 'joined' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-emerald-200">
                    متصل به اتاق{' '}
                    <span dir="ltr" className="font-mono">
                      #{activeRoomCode}
                    </span>
                  </span>
                  <span className="rounded-md bg-zinc-950/70 px-2 py-0.5 text-[10px] font-bold text-zinc-200">
                    {SNAKES_MODE_LABELS[displayMode]}
                  </span>
                </div>

                {/* Live synced rules badges */}
                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                  {displayRules.extraTurnOnSix && (
                    <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-amber-300">
                      نوبت جایزه ۶
                    </span>
                  )}
                  {displayRules.stompEnabled && (
                    <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-rose-300">
                      له کردن حریف
                    </span>
                  )}
                  {displayRules.exactFinish && (
                    <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-cyan-300">
                      ورود دقیق ۱۰۰
                    </span>
                  )}
                </div>

                {/* Roster */}
                <div className="space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                  {roster.map((m) => {
                    const pal = SNAKES_TOKEN_PALETTES[m.colorId]
                    return (
                      <div
                        key={m.clientId}
                        className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            style={{
                              backgroundColor: pal.fill,
                              borderColor: pal.rim,
                            }}
                            className="h-3.5 w-3.5 rounded-full border"
                          />
                          <span className="font-bold text-zinc-100">
                            {m.nickname}
                          </span>
                        </div>
                        <span className="text-[10px] text-zinc-400">
                          {m.role === 'host' ? 'میزبان' : 'بازیکن'}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 py-3 text-xs font-bold text-zinc-200">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>در انتظار شروع بازی توسط میزبان...</span>
                </div>

                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 text-xs font-semibold text-zinc-400"
                >
                  خروج از اتاق
                </button>
              </div>
            ) : (
              <>
                <label
                  htmlFor="snakes-room-code"
                  className="block text-xs font-bold text-zinc-300"
                >
                  کد ۴ رقمی اتاق
                </label>
                <input
                  id="snakes-room-code"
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
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 py-3 text-xs font-bold text-emerald-200">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>در حال پیوستن به اتاق {activeRoomCode}...</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 text-xs font-semibold text-zinc-400"
                    >
                      انصراف
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isSupabaseConfigured || joinCode.length !== 4}
                    onClick={() => joinRoomByCode(joinCode)}
                    className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
                  >
                    <LogIn className="h-4.5 w-4.5" />
                    <span>ورود به اتاق</span>
                  </button>
                )}
              </>
            )}
          </section>
        )}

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
