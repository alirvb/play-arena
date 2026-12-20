import {
  Award,
  Crown,
  Flame,
  History,
  RotateCcw,
  Settings2,
  Trophy,
  X,
} from 'lucide-react'
import { toPersianDigits } from '../chess/utils'
import { getSortedStandings } from './rules'
import {
  DIFFICULTY_LABELS,
  TEAM_COLOR_META,
  type PantomimeTeam,
  type PantomimeTurnHistory,
} from './types'

interface ConfirmModalProps {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function PantomimeConfirmModal({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="animate-modal-enter manga-panel w-full max-w-xs rounded-2xl border border-zinc-700 bg-[#121216] p-5 text-center shadow-2xl">
        <h3 className="text-base font-black text-zinc-100">{title}</h3>
        <p className="mt-2 text-xs leading-6 text-zinc-400">{description}</p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 active:scale-95"
          >
            ادامه بازی
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-rose-500 py-2.5 text-xs font-black text-white active:scale-95"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

interface ScoreboardModalProps {
  teams: PantomimeTeam[]
  history: PantomimeTurnHistory[]
  onClose: () => void
}

export function PantomimeScoreboardModal({
  teams,
  history,
  onClose,
}: ScoreboardModalProps) {
  const standings = getSortedStandings(teams)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="animate-modal-enter manga-panel flex max-h-[82dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-[#121216] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-black text-zinc-100">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>جدول امتیازات و تاریخچه</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="space-y-2">
            {standings.map((t, idx) => {
              const color = TEAM_COLOR_META[t.colorId]
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 ${color.border} ${color.bg}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums-fa w-5 text-center font-mono text-xs font-black text-zinc-400">
                      {toPersianDigits(idx + 1)}
                    </span>
                    <span className={`h-2.5 w-2.5 rounded-full ${color.dot}`} />
                    <span className="text-xs font-extrabold text-zinc-100">
                      {t.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-bold">
                    <span className="text-zinc-400">
                      {toPersianDigits(t.guessedCount)} درست
                    </span>
                    <span className="tabular-nums-fa rounded-lg bg-zinc-950/90 px-2 py-0.5 font-mono text-sm font-black text-white">
                      {toPersianDigits(t.score)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold text-zinc-400">
              <History className="h-3.5 w-3.5" />
              <span>آخرین نوبت‌ها</span>
            </div>
            {history.length === 0 ? (
              <p className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-3 text-center text-[11px] text-zinc-500">
                هنوز نوبتی ثبت نشده است
              </p>
            ) : (
              <div className="space-y-1.5">
                {[...history].reverse().map((h) => {
                  const color = TEAM_COLOR_META[h.teamColorId]
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${color.dot}`}
                          />
                          <span className="truncate font-extrabold text-zinc-200">
                            {h.teamName}
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {h.isTiebreaker
                              ? 'دور طلایی'
                              : `دور ${toPersianDigits(h.round)}`}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                          {h.mode === 'blitz'
                            ? `${toPersianDigits(h.blitzGuessedCount)} کلمه سرعتی`
                            : `${h.wordText} (${DIFFICULTY_LABELS[h.difficulty]})`}
                        </p>
                      </div>
                      <span
                        className={`tabular-nums-fa shrink-0 rounded-lg px-2 py-0.5 font-mono text-xs font-black ${
                          h.netPoints > 0
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : h.netPoints < 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {h.netPoints > 0
                          ? `+${toPersianDigits(h.netPoints)}`
                          : toPersianDigits(h.netPoints)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface GameOverModalProps {
  teams: PantomimeTeam[]
  tiedTeamIds: string[]
  onTiebreaker: () => void
  onRematch: () => void
  onSettings: () => void
}

export function PantomimeGameOverModal({
  teams,
  tiedTeamIds,
  onTiebreaker,
  onRematch,
  onSettings,
}: GameOverModalProps) {
  const standings = getSortedStandings(teams)
  const isTie = tiedTeamIds.length >= 2
  const winner = standings[0]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="animate-modal-enter manga-panel w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#121216] p-5 text-center shadow-2xl">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
            isTie
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {isTie ? (
            <Flame className="h-7 w-7" />
          ) : (
            <Crown className="h-7 w-7" />
          )}
        </div>

        <h2 className="mt-3 text-xl font-black text-zinc-100">
          {isTie ? 'مساوی نفس‌گیر!' : `${winner.name} قهرمان شد!`}
        </h2>
        <p className="mt-1 text-xs font-semibold text-zinc-400">
          {isTie
            ? 'چند تیم هم‌امتیاز اول شدند — نوبت دور طلایی!'
            : 'پایان رقابت ادابازی آرنا'}
        </p>

        {/* Podium / Standings */}
        <div className="mt-4 space-y-2 text-right">
          {standings.map((t, idx) => {
            const color = TEAM_COLOR_META[t.colorId]
            const topTie = tiedTeamIds.includes(t.id)
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                  idx === 0 || topTie
                    ? `${color.border} ${color.bg}`
                    : 'border-zinc-800 bg-zinc-950/75'
                }`}
              >
                <div className="flex items-center gap-2">
                  {idx === 0 && !isTie ? (
                    <Crown className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Award
                      className={`h-4 w-4 ${
                        idx === 1 ? 'text-zinc-300' : 'text-zinc-600'
                      }`}
                    />
                  )}
                  <span className="text-xs font-black text-zinc-100">
                    {t.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-zinc-400">
                    {toPersianDigits(t.guessedCount)} درست
                  </span>
                  <span className="tabular-nums-fa rounded-lg bg-zinc-950 px-2.5 py-0.5 font-mono text-sm font-black text-white">
                    {toPersianDigits(t.score)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {isTie && (
            <button
              type="button"
              onClick={onTiebreaker}
              className="manga-btn flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-black text-zinc-950 hover:bg-amber-400 active:scale-[0.98]"
            >
              <Flame className="h-4 w-4" />
              <span>دور طلایی (تساوی‌شکن)</span>
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onRematch}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black active:scale-95 ${
                isTie
                  ? 'border border-zinc-700 bg-zinc-900 text-zinc-200'
                  : 'manga-btn bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>بازی مجدد</span>
            </button>
            <button
              type="button"
              onClick={onSettings}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 active:scale-95"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>تنظیمات</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
