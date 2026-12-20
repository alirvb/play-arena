import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  Flame,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { toPersianDigits } from '../chess/utils'
import type { VisualTheme } from '../../utils/theme'
import {
  countRemainingUnseen,
  loadSeenWordIds,
  resetSeenWordIds,
} from './rules'
import {
  DEFAULT_TEAM_NAMES,
  PANTOMIME_CATEGORIES,
  TEAM_COLOR_META,
  TEAM_COLOR_ORDER,
  type PantomimeCategoryId,
  type PantomimeConfig,
  type PantomimeMode,
} from './types'

interface PantomimeSetupProps {
  config: PantomimeConfig
  visualTheme: VisualTheme
  onToggleVisualTheme: () => void
  muted: boolean
  onToggleMute: () => void
  onChange: (next: PantomimeConfig) => void
  onBack: () => void
  onStart: () => void
}

const MODES: Array<{
  id: PantomimeMode
  title: string
  desc: string
}> = [
  {
    id: 'classic',
    title: 'کلاسیک',
    desc: 'انتخاب دسته و سختی ۲ / ۴ / ۶ امتیازی',
  },
  {
    id: 'challenge',
    title: 'چالشی',
    desc: 'ماموریت فیزیکی اختیاری با +۲ امتیاز اضافه',
  },
  {
    id: 'blitz',
    title: 'سرعتی (رگباری)',
    desc: 'تعداد کلمه بیشتر قبل از پایان تایمر',
  },
]

const ROUND_OPTIONS: Array<2 | 3 | 4 | 5> = [2, 3, 4, 5]
const TIMER_OPTIONS: Array<60 | 90 | 120 | 150> = [60, 90, 120, 150]

export function PantomimeSetup({
  config,
  visualTheme,
  onToggleVisualTheme,
  muted,
  onToggleMute,
  onChange,
  onBack,
  onStart,
}: PantomimeSetupProps) {
  const isAnime = visualTheme === 'anime'
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenWordIds())

  const poolStats = useMemo(
    () => countRemainingUnseen(config.enabledCategories, seenIds),
    [config.enabledCategories, seenIds],
  )

  const handleModeChange = (mode: PantomimeMode) => {
    const defaultTimer: 60 | 90 = mode === 'blitz' ? 60 : 90
    onChange({
      ...config,
      mode,
      turnSeconds: defaultTimer,
    })
  }

  const handleToggleCategory = (catId: PantomimeCategoryId) => {
    const exists = config.enabledCategories.includes(catId)
    if (exists && config.enabledCategories.length <= 1) return // min 1 required
    const nextCats = exists
      ? config.enabledCategories.filter((c) => c !== catId)
      : [...config.enabledCategories, catId]
    onChange({ ...config, enabledCategories: nextCats })
  }

  const handleTeamNameChange = (idx: number, val: string) => {
    const nextNames: [string, string, string, string] = [...config.teamNames]
    nextNames[idx] = val.slice(0, 16)
    onChange({ ...config, teamNames: nextNames })
  }

  const handleResetSeen = () => {
    setSeenIds(resetSeenWordIds())
  }

  return (
    <div className="arena-bg flex min-h-[100dvh] flex-col">
      <div className="arena-grid-pattern pointer-events-none fixed inset-0 opacity-35" />

      {/* Top Header */}
      <header className="pt-safe sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090B]/95">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="بازگشت به هاب"
              className="flex h-9 items-center gap-1 rounded-xl border border-zinc-800 bg-[#121216] px-2.5 text-xs font-bold text-zinc-200 active:scale-95"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت</span>
            </button>
            <div>
              <h1 className="text-sm font-black text-zinc-100">
                پانتومیم (ادابازی)
              </h1>
              <p className="text-[10px] font-semibold text-zinc-500">
                دورهمی ۲ تا ۴ تیم • تک‌گوشی
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleVisualTheme}
              aria-label="تغییر تم ظاهری"
              className={`manga-badge flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold active:scale-95 ${
                isAnime
                  ? 'border-[#8B5CF6] bg-[#160F29] text-[#E9D5FF]'
                  : 'border-zinc-800 bg-[#121216] text-zinc-300'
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-zinc-300 active:scale-95"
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

      {/* Main Scrollable Setup Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col gap-3.5 px-4 pb-28 pt-4">
        {/* Game Mode */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-zinc-200">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>سبک بازی</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {MODES.map((m) => {
              const active = config.mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-right transition-colors active:scale-[0.98] ${
                    active
                      ? isAnime
                        ? 'border-[#F43F5E] bg-[#1F0F2B] text-white'
                        : 'border-emerald-500 bg-emerald-500/15 text-emerald-100'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-black">{m.title}</span>
                    {m.id === 'blitz' && (
                      <Zap className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {m.id === 'challenge' && (
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                    )}
                  </div>
                  <span className="text-[10px] leading-4 text-zinc-400">
                    {m.desc}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Teams */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-200">
              <Users className="h-4 w-4 text-emerald-400" />
              <span>تیم‌ها</span>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-0.5">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChange({ ...config, teamCount: cnt })}
                  className={`tabular-nums-fa rounded-lg px-2.5 py-1 text-[11px] font-black transition-colors ${
                    config.teamCount === cnt
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {toPersianDigits(cnt)} تیم
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {Array.from({ length: config.teamCount }).map((_, idx) => {
              const color = TEAM_COLOR_META[TEAM_COLOR_ORDER[idx]]
              return (
                <div
                  key={idx}
                  className={`flex items-center gap-2 rounded-xl border bg-zinc-950/80 px-2.5 py-1.5 ${color.border}`}
                >
                  <span
                    className={`h-3 w-3 shrink-0 rounded-full ${color.dot}`}
                  />
                  <input
                    type="text"
                    maxLength={16}
                    value={config.teamNames[idx]}
                    onChange={(e) => handleTeamNameChange(idx, e.target.value)}
                    placeholder={DEFAULT_TEAM_NAMES[idx]}
                    aria-label={`نام تیم ${toPersianDigits(idx + 1)}`}
                    className="w-full bg-transparent text-xs font-bold text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>
              )
            })}
          </div>
        </section>

        {/* Rounds & Timer */}
        <section className="manga-panel grid grid-cols-1 gap-3.5 rounded-2xl border border-zinc-800 bg-[#121216] p-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-extrabold text-zinc-200">
              تعداد دور هر تیم
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {ROUND_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChange({ ...config, roundsPerTeam: r })}
                  className={`tabular-nums-fa rounded-xl border py-2 text-xs font-black transition-colors ${
                    config.roundsPerTeam === r
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {toPersianDigits(r)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1 text-xs font-extrabold text-zinc-200">
              <Timer className="h-3.5 w-3.5 text-amber-400" />
              <span>زمان هر نوبت (ثانیه)</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIMER_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChange({ ...config, turnSeconds: sec })}
                  className={`tabular-nums-fa rounded-xl border py-2 text-xs font-black transition-colors ${
                    config.turnSeconds === sec
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {toPersianDigits(sec)}
                </button>
              ))}
            </div>
          </div>

          {config.mode === 'blitz' && (
            <label className="col-span-full flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
              <span className="text-[11px] font-bold text-zinc-300">
                جریمه ۱- امتیاز بعد از ۳ رد رایگان
              </span>
              <input
                type="checkbox"
                checked={config.blitzPenaltyAfterFreeSkips}
                onChange={(e) =>
                  onChange({
                    ...config,
                    blitzPenaltyAfterFreeSkips: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          )}
        </section>

        {/* Categories & Word Bank Counter */}
        <section className="manga-panel rounded-2xl border border-zinc-800 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-zinc-200">
              دسته‌بندی کلمات
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums-fa rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                {toPersianDigits(poolStats.remaining)} از{' '}
                {toPersianDigits(poolStats.total)} جدید
              </span>
              <button
                type="button"
                onClick={handleResetSeen}
                className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-amber-500/60 hover:text-amber-200 active:scale-95"
              >
                <RotateCcw className="h-3 w-3" />
                <span>ریست کلمات</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PANTOMIME_CATEGORIES.map((cat) => {
              const selected = config.enabledCategories.includes(cat.id)
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleToggleCategory(cat.id)}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95 ${
                    selected
                      ? cat.chipActive
                      : 'border-zinc-800 bg-zinc-950/60 text-zinc-500'
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{cat.label}</span>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      {/* Sticky Bottom Start CTA */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800/80 bg-[#09090B]/95 px-4 pt-2.5">
        <div className="mx-auto w-full max-w-lg">
          <button
            type="button"
            onClick={onStart}
            className="manga-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 shadow-lg transition-colors hover:bg-emerald-400 active:scale-[0.98]"
          >
            <Play className="h-4.5 w-4.5 fill-current" />
            <span>شروع مسابقه</span>
          </button>
        </div>
      </div>
    </div>
  )
}
