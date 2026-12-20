import { useState } from 'react'
import {
  ArrowLeft,
  Flame,
  Hash,
  Lock,
  LogIn,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { GAMES_CATALOG, type GameId } from '../games/registry'
import { ChessPiece } from '../games/chess/pieces'
import type { VisualTheme } from '../utils/theme'

interface HubProps {
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onSelectGame: (gameId: GameId) => void
  onQuickJoinRoom: (roomCode: string, game: GameId) => void
}

function ArenaLogo() {
  return (
    <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/35 bg-zinc-900">
      <svg viewBox="0 0 32 32" className="h-5.5 w-5.5" aria-hidden="true">
        <path
          d="M16 3L27 9V18.5C27 24.4 22.2 28.4 16 30.2C9.8 28.4 5 24.4 5 18.5V9L16 3Z"
          fill="#121216"
          stroke="#10B981"
          strokeWidth="1.8"
        />
        <path
          d="M11 21.5H21M12.3 18.5L13.7 11.2L16 14L18.3 11.2L19.7 18.5H12.3Z"
          fill="#10B981"
        />
        <circle cx="16" cy="9.2" r="1.4" fill="#F59E0B" />
      </svg>
    </div>
  )
}

function ChessPreviewArt() {
  const squares = [
    '#346353', '#152B24', '#346353', '#152B24',
    '#152B24', '#346353', '#152B24', '#346353',
    '#346353', '#152B24', '#346353', '#152B24',
    '#152B24', '#346353', '#152B24', '#346353',
  ]
  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#0D0F12] p-3">
      <div className="mx-auto grid w-36 grid-cols-4 overflow-hidden rounded-lg border border-zinc-700/80 shadow-inner">
        {squares.map((bg, idx) => (
          <div
            key={idx}
            style={{ backgroundColor: bg }}
            className="flex aspect-square items-center justify-center"
          >
            {idx === 5 && (
              <ChessPiece type="k" color="b" className="h-[82%] w-[82%]" />
            )}
            {idx === 6 && (
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/75" />
            )}
            {idx === 9 && (
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/75" />
            )}
            {idx === 10 && (
              <ChessPiece type="n" color="w" className="h-[84%] w-[84%]" />
            )}
            {idx === 14 && (
              <ChessPiece type="q" color="w" className="h-[84%] w-[84%]" />
            )}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute -left-3 top-2 flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-950/85 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300">
        <Shield className="h-3 w-3" />
        کارتی
      </div>
    </div>
  )
}

function SnakesPreviewArt() {
  return (
    <div className="relative flex h-[168px] items-center justify-center overflow-hidden rounded-xl border border-zinc-800/80 bg-[#0C0C0F] p-3">
      <svg viewBox="0 0 180 120" className="h-full w-full max-w-[180px]" aria-hidden="true">
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3, 4].map((col) => (
            <rect
              key={`${row}-${col}`}
              x={15 + col * 30}
              y={10 + row * 25}
              width="28"
              height="23"
              rx="4"
              fill={(row + col) % 2 === 0 ? '#18181B' : '#121216'}
              stroke="#27272A"
              strokeWidth="1"
            />
          )),
        )}
        <g stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" opacity="0.55">
          <line x1="56" y1="95" x2="88" y2="35" />
          <line x1="68" y1="100" x2="100" y2="40" />
          <line x1="60" y1="86" x2="72" y2="91" />
          <line x1="68" y1="71" x2="80" y2="76" />
          <line x1="76" y1="56" x2="88" y2="61" />
          <line x1="84" y1="41" x2="96" y2="46" />
        </g>
        <path
          d="M142 26C124 26 118 48 134 58C150 68 144 92 122 96"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        <circle cx="144" cy="26" r="4" fill="#F59E0B" opacity="0.7" />
        <rect
          x="18"
          y="16"
          width="24"
          height="24"
          rx="6"
          fill="#18181B"
          stroke="#3F3F46"
          strokeWidth="1.5"
        />
        <circle cx="24.5" cy="22.5" r="2" fill="#E4E4E7" opacity="0.5" />
        <circle cx="30" cy="28" r="2" fill="#F59E0B" opacity="0.8" />
        <circle cx="35.5" cy="33.5" r="2" fill="#E4E4E7" opacity="0.5" />
      </svg>
    </div>
  )
}

function UnoPreviewArt() {
  return (
    <div className="relative flex h-[168px] items-center justify-center overflow-hidden rounded-xl border border-zinc-800/80 bg-[#0C0C10] p-3">
      <div className="relative flex h-28 w-36 items-center justify-center">
        {/* Back tilted crimson +4 */}
        <div
          dir="ltr"
          className="absolute left-2 top-3 flex h-22 w-15 -rotate-14 items-center justify-center rounded-xl border border-zinc-700 bg-gradient-to-br from-[#E11D48] to-[#881337] shadow-lg"
        >
          <span className="font-mono text-lg font-black text-white">+4</span>
        </div>
        {/* Right tilted amber Reverse */}
        <div
          dir="ltr"
          className="absolute right-2 top-4 flex h-22 w-15 rotate-12 items-center justify-center rounded-xl border border-zinc-700 bg-gradient-to-br from-[#F59E0B] to-[#78350F] shadow-lg"
        >
          <span className="font-mono text-lg font-black text-white">⇄</span>
        </div>
        {/* Center Wild Chaos Card */}
        <div
          dir="ltr"
          className="relative z-10 flex h-24 w-16 items-center justify-center rounded-xl border-2 border-white/85 bg-[#12121B] shadow-2xl"
        >
          <svg viewBox="0 0 48 48" className="h-11 w-11" aria-hidden="true">
            <path d="M24 4L44 24L24 24Z" fill="#E11D48" />
            <path d="M44 24L24 44L24 24Z" fill="#2563EB" />
            <path d="M24 44L4 24L24 24Z" fill="#F59E0B" />
            <path d="M4 24L24 4L24 24Z" fill="#10B981" />
            <circle cx="24" cy="24" r="6" fill="#12121B" stroke="#FAFAFA" strokeWidth="2" />
          </svg>
        </div>
      </div>
    </div>
  )
}

function PantomimePreviewArt() {
  return (
    <div className="relative flex h-[168px] items-center justify-center overflow-hidden rounded-xl border border-zinc-800/80 bg-[#0C0B12] p-3">
      <svg
        viewBox="0 0 180 120"
        className="h-full w-full max-w-[180px]"
        aria-hidden="true"
      >
        {/* Spotlight cone */}
        <polygon points="90,2 38,118 142,118" fill="rgba(139,92,246,0.12)" />
        {/* Timer ring */}
        <circle
          cx="90"
          cy="58"
          r="34"
          fill="#12101C"
          stroke="#27272A"
          strokeWidth="6"
        />
        <circle
          cx="90"
          cy="58"
          r="34"
          fill="none"
          stroke="#8B5CF6"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="213.6"
          strokeDashoffset="58"
          transform="rotate(-90 90 58)"
        />
        {/* Theater mask silhouette */}
        <path
          d="M72 48C72 42 78 39 90 39C102 39 108 42 108 48V59C108 71 100 79 90 79C80 79 72 71 72 59V48Z"
          fill="#1E1B2E"
          stroke="#E9D5FF"
          strokeWidth="1.8"
        />
        <ellipse cx="83" cy="54" rx="3.2" ry="2.2" fill="#A78BFA" />
        <ellipse cx="97" cy="54" rx="3.2" ry="2.2" fill="#A78BFA" />
        <path
          d="M82 65C85 70 95 70 98 65"
          fill="none"
          stroke="#F43F5E"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Floating point badges */}
        <rect
          x="18"
          y="22"
          width="30"
          height="18"
          rx="6"
          fill="#18181B"
          stroke="#10B981"
          strokeWidth="1.4"
        />
        <text
          x="33"
          y="34.5"
          textAnchor="middle"
          fill="#6EE7B7"
          fontSize="9"
          fontWeight="800"
        >
          +6
        </text>
        <rect
          x="132"
          y="74"
          width="32"
          height="18"
          rx="6"
          fill="#18181B"
          stroke="#F59E0B"
          strokeWidth="1.4"
        />
        <text
          x="148"
          y="86.5"
          textAnchor="middle"
          fill="#FCD34D"
          fontSize="9"
          fontWeight="800"
        >
          01:30
        </text>
      </svg>
    </div>
  )
}

export function Hub({
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onSelectGame,
  onQuickJoinRoom,
}: HubProps) {
  const [quickCode, setQuickCode] = useState('')
  const [quickGame, setQuickGame] = useState<GameId>('chess')
  const isAnime = visualTheme === 'anime'

  const handleQuickJoin = () => {
    if (quickCode.length !== 4) return
    onQuickJoinRoom(quickCode, quickGame)
  }

  return (
    <div className="arena-bg flex min-h-[100dvh] flex-col">
      <div className="arena-grid-pattern pointer-events-none fixed inset-0 opacity-40" />

      {/* Minimal Header */}
      <header className="pt-safe relative z-10 border-b border-zinc-800/80 bg-[#09090B]/92">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ArenaLogo />
            <h1 className="text-base font-black tracking-tight text-zinc-100">
              آرنا
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleVisualTheme}
              aria-label="تغییر تم ظاهری"
              className={`manga-badge flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition-colors active:scale-95 ${
                isAnime
                  ? 'border-[#8B5CF6] bg-[#160F29] text-[#E9D5FF] shadow-[2px_2px_0_rgba(244,63,94,0.55)]'
                  : 'border-zinc-800 bg-[#121216] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  isAnime ? 'text-[#F43F5E]' : 'text-zinc-400'
                }`}
              />
              <span>{isAnime ? 'انیمه' : 'تاکتیکال'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'فعال کردن صدا' : 'قطع صدا'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 active:scale-95"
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

      {/* Main Launcher */}
      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-5 px-4 py-6 sm:py-9">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black tracking-tight text-zinc-100 sm:text-xl">
            انتخاب بازی
          </h2>
          <span dir="ltr" className="font-mono text-[11px] text-zinc-600">
            play.ali-rvb.cv
          </span>
        </div>

        {/* Game Cards Grid (clean 2x2 symmetry for 4 arena games) */}
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
          {GAMES_CATALOG.map((game) => {
            const isActive = game.status === 'active'
            return (
              <article
                key={game.id}
                onClick={isActive ? () => onSelectGame(game.id) : undefined}
                role={isActive ? 'button' : undefined}
                tabIndex={isActive ? 0 : undefined}
                onKeyDown={
                  isActive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectGame(game.id)
                        }
                      }
                    : undefined
                }
                className={`group manga-card relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 transition-transform duration-150 ${
                  isActive
                    ? 'cursor-pointer border-zinc-800 bg-[#121216] hover:border-emerald-500/55 active:scale-[0.99]'
                    : 'border-zinc-800/70 bg-[#121216]/70 opacity-75'
                }`}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span
                      className={`manga-badge inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        isActive
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {!isActive && <Lock className="h-3 w-3" />}
                      <span>{game.badge}</span>
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono text-[10px] text-zinc-500"
                    >
                      {game.subtitle}
                    </span>
                  </div>

                  {game.id === 'chess' ? (
                    <ChessPreviewArt />
                  ) : game.id === 'snakes-and-ladders' ? (
                    <SnakesPreviewArt />
                  ) : game.id === 'uno' ? (
                    <UnoPreviewArt />
                  ) : (
                    <PantomimePreviewArt />
                  )}

                  <h3 className="mt-3.5 text-base font-extrabold text-zinc-100">
                    {game.title}
                  </h3>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {game.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  {isActive ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectGame(game.id)
                      }}
                      className="manga-btn flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <span>شروع</span>
                      <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
                    </button>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2.5 text-xs font-bold text-zinc-500">
                      <Lock className="h-3.5 w-3.5" />
                      <span>به‌زودی</span>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>

        {/* Quick Join Room Bar */}
        <section className="manga-panel flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-[#121216] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <Hash className="h-4 w-4" />
              </span>
              <span className="text-xs font-extrabold text-zinc-200">
                ورود سریع با کد اتاق
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950/90 p-0.5">
              <button
                type="button"
                onClick={() => setQuickGame('chess')}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition-colors ${
                  quickGame === 'chess'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                شطرنج
              </button>
              <button
                type="button"
                onClick={() => setQuickGame('snakes-and-ladders')}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition-colors ${
                  quickGame === 'snakes-and-ladders'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                مار و پله
              </button>
              <button
                type="button"
                onClick={() => setQuickGame('uno')}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition-colors ${
                  quickGame === 'uno'
                    ? 'bg-rose-500 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                اونو
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              dir="ltr"
              value={quickCode}
              onChange={(e) =>
                setQuickCode(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickCode.length === 4) {
                  handleQuickJoin()
                }
              }}
              placeholder="4821"
              aria-label="کد ۴ رقمی اتاق"
              className="h-10 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-center font-mono text-base font-black tracking-[0.28em] text-zinc-100 placeholder:text-zinc-700 focus:border-emerald-500 focus:outline-none sm:w-32"
            />
            <button
              type="button"
              disabled={quickCode.length !== 4}
              onClick={handleQuickJoin}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-95 disabled:opacity-40"
            >
              <LogIn className="h-4 w-4" />
              <span>ورود</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}
