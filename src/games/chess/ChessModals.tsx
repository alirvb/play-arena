import type { Color, PieceSymbol } from 'chess.js'
import {
  Check,
  Crown,
  Eye,
  Handshake,
  Loader2,
  RotateCcw,
  Settings,
  Trophy,
} from 'lucide-react'
import { ChessPiece } from './pieces'
import { PIECE_NAMES_FA, type GameOverInfo } from './types'
import { colorLabelFa, toPersianDigits } from './utils'

interface PromotionModalProps {
  color: Color
  rotated?: boolean
  onSelect: (piece: Exclude<PieceSymbol, 'p' | 'k'>) => void
  onCancel: () => void
}

const PROMOTION_PIECES: readonly Exclude<PieceSymbol, 'p' | 'k'>[] = [
  'q',
  'r',
  'b',
  'n',
]

export function PromotionModal({
  color,
  rotated = false,
  onSelect,
  onCancel,
}: PromotionModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onCancel}
    >
      <div
        className={`animate-modal-enter w-full max-w-xs rounded-2xl border border-zinc-700 bg-[#121216] p-4 shadow-2xl ${
          rotated ? 'rotate-180' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 text-center">
          <h3 className="text-sm font-extrabold text-zinc-100">ارتقای سرباز</h3>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            مهره جدید را انتخاب کنید
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PROMOTION_PIECES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onSelect(p)}
              className="flex flex-col items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/90 p-2 transition-colors hover:border-emerald-500/70 hover:bg-emerald-500/10 active:scale-95"
            >
              <div className="h-11 w-11">
                <ChessPiece type={p} color={color} />
              </div>
              <span className="text-[11px] font-bold text-zinc-200">
                {PIECE_NAMES_FA[p]}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-3 w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 text-xs font-semibold text-zinc-400 transition-colors hover:text-zinc-200"
        >
          انصراف
        </button>
      </div>
    </div>
  )
}

interface PrivacyOverlayProps {
  nextTurn: Color
  onReveal: () => void
}

export function PrivacyOverlay({ nextTurn, onReveal }: PrivacyOverlayProps) {
  return (
    <button
      type="button"
      onClick={onReveal}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#09090B] p-6 text-center focus:outline-none"
    >
      <div className="arena-grid-pattern pointer-events-none absolute inset-0 opacity-40" />
      <div className="animate-modal-enter relative flex w-full max-w-xs flex-col items-center rounded-3xl border border-zinc-800 bg-[#121216] px-6 py-8 shadow-2xl">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/12">
          <Eye className="h-7 w-7 text-emerald-400" />
        </div>
        <div className="mb-3 h-10 w-10">
          <ChessPiece type="k" color={nextTurn} />
        </div>
        <h2 className="text-base font-black text-zinc-100">
          نوبت بازیکن {colorLabelFa(nextTurn)}
        </h2>
        <p className="mt-2 text-xs leading-5 text-zinc-400">
          برای نمایش صفحه لمس کنید
        </p>
        <div className="mt-5 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-zinc-950">
          نمایش صفحه
        </div>
      </div>
    </button>
  )
}

interface ConfirmActionModalProps {
  title: string
  description: string
  confirmLabel: string
  confirmTone: 'red' | 'amber'
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  confirmTone,
  secondaryActionLabel,
  onSecondaryAction,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onCancel}
    >
      <div
        className="animate-modal-enter w-full max-w-xs rounded-2xl border border-zinc-800 bg-[#121216] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-extrabold text-zinc-100">{title}</h3>
        <p className="mt-1.5 text-xs leading-5 text-zinc-400">{description}</p>
        <div className="mt-4 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onConfirm}
              className={`rounded-xl py-2.5 text-xs font-bold transition-colors active:scale-95 ${
                confirmTone === 'red'
                  ? 'bg-red-500 text-white hover:bg-red-400'
                  : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
              }`}
            >
              {confirmLabel}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 transition-colors hover:bg-zinc-800 active:scale-95"
            >
              ادامه بازی
            </button>
          </div>
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="w-full rounded-xl border border-amber-500/35 bg-amber-500/10 py-2 text-xs font-bold text-amber-300 transition-colors hover:border-amber-500/60 active:scale-95"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

interface GameOverModalProps {
  info: GameOverInfo
  isBotMode: boolean
  isOnlineMode?: boolean
  humanColor: Color
  rematchState?: 'idle' | 'sent' | 'received'
  onRematch: () => void
  onAcceptRematch?: () => void
  onSettings: () => void
}

export function GameOverModal({
  info,
  isBotMode,
  isOnlineMode = false,
  humanColor,
  rematchState = 'idle',
  onRematch,
  onAcceptRematch,
  onSettings,
}: GameOverModalProps) {
  const isDraw = info.winner === null
  const isSingleViewer = isBotMode || isOnlineMode
  const playerWon = isSingleViewer && info.winner === humanColor
  const playerLost =
    isSingleViewer && info.winner !== null && info.winner !== humanColor

  const headline = isDraw
    ? 'مسابقه مساوی شد'
    : playerWon
      ? 'پیروزی تاکتیکی!'
      : playerLost
        ? 'شکست در نبرد'
        : `برد بازیکن ${colorLabelFa(info.winner!)}`

  const accentClasses = isDraw
    ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
    : playerLost
      ? 'border-red-500/40 bg-red-500/12 text-red-300'
      : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="animate-modal-enter w-full max-w-xs rounded-3xl border border-zinc-700/90 bg-[#121216] p-6 text-center shadow-2xl">
        <div
          className={`mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border ${accentClasses}`}
        >
          {isDraw ? (
            <Handshake className="h-7 w-7" />
          ) : playerLost ? (
            <Crown className="h-7 w-7" />
          ) : (
            <Trophy className="h-7 w-7" />
          )}
        </div>

        <h2 className="text-lg font-black text-zinc-100">{headline}</h2>
        <p className="mt-1 text-xs font-semibold text-zinc-400">
          علت پایان: <span className="text-zinc-200">{info.reasonLabel}</span>
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2.5">
            <div className="text-[10px] text-zinc-500">
              {isDraw ? 'نتیجه' : 'برنده'}
            </div>
            <div className="mt-0.5 text-xs font-extrabold text-zinc-100">
              {isDraw ? 'تساوی' : colorLabelFa(info.winner!)}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2.5">
            <div className="text-[10px] text-zinc-500">تعداد حرکت</div>
            <div className="tabular-nums-fa mt-0.5 text-xs font-extrabold text-zinc-100">
              {toPersianDigits(info.totalMoves)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {isOnlineMode && rematchState === 'received' && onAcceptRematch ? (
            <button
              type="button"
              onClick={onAcceptRematch}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Check className="h-4 w-4" />
              <span>قبول بازی مجدد</span>
            </button>
          ) : isOnlineMode && rematchState === 'sent' ? (
            <button
              type="button"
              disabled
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 py-3 text-xs font-bold text-emerald-200"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در انتظار تأیید حریف...</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRematch}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-black text-zinc-950 transition-colors hover:bg-emerald-400 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>بازی مجدد</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSettings}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 transition-colors hover:border-zinc-700 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4" />
            <span>{isOnlineMode ? 'بازگشت به تنظیمات' : 'تنظیمات'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
