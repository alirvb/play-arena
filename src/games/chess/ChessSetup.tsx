import {
  ArrowRight,
  Clock,
  CloudFog,
  Cpu,
  Crown,
  Flame,
  Globe,
  Layers,
  Play,
  RotateCw,
  Shuffle,
  SplitSquareVertical,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { ChessPiece } from './pieces'
import {
  BOARD_THEMES,
  DIFFICULTY_LABELS_FA,
  type BoardThemeId,
  type BotDifficulty,
  type ChessConfig,
  type GameMode,
  type PlayerColorChoice,
  type TimeControl,
} from './types'

interface ChessSetupProps {
  config: ChessConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onChange: (next: ChessConfig) => void
  onBack: () => void
  onStart: () => void
}

const TIME_OPTIONS: readonly { value: TimeControl; label: string }[] = [
  { value: 0, label: 'نامحدود' },
  { value: 180, label: '۳ دقیقه' },
  { value: 300, label: '۵ دقیقه' },
  { value: 600, label: '۱۰ دقیقه' },
]

const MODE_OPTIONS: readonly {
  id: GameMode
  label: string
  desc: string
  icon: typeof Crown
}[] = [
  {
    id: 'classic',
    label: 'کلاسیک',
    desc: 'قوانین استاندارد شطرنج با انتخاب ارتقای سرباز',
    icon: Crown,
  },
  {
    id: 'fog',
    label: 'مه جنگ',
    desc: 'مهره‌های حریف خارج از محدوده دید پنهان می‌مانند',
    icon: CloudFog,
  },
  {
    id: 'cards',
    label: 'کارتی',
    desc: '۳ کارت تاکتیکی یک‌بار مصرف: سپر، قفل و مسدودساز',
    icon: Layers,
  },
]

const COLOR_OPTIONS: readonly {
  id: PlayerColorChoice
  label: string
}[] = [
  { id: 'w', label: 'سفید' },
  { id: 'b', label: 'سیاه' },
  { id: 'random', label: 'تصادفی' },
]

const THEME_IDS: readonly BoardThemeId[] = [
  'obsidian',
  'emerald',
  'walnut',
  'shadow',
]

export function ChessSetup({
  config,
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onChange,
  onBack,
  onStart,
}: ChessSetupProps) {
  const isAnime = visualTheme === 'anime'
  const update = <K extends keyof ChessConfig>(
    key: K,
    value: ChessConfig[K],
  ) => {
    onChange({ ...config, [key]: value })
  }

  return (
    <div className="arena-bg flex min-h-[100dvh] flex-col">
      {/* Header */}
      <header className="pt-safe sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090B]/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-95"
          >
            <ArrowRight className="h-4 w-4" />
            <span>هاب</span>
          </button>

          <div className="text-center">
            <h1 className="text-sm font-extrabold text-zinc-100 sm:text-base">
              شطرنج تاکتیکی
            </h1>
            <p className="text-[10px] text-zinc-500">تنظیمات مسابقه</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleVisualTheme}
              aria-label="تغییر تم ظاهری"
              className={`manga-badge flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold transition-colors active:scale-95 ${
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 transition-colors hover:border-zinc-700 active:scale-95"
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

      {/* Setup Body */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-5 pb-28">
        {/* Opponent Type */}
        <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">نوع بازی</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => update('opponent', 'bot')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-colors active:scale-[0.98] ${
                config.opponent === 'bot'
                  ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Cpu className="h-4 w-4 shrink-0" />
              <span>مقابل هوش مصنوعی</span>
            </button>

            <button
              type="button"
              onClick={() => update('opponent', 'local')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-colors active:scale-[0.98] ${
                config.opponent === 'local'
                  ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>دو نفره (روی یک دستگاه)</span>
            </button>

            <button
              type="button"
              onClick={() => update('opponent', 'online')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-colors active:scale-[0.98] ${
                config.opponent === 'online'
                  ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Globe className="h-4 w-4 shrink-0" />
              <span>آنلاین (کد ۴ رقمی)</span>
            </button>
          </div>

          {/* Sub-options */}
          {config.opponent === 'bot' ? (
            <div className="mt-3.5 border-t border-zinc-800/80 pt-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
                <span>درجه سختی هوش مصنوعی</span>
                <span className="font-semibold text-emerald-400">
                  {DIFFICULTY_LABELS_FA[config.difficulty]}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((diff) => {
                  const active = config.difficulty === diff
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => update('difficulty', diff)}
                      className={`rounded-xl border py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                        active
                          ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      {DIFFICULTY_LABELS_FA[diff]}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : config.opponent === 'local' ? (
            <div className="mt-3.5 space-y-2 border-t border-zinc-800/80 pt-3.5">
              <button
                type="button"
                role="switch"
                aria-checked={config.autoFlip}
                onClick={() => {
                  const next = !config.autoFlip
                  onChange({
                    ...config,
                    autoFlip: next,
                    tabletopMode: next ? false : config.tabletopMode,
                  })
                }}
                className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5 text-right transition-colors hover:border-zinc-700"
              >
                <div className="flex items-center gap-2.5">
                  <RotateCw
                    className={`h-4 w-4 ${
                      config.autoFlip ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-zinc-200">
                      چرخش خودکار صفحه در هر نوبت
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      صفحه پس از هر حرکت برای بازیکن بعدی می‌چرخد
                    </div>
                  </div>
                </div>
                <span
                  className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                    config.autoFlip
                      ? 'border-emerald-400/60 bg-emerald-500'
                      : 'border-zinc-700 bg-zinc-800'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform duration-150 ${
                      config.autoFlip ? 'right-0.5' : 'right-[21px]'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={config.tabletopMode}
                onClick={() => {
                  const next = !config.tabletopMode
                  onChange({
                    ...config,
                    tabletopMode: next,
                    autoFlip: next ? false : config.autoFlip,
                  })
                }}
                className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5 text-right transition-colors hover:border-zinc-700"
              >
                <div className="flex items-center gap-2.5">
                  <SplitSquareVertical
                    className={`h-4 w-4 ${
                      config.tabletopMode ? 'text-amber-400' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-zinc-200">
                      حالت رومیزی (روبه‌روی هم)
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      مهره‌های سیاه و نوار بالا ۱۸۰ درجه می‌چرخند
                    </div>
                  </div>
                </div>
                <span
                  className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                    config.tabletopMode
                      ? 'border-amber-400/60 bg-amber-500'
                      : 'border-zinc-700 bg-zinc-800'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform duration-150 ${
                      config.tabletopMode ? 'right-0.5' : 'right-[21px]'
                    }`}
                  />
                </span>
              </button>
            </div>
          ) : (
            <div className="mt-3.5 border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-400">
              در مرحله بعد کد ۴ رقمی بسازید یا به اتاق حریف بپیوندید.
            </div>
          )}
        </section>

        {/* Game Mode */}
        <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">حالت بازی</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {MODE_OPTIONS.map((mode) => {
              const Icon = mode.icon
              const active = config.mode === mode.id
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => update('mode', mode.id)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-right transition-colors active:scale-[0.98] ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/12'
                      : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                        active
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span
                      className={`text-xs font-extrabold ${
                        active ? 'text-emerald-200' : 'text-zinc-200'
                      }`}
                    >
                      {mode.label}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-4 text-zinc-400">
                    {mode.desc}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        {/* Clock & Player Color */}
        <div
          className={`grid grid-cols-1 gap-4 ${
            config.opponent !== 'local' ? 'sm:grid-cols-2' : ''
          }`}
        >
          {/* Time Control */}
          <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-4">
            <div className="mb-3 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <h2 className="text-xs font-bold text-zinc-300">زمان مسابقه</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TIME_OPTIONS.map((opt) => {
                const active = config.timeControl === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('timeControl', opt.value)}
                    className={`rounded-xl border py-2.5 text-xs font-bold transition-colors active:scale-[0.98] ${
                      active
                        ? 'border-amber-500/70 bg-amber-500/12 text-amber-300'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Player Color (Bot or Online Host mode) */}
          {config.opponent !== 'local' && (
            <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-4">
              <h2 className="mb-3 text-xs font-bold text-zinc-300">
                {config.opponent === 'online' ? 'رنگ میزبان' : 'رنگ بازیکن'}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {COLOR_OPTIONS.map((opt) => {
                  const active = config.playerColor === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update('playerColor', opt.id)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors active:scale-[0.98] ${
                        active
                          ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {opt.id === 'random' ? (
                        <div className="flex h-7 w-7 items-center justify-center">
                          <Shuffle className="h-5 w-5 text-amber-300" />
                        </div>
                      ) : (
                        <div className="h-7 w-7">
                          <ChessPiece type="k" color={opt.id} />
                        </div>
                      )}
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </div>

        {/* Board Theme */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">تم صفحه</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {THEME_IDS.map((themeId) => {
              const t = BOARD_THEMES[themeId]
              const active = config.theme === themeId
              return (
                <button
                  key={themeId}
                  type="button"
                  onClick={() => update('theme', themeId)}
                  className={`flex flex-col items-center rounded-xl border p-2.5 transition-colors active:scale-[0.98] ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/10'
                      : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
                  }`}
                >
                  <div
                    dir="ltr"
                    style={{ borderColor: t.border }}
                    className="grid w-full max-w-[78px] grid-cols-4 overflow-hidden rounded-lg border"
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(
                      (i) => {
                        const row = Math.floor(i / 4)
                        const col = i % 4
                        const light = (row + col) % 2 === 0
                        return (
                          <div
                            key={i}
                            style={{
                              backgroundColor: light
                                ? t.lightSquare
                                : t.darkSquare,
                            }}
                            className="flex aspect-square items-center justify-center"
                          >
                            {i === 5 && (
                              <ChessPiece
                                type="k"
                                color="b"
                                className="h-[88%] w-[88%]"
                              />
                            )}
                            {i === 10 && (
                              <ChessPiece
                                type="q"
                                color="w"
                                className="h-[88%] w-[88%]"
                              />
                            )}
                          </div>
                        )
                      },
                    )}
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-bold ${
                      active ? 'text-emerald-300' : 'text-zinc-200'
                    }`}
                  >
                    {t.label}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      {/* Sticky Start CTA */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800/80 bg-[#09090B]/95 px-4 py-3">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={onStart}
            className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
          >
            <Play className="h-4.5 w-4.5 fill-current" />
            <span>
              {config.opponent === 'online'
                ? 'ورود به لابی آنلاین'
                : 'شروع مسابقه'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
