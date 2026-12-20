import { RotateCcw, Settings, Trophy } from 'lucide-react'
import { toPersianDigits } from '../chess/utils'
import { SNAKES_TOKEN_PALETTES, type SnakesGameOverInfo } from './types'

interface SnakesGameOverModalProps {
  info: SnakesGameOverInfo
  isOnlineHost?: boolean
  isOnlineGuest?: boolean
  onRematch: () => void
  onSettings: () => void
}

export function SnakesGameOverModal({
  info,
  isOnlineGuest = false,
  onRematch,
  onSettings,
}: SnakesGameOverModalProps) {
  const pal = SNAKES_TOKEN_PALETTES[info.winnerColorId]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="manga-panel animate-modal-enter w-full max-w-xs rounded-3xl border border-zinc-700/90 bg-[#121216] p-6 text-center shadow-2xl">
        <div
          style={{ borderColor: pal.fill, color: pal.fill }}
          className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border-2 bg-zinc-950"
        >
          <Trophy className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-black text-zinc-100">سلطان آرنا!</h2>
        <p className="mt-1 text-xs font-bold text-zinc-300">
          برنده:{' '}
          <span className={pal.textClass}>{info.winnerName}</span>
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2.5">
            <div className="text-[10px] text-zinc-500">رنگ مهره</div>
            <div className={`mt-0.5 text-xs font-extrabold ${pal.textClass}`}>
              {pal.label}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2.5">
            <div className="text-[10px] text-zinc-500">تعداد نوبت</div>
            <div className="tabular-nums-fa mt-0.5 text-xs font-extrabold text-zinc-100">
              {toPersianDigits(info.totalTurns)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {!isOnlineGuest ? (
            <button
              type="button"
              onClick={onRematch}
              className="manga-btn flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>بازی مجدد</span>
            </button>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 py-2.5 text-[11px] font-bold text-zinc-400">
              منتظر شروع مجدد توسط میزبان...
            </div>
          )}

          <button
            type="button"
            onClick={onSettings}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4" />
            <span>بازگشت به تنظیمات</span>
          </button>
        </div>
      </div>
    </div>
  )
}

interface SnakesConfirmModalProps {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function SnakesConfirmModal({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: SnakesConfirmModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onCancel}
    >
      <div
        className="manga-panel animate-modal-enter w-full max-w-xs rounded-2xl border border-zinc-800 bg-[#121216] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-extrabold text-zinc-100">{title}</h3>
        <p className="mt-1.5 text-xs leading-5 text-zinc-400">{description}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white hover:bg-rose-400 active:scale-95"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800 active:scale-95"
          >
            ادامه بازی
          </button>
        </div>
      </div>
    </div>
  )
}
