import {
  ArrowRight,
  Cpu,
  Dices,
  Flame,
  Globe,
  Play,
  Shield,
  Target,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { toPersianDigits } from '../chess/utils'
import {
  SNAKES_DIFFICULTY_LABELS,
  SNAKES_TOKEN_PALETTES,
  TOKEN_COLOR_ORDER,
  type SnakesBotDifficulty,
  type SnakesConfig,
  type SnakesRuleOptions,
} from './types'

interface SnakesSetupProps {
  config: SnakesConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onChange: (next: SnakesConfig) => void
  onBack: () => void
  onStart: () => void
}

const RULE_SWITCHES: readonly {
  key: keyof SnakesRuleOptions
  label: string
  desc: string
  icon: typeof Dices
}[] = [
  {
    key: 'extraTurnOnSix',
    label: 'نوبت جایزه با ۶',
    desc: 'آوردن ۶ جایزه دارد؛ سه ۶ پیاپی حرکت را باطل می‌کند',
    icon: Dices,
  },
  {
    key: 'stompEnabled',
    label: 'له کردن حریف',
    desc: 'فرود روی خانه حریف او را ۴ خانه عقب می‌اندازد',
    icon: Zap,
  },
  {
    key: 'exactFinish',
    label: 'ورود دقیق به ۱۰۰',
    desc: 'عدد اضافی در پایان از ۱۰۰ به عقب برمی‌گردد',
    icon: Target,
  },
]

export function SnakesSetup({
  config,
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onChange,
  onBack,
  onStart,
}: SnakesSetupProps) {
  const isAnime = visualTheme === 'anime'

  const update = <K extends keyof SnakesConfig>(
    key: K,
    value: SnakesConfig[K],
  ) => {
    onChange({ ...config, [key]: value })
  }

  const toggleRule = (key: keyof SnakesRuleOptions) => {
    onChange({
      ...config,
      rules: {
        ...config.rules,
        [key]: !config.rules[key],
      },
    })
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
              مار و پله تاکتیکی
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

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-5 pb-28">
        {/* Opponent Type */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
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
              <span>چند نفره (روی یک دستگاه)</span>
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
              <span>آنلاین (۲ تا ۴ نفره)</span>
            </button>
          </div>

          {config.opponent === 'online' ? (
            <div className="mt-3 border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-400">
              در لابی بعدی اتاق ۴ رقمی بسازید یا به اتاق دوستانتان (۲ تا ۴ نفر)
              بپیوندید.
            </div>
          ) : (
            <div className="mt-3.5 space-y-3 border-t border-zinc-800/80 pt-3.5">
              {/* Total Player Count */}
              <div>
                <div className="mb-2 text-[11px] text-zinc-400">
                  تعداد بازیکنان
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as const).map((count) => {
                    const active = config.playerCount === count
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => update('playerCount', count)}
                        className={`rounded-xl border py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                          active
                            ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        {toPersianDigits(count)} نفره
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Bot Difficulty */}
              {config.opponent === 'bot' ? (
                <div>
                  <div className="mb-2 text-[11px] text-zinc-400">
                    سطح هوش مصنوعی
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['normal', 'smart'] as SnakesBotDifficulty[]).map(
                      (diff) => {
                        const active = config.difficulty === diff
                        return (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => update('difficulty', diff)}
                            className={`rounded-xl border py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                              active
                                ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                                : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                            }`}
                          >
                            {SNAKES_DIFFICULTY_LABELS[diff]}
                          </button>
                        )
                      },
                    )}
                  </div>
                </div>
              ) : (
                /* Local Player Names */
                <div className="space-y-2">
                  <div className="text-[11px] text-zinc-400">
                    نام بازیکنان و رنگ مهره‌ها
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {Array.from({ length: config.playerCount }, (_, idx) => {
                      const pal = SNAKES_TOKEN_PALETTES[TOKEN_COLOR_ORDER[idx]]
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-2.5 py-2"
                        >
                          <span
                            style={{
                              backgroundColor: pal.fill,
                              borderColor: pal.rim,
                            }}
                            className="h-5 w-5 shrink-0 rounded-full border-2"
                            title={pal.label}
                          />
                          <input
                            type="text"
                            maxLength={14}
                            value={config.localNames[idx]}
                            onChange={(e) => {
                              const nextNames = [...config.localNames] as [
                                string,
                                string,
                                string,
                                string,
                              ]
                              nextNames[idx] = e.target.value
                              update('localNames', nextNames)
                            }}
                            placeholder={`بازیکن ${toPersianDigits(idx + 1)}`}
                            className="min-w-0 flex-1 bg-transparent text-xs font-bold text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                          />
                          <span className="shrink-0 text-[10px] text-zinc-500">
                            {pal.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Game Mode */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">حالت بازی</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => update('mode', 'classic')}
              className={`flex flex-col items-start rounded-xl border p-3 text-right transition-colors active:scale-[0.98] ${
                config.mode === 'classic'
                  ? 'border-emerald-500/70 bg-emerald-500/12'
                  : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-amber-400">
                  <Dices className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-extrabold text-zinc-100">
                  کلاسیک
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-4 text-zinc-400">
                رقابت سرعتی و خالص تا خانه ۱۰۰
              </p>
            </button>

            <button
              type="button"
              onClick={() => update('mode', 'tactical')}
              className={`flex flex-col items-start rounded-xl border p-3 text-right transition-colors active:scale-[0.98] ${
                config.mode === 'tactical'
                  ? 'border-amber-500/70 bg-amber-500/12'
                  : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-cyan-400">
                  <Shield className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-extrabold text-zinc-100">
                  تاکتیکی
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-4 text-zinc-400">
                تاس دوگانه، سپر مارکش و کمین مار
              </p>
            </button>
          </div>
        </section>

        {/* Rule Toggles */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">
            قوانین اختیاری
          </h2>
          <div className="space-y-2">
            {RULE_SWITCHES.map((sw) => {
              const Icon = sw.icon
              const enabled = config.rules[sw.key]
              return (
                <button
                  key={sw.key}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => toggleRule(sw.key)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2.5 text-right transition-colors hover:border-zinc-700"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        enabled ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-200">
                        {sw.label}
                      </div>
                      <div className="truncate text-[10px] text-zinc-500">
                        {sw.desc}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                      enabled
                        ? 'border-emerald-400/60 bg-emerald-500'
                        : 'border-zinc-700 bg-zinc-800'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform duration-150 ${
                        enabled ? 'right-0.5' : 'right-[21px]'
                      }`}
                    />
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
