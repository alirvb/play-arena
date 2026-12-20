import {
  ArrowRight,
  Cpu,
  Flame,
  Globe,
  Layers,
  Play,
  RefreshCw,
  Skull,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { toPersianDigits } from '../chess/utils'
import {
  UNO_DIFFICULTY_LABELS,
  UNO_MODE_PRESETS,
  type UnoBotDifficulty,
  type UnoConfig,
  type UnoMode,
  type UnoRuleOptions,
} from './types'

interface UnoSetupProps {
  config: UnoConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onChange: (next: UnoConfig) => void
  onBack: () => void
  onStart: () => void
}

const MODE_CARDS: readonly {
  id: UnoMode
  label: string
  desc: string
  icon: typeof Layers
  accent: string
}[] = [
  {
    id: 'classic',
    label: 'کلاسیک',
    desc: 'عادی ۱۰۸ کارتی استاندارد',
    icon: Layers,
    accent: 'text-emerald-400',
  },
  {
    id: 'no-mercy',
    label: 'بی‌رحم',
    desc: 'انباشت جریمه، +۱۰، رولت و حذف در ۲۵ کارت',
    icon: Skull,
    accent: 'text-rose-400',
  },
  {
    id: 'jump-in',
    label: 'پرش سرعتی',
    desc: 'کارت کاملاً مشابه را حتی خارج از نوبت بزن!',
    icon: Zap,
    accent: 'text-cyan-400',
  },
]

const RULE_SWITCHES: readonly {
  key: keyof UnoRuleOptions
  label: string
  desc: string
  icon: typeof Layers
}[] = [
  {
    key: 'stacking',
    label: 'انباشت جریمه (+۲/+۴)',
    desc: 'جریمه را با کارت هم‌ارز یا قوی‌تر پاس بده',
    icon: Layers,
  },
  {
    key: 'sevenZero',
    label: 'قانون ۷ و ۰ (تعویض دست)',
    desc: '۷: تعویض دست با یک حریف • ۰: چرخش دست همه',
    icon: RefreshCw,
  },
  {
    key: 'drawUntilPlayable',
    label: 'کشیدن تا کارت مجاز',
    desc: 'اگر کارتی نداری آنقدر بکش تا کارت مجاز بیاید',
    icon: Zap,
  },
]

export function UnoSetup({
  config,
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onChange,
  onBack,
  onStart,
}: UnoSetupProps) {
  const isAnime = visualTheme === 'anime'

  const selectMode = (mode: UnoMode) => {
    onChange({
      ...config,
      mode,
      rules: { ...UNO_MODE_PRESETS[mode] },
    })
  }

  const toggleRule = (key: keyof UnoRuleOptions) => {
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
              اونو آرنا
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
        {/* Match Type */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">نوع بازی</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onChange({ ...config, opponent: 'bot' })}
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
              onClick={() => onChange({ ...config, opponent: 'local' })}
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
              onClick={() => onChange({ ...config, opponent: 'online' })}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-colors active:scale-[0.98] ${
                config.opponent === 'online'
                  ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Globe className="h-4 w-4 shrink-0" />
              <span>آنلاین (۲ تا ۶ نفره)</span>
            </button>
          </div>

          {config.opponent === 'online' ? (
            <div className="mt-3 border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-400">
              در لابی بعدی اتاق ۴ رقمی بسازید یا به اتاق دوستانتان (۲ تا ۶ نفر)
              بپیوندید.
            </div>
          ) : (
            <div className="mt-3.5 space-y-3 border-t border-zinc-800/80 pt-3.5">
              <div>
                <div className="mb-2 text-[11px] text-zinc-400">
                  تعداد بازیکنان
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {([2, 3, 4, 5, 6] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => onChange({ ...config, playerCount: cnt })}
                      className={`rounded-xl border py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                        config.playerCount === cnt
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                          : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {toPersianDigits(cnt)} نفر
                    </button>
                  ))}
                </div>
              </div>

              {config.opponent === 'bot' ? (
                <div>
                  <div className="mb-2 text-[11px] text-zinc-400">
                    سطح هوش مصنوعی
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['normal', 'pro'] as UnoBotDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => onChange({ ...config, difficulty: diff })}
                        className={`rounded-xl border py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                          config.difficulty === diff
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        {UNO_DIFFICULTY_LABELS[diff]}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Array.from({ length: config.playerCount }, (_, idx) => (
                    <input
                      key={idx}
                      type="text"
                      maxLength={14}
                      value={config.localNames[idx]}
                      onChange={(e) => {
                        const next = [...config.localNames] as [
                          string,
                          string,
                          string,
                          string,
                          string,
                          string,
                        ]
                        next[idx] = e.target.value
                        onChange({ ...config, localNames: next })
                      }}
                      placeholder={`بازیکن ${toPersianDigits(idx + 1)}`}
                      className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs font-bold text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/70 focus:outline-none"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Style Selector */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">سبک بازی</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {MODE_CARDS.map((m) => {
              const Icon = m.icon
              const active = config.mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-right transition-colors active:scale-[0.98] ${
                    active
                      ? m.id === 'no-mercy'
                        ? 'border-rose-500/70 bg-rose-500/12'
                        : m.id === 'jump-in'
                          ? 'border-cyan-400/70 bg-cyan-500/12'
                          : 'border-emerald-500/70 bg-emerald-500/12'
                      : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800">
                      <Icon className={`h-3.5 w-3.5 ${m.accent}`} />
                    </span>
                    <span className="text-xs font-extrabold text-zinc-100">
                      {m.label}
                    </span>
                  </div>
                  <p className="mt-2 text-[10px] leading-4 text-zinc-400">
                    {m.desc}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        {/* Rule Toggles */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-4">
          <h2 className="mb-3 text-xs font-bold text-zinc-300">قوانین</h2>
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
