import { Eye, RefreshCw, RotateCcw, Settings, Trophy } from 'lucide-react'
import type { VisualTheme } from '../../utils/theme'
import { toPersianDigits } from '../chess/utils'
import {
  UNO_COLOR_META,
  UNO_COLORS,
  type UnoColor,
  type UnoGameOverInfo,
  type UnoPublicPlayer,
  type UnoRouletteReveal,
} from './types'
import { UnoCardView } from './UnoCard'

interface ColorPickerModalProps {
  title: string
  subtitle?: string
  onSelect: (color: UnoColor) => void
}

export function UnoColorPickerModal({
  title,
  subtitle,
  onSelect,
}: ColorPickerModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4">
      <div className="manga-panel animate-modal-enter w-full max-w-xs rounded-3xl border border-zinc-700 bg-[#121216] p-5 text-center shadow-2xl">
        <h3 className="text-base font-black text-zinc-100">{title}</h3>
        {subtitle && (
          <p className="mt-1 text-xs text-zinc-400">{subtitle}</p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {UNO_COLORS.map((color) => {
            const meta = UNO_COLOR_META[color]
            return (
              <button
                key={color}
                type="button"
                onClick={() => onSelect(color)}
                style={{ backgroundColor: meta.hex }}
                className="flex h-16 items-center justify-center rounded-2xl border-2 border-white/80 text-sm font-black text-white shadow-lg transition-transform active:scale-95"
              >
                {meta.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

interface SwapTargetModalProps {
  targets: UnoPublicPlayer[]
  onSelect: (targetId: string) => void
}

export function UnoSwapTargetModal({
  targets,
  onSelect,
}: SwapTargetModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4">
      <div className="manga-panel animate-modal-enter w-full max-w-xs rounded-3xl border border-violet-500/60 bg-[#121216] p-5 text-center shadow-2xl">
        <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/40 bg-violet-500/15 text-violet-300">
          <RefreshCw className="h-5 w-5" />
        </div>
        <h3 className="text-base font-black text-zinc-100">
          تعویض دست (کارت ۷)
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          یک حریف را برای تعویض کل دست انتخاب کنید
        </p>
        <div className="mt-4 space-y-2">
          {targets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className="flex w-full items-center justify-between rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-bold text-zinc-100 hover:border-violet-400 active:scale-[0.98]"
            >
              <span>{t.name}</span>
              <span className="tabular-nums-fa rounded-lg bg-zinc-800 px-2 py-0.5 text-[11px] text-amber-300">
                {toPersianDigits(t.handCount)} کارت
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

interface RouletteRevealModalProps {
  reveal: UnoRouletteReveal
  visualTheme: VisualTheme
  onClose: () => void
}

export function UnoRouletteRevealModal({
  reveal,
  visualTheme,
  onClose,
}: RouletteRevealModalProps) {
  const meta = UNO_COLOR_META[reveal.chosenColor]
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
      onClick={onClose}
    >
      <div
        className="manga-panel animate-modal-enter w-full max-w-sm rounded-3xl border border-rose-500/55 bg-[#121216] p-5 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-black text-zinc-100">
          نتیجه رولت رنگ ({reveal.targetName})
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          رنگ هدف:{' '}
          <span className={`font-black ${meta.text}`}>{meta.label}</span> —{' '}
          <span className="tabular-nums-fa font-bold text-zinc-200">
            {toPersianDigits(reveal.drawnCards.length)} کارت
          </span>
        </p>

        <div className="no-scrollbar mt-4 flex items-center justify-center gap-1 overflow-x-auto py-2">
          {reveal.drawnCards.slice(-8).map((c) => (
            <UnoCardView
              key={c.id}
              card={c}
              size="sm"
              visualTheme={visualTheme}
            />
          ))}
        </div>

        {reveal.eliminated && (
          <div className="mt-2 rounded-xl border border-rose-500/50 bg-rose-500/15 py-1.5 text-xs font-black text-rose-200">
            به ۲۵ کارت رسید و حذف شد (KO)!
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-zinc-950 active:scale-95"
        >
          ادامه
        </button>
      </div>
    </div>
  )
}

interface UnoPrivacyOverlayProps {
  playerName: string
  onReveal: () => void
}

export function UnoPrivacyOverlay({
  playerName,
  onReveal,
}: UnoPrivacyOverlayProps) {
  return (
    <button
      type="button"
      onClick={onReveal}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#09090B] p-6 text-center focus:outline-none"
    >
      <div className="arena-grid-pattern pointer-events-none absolute inset-0 opacity-40" />
      <div className="manga-panel animate-modal-enter relative flex w-full max-w-xs flex-col items-center rounded-3xl border border-zinc-800 bg-[#121216] px-6 py-8 shadow-2xl">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/12">
          <Eye className="h-7 w-7 text-emerald-400" />
        </div>
        <h2 className="text-base font-black text-zinc-100">
          نوبت {playerName}
        </h2>
        <p className="mt-2 text-xs text-zinc-400">
          برای نمایش کارت‌های خود لمس کنید
        </p>
        <div className="manga-btn mt-5 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-zinc-950">
          نمایش دست
        </div>
      </div>
    </button>
  )
}

interface UnoGameOverModalProps {
  info: UnoGameOverInfo
  isOnlineGuest?: boolean
  onRematch: () => void
  onSettings: () => void
}

export function UnoGameOverModal({
  info,
  isOnlineGuest = false,
  onRematch,
  onSettings,
}: UnoGameOverModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4">
      <div className="manga-panel animate-modal-enter w-full max-w-xs rounded-3xl border border-zinc-700/90 bg-[#121216] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/60 bg-amber-500/15 text-amber-300">
          <Trophy className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-black text-zinc-100">سلطان اونو!</h2>
        <p className="mt-1 text-xs font-bold text-zinc-300">
          برنده:{' '}
          <span className="text-emerald-300">{info.winnerName}</span>
          <span className="mr-1.5 text-[10px] text-zinc-500">
            ({info.reason === 'last-standing' ? 'تنها بازمانده' : 'اتمام کارت'})
          </span>
        </p>

        {/* Leaderboard */}
        <div className="mt-4 max-h-40 space-y-1.5 overflow-y-auto text-right">
          {info.standings.map((s, idx) => (
            <div
              key={s.id}
              className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs ${
                s.isWinner
                  ? 'border-amber-500/50 bg-amber-500/12 font-extrabold text-amber-200'
                  : 'border-zinc-800 bg-zinc-900/75 text-zinc-300'
              }`}
            >
              <span className="truncate">
                {toPersianDigits(idx + 1)}. {s.name}
              </span>
              <span className="tabular-nums-fa shrink-0 text-[10px]">
                {s.isWinner
                  ? 'برنده'
                  : s.eliminated
                    ? 'حذف (KO)'
                    : `${toPersianDigits(s.cardsLeft)} کارت`}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {!isOnlineGuest ? (
            <button
              type="button"
              onClick={onRematch}
              className="manga-btn flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-black text-zinc-950 active:scale-[0.98]"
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
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4" />
            <span>بازگشت به تنظیمات</span>
          </button>
        </div>
      </div>
    </div>
  )
}

interface UnoConfirmModalProps {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function UnoConfirmModal({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: UnoConfirmModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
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
            className="rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white active:scale-95"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 active:scale-95"
          >
            ادامه بازی
          </button>
        </div>
      </div>
    </div>
  )
}
