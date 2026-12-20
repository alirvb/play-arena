import { memo } from 'react'
import type { VisualTheme } from '../../utils/theme'
import type { UnoCard, UnoColor } from './types'

interface UnoCardProps {
  card: UnoCard
  size?: 'xs' | 'sm' | 'md' | 'lg'
  visualTheme?: VisualTheme
  playable?: boolean
  jumpIn?: boolean
  dimmed?: boolean
  selected?: boolean
  onClick?: () => void
  className?: string
  overrideColor?: UnoColor
}

const FACE_BG: Record<UnoCard['color'], string> = {
  red: '#E11D48',
  blue: '#2563EB',
  green: '#059669',
  yellow: '#D97706',
  wild: '#181825',
}

const FACE_DEEP: Record<UnoCard['color'], string> = {
  red: '#881337',
  blue: '#1E3A8A',
  green: '#064E3B',
  yellow: '#78350F',
  wild: '#09090E',
}

const SIZE_CLASSES: Record<NonNullable<UnoCardProps['size']>, string> = {
  xs: 'h-12 w-8.5 rounded-md text-[8px]',
  sm: 'h-16 w-11 rounded-lg text-[10px]',
  md: 'h-[86px] w-[58px] rounded-xl text-[11px]',
  lg: 'h-[112px] w-[76px] rounded-xl text-xs',
}

const INNER_RADIUS_CLASSES: Record<NonNullable<UnoCardProps['size']>, string> = {
  xs: 'rounded-[3px]',
  sm: 'rounded-[5px]',
  md: 'rounded-[9px]',
  lg: 'rounded-[9px]',
}

function cornerLabel(card: UnoCard): string {
  switch (card.kind) {
    case 'number':
      return String(card.value ?? 0)
    case 'skip':
      return '⊘'
    case 'reverse':
      return '⇄'
    case 'draw2':
      return '+2'
    case 'discard-all':
      return 'ALL'
    case 'skip-all':
      return '⊗'
    case 'wild':
      return 'W'
    case 'wild-draw4':
      return '+4'
    case 'wild-reverse-draw4':
      return '⇄4'
    case 'wild-draw6':
      return '+6'
    case 'wild-draw10':
      return '+10'
    case 'wild-roulette':
      return '◎'
  }
}

function CenterSymbol({ card }: { card: UnoCard }) {
  if (card.kind === 'number') {
    return (
      <span
        style={{ textShadow: '2px 2px 0 rgba(0,0,0,0.55)' }}
        className="font-mono text-[2.1em] font-black leading-none text-white"
      >
        {card.value}
      </span>
    )
  }

  if (card.kind === 'skip') {
    return (
      <svg viewBox="0 0 40 40" className="h-[54%] w-[54%]" aria-hidden="true">
        <circle
          cx="20"
          cy="20"
          r="14"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="5"
        />
        <line
          x1="10"
          y1="30"
          x2="30"
          y2="10"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (card.kind === 'skip-all') {
    return (
      <svg viewBox="0 0 44 44" className="h-[56%] w-[56%]" aria-hidden="true">
        <circle
          cx="22"
          cy="22"
          r="15"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.2"
        />
        <path
          d="M12 12L32 32M32 12L12 32"
          stroke="#FDE047"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (card.kind === 'reverse') {
    return (
      <svg viewBox="0 0 44 44" className="h-[56%] w-[56%]" aria-hidden="true">
        <path
          d="M10 17H30L25 11"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M34 27H14L19 33"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  if (card.kind === 'discard-all') {
    return (
      <svg viewBox="0 0 44 44" className="h-[58%] w-[58%]" aria-hidden="true">
        <rect
          x="8"
          y="9"
          width="17"
          height="23"
          rx="3"
          fill="rgba(255,255,255,0.45)"
          stroke="#FFFFFF"
          strokeWidth="2.2"
        />
        <rect
          x="14"
          y="12"
          width="17"
          height="23"
          rx="3"
          fill="rgba(255,255,255,0.7)"
          stroke="#FFFFFF"
          strokeWidth="2.2"
        />
        <rect
          x="20"
          y="15"
          width="16"
          height="21"
          rx="3"
          fill="#FFFFFF"
        />
        <path
          d="M28 19v13M23 26l5 6 5-6"
          fill="none"
          stroke="#09090B"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  if (card.kind === 'wild') {
    return (
      <svg viewBox="0 0 48 48" className="h-[64%] w-[64%]" aria-hidden="true">
        <path d="M24 4L44 24L24 24Z" fill="#E11D48" />
        <path d="M44 24L24 44L24 24Z" fill="#2563EB" />
        <path d="M24 44L4 24L24 24Z" fill="#F59E0B" />
        <path d="M4 24L24 4L24 24Z" fill="#10B981" />
        <circle cx="24" cy="24" r="6" fill="#181825" stroke="#FAFAFA" strokeWidth="2" />
      </svg>
    )
  }

  if (card.kind === 'wild-roulette') {
    return (
      <svg viewBox="0 0 48 48" className="h-[64%] w-[64%]" aria-hidden="true">
        <circle cx="24" cy="24" r="19" fill="#09090E" stroke="#FAFAFA" strokeWidth="2.5" />
        <path d="M24 24L24 7A17 17 0 0 1 41 24Z" fill="#E11D48" />
        <path d="M24 24L41 24A17 17 0 0 1 24 41Z" fill="#2563EB" />
        <path d="M24 24L24 41A17 17 0 0 1 7 24Z" fill="#F59E0B" />
        <path d="M24 24L7 24A17 17 0 0 1 24 7Z" fill="#10B981" />
        <circle cx="24" cy="24" r="5" fill="#FAFAFA" />
      </svg>
    )
  }

  // Draw cards: +2, +4, ⇄+4, +6, +10
  const label =
    card.kind === 'draw2'
      ? '+2'
      : card.kind === 'wild-draw4'
        ? '+4'
        : card.kind === 'wild-reverse-draw4'
          ? '⇄+4'
          : card.kind === 'wild-draw6'
            ? '+6'
            : '+10'

  return (
    <div className="flex flex-col items-center justify-center">
      {card.color === 'wild' && (
        <div className="mb-0.5 grid h-3.5 w-3.5 grid-cols-2 overflow-hidden rounded-full border border-white/80">
          <span className="bg-[#E11D48]" />
          <span className="bg-[#2563EB]" />
          <span className="bg-[#10B981]" />
          <span className="bg-[#F59E0B]" />
        </div>
      )}
      <span
        style={{ textShadow: '2px 2px 0 rgba(0,0,0,0.65)' }}
        className={`font-mono font-black leading-none text-white ${
          card.kind === 'wild-draw10'
            ? 'text-[1.45em]'
            : card.kind === 'wild-reverse-draw4'
              ? 'text-[1.3em]'
              : 'text-[1.75em]'
        }`}
      >
        {label}
      </span>
    </div>
  )
}

export const UnoCardView = memo(function UnoCardView({
  card,
  size = 'md',
  visualTheme = 'tactical',
  playable = false,
  jumpIn = false,
  dimmed = false,
  selected = false,
  onClick,
  className = '',
  overrideColor,
}: UnoCardProps) {
  const isAnime = visualTheme === 'anime'
  const effectiveColor =
    overrideColor && card.color === 'wild' ? overrideColor : card.color
  const bg = FACE_BG[effectiveColor]
  const deep = FACE_DEEP[effectiveColor]
  const corner = cornerLabel(card)
  const clickable = Boolean(onClick)

  const Wrapper = clickable ? 'button' : 'div'

  return (
    <Wrapper
      type={clickable ? 'button' : undefined}
      onClick={onClick}
      disabled={clickable && dimmed && !jumpIn}
      dir="ltr"
      style={{
        backgroundColor: isAnime ? '#07070C' : '#0E0E12',
        touchAction: 'manipulation',
      }}
      className={`relative shrink-0 select-none overflow-hidden p-[3px] transition-transform duration-150 ${
        SIZE_CLASSES[size]
      } ${
        isAnime
          ? 'border-2 border-[#FAFAFA]/90 shadow-[2px_3px_0_rgba(139,92,246,0.55)]'
          : 'border border-zinc-700/90 shadow-lg'
      } ${
        jumpIn
          ? 'animate-uno-jump-pulse -translate-y-2.5 ring-2 ring-cyan-300'
          : playable || selected
            ? '-translate-y-2 ring-2 ring-emerald-300/95'
            : ''
      } ${dimmed && !jumpIn ? 'opacity-50' : ''} ${
        clickable ? 'cursor-pointer active:scale-95 disabled:cursor-default' : ''
      } ${className}`}
    >
      <div
        style={{
          background: `linear-gradient(155deg, ${bg} 0%, ${deep} 100%)`,
        }}
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${INNER_RADIUS_CLASSES[size]}`}
      >
        {/* Subtle anime halftone corner texture */}
        {isAnime && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-22"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.65) 0.8px, transparent 0.8px)',
              backgroundSize: '6px 6px',
            }}
          />
        )}

        {/* Inner tilted oval emblem */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-[80%] w-[78%] -rotate-[22deg] rounded-full border-2 border-white/75 bg-black/22"
        />

        {/* Top-left corner index */}
        <span
          style={{ textShadow: '1px 1px 0 rgba(0,0,0,0.6)' }}
          className="pointer-events-none absolute left-1 top-0.5 font-mono text-[0.78em] font-black leading-none text-white"
        >
          {corner}
        </span>

        {/* Center crisp vector symbol */}
        <div className="pointer-events-none relative z-10 flex h-full w-full items-center justify-center">
          <CenterSymbol card={card} />
        </div>

        {/* Bottom-right corner index */}
        <span
          style={{ textShadow: '1px 1px 0 rgba(0,0,0,0.6)' }}
          className="pointer-events-none absolute bottom-0.5 right-1 rotate-180 font-mono text-[0.78em] font-black leading-none text-white"
        >
          {corner}
        </span>

        {/* Jump-In electric badge */}
        {jumpIn && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-cyan-400 py-[1px] text-center text-[8px] font-black text-zinc-950">
            پرش!
          </span>
        )}
      </div>
    </Wrapper>
  )
})

interface UnoCardBackProps {
  size?: 'xs' | 'sm' | 'md' | 'lg'
  visualTheme?: VisualTheme
  stackCount?: number
  onClick?: () => void
  className?: string
  disabled?: boolean
}

export const UnoCardBack = memo(function UnoCardBack({
  size = 'md',
  visualTheme = 'tactical',
  stackCount,
  onClick,
  className = '',
  disabled = false,
}: UnoCardBackProps) {
  const isAnime = visualTheme === 'anime'
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      style={{ touchAction: 'manipulation' }}
      className={`relative shrink-0 select-none overflow-hidden p-[3px] ${
        SIZE_CLASSES[size]
      } ${
        isAnime
          ? 'border-2 border-[#8B5CF6] bg-[#07070C] shadow-[3px_3px_0_rgba(244,63,94,0.5)]'
          : 'border border-zinc-600 bg-[#09090B] shadow-lg'
      } ${
        onClick
          ? 'cursor-pointer transition-transform active:scale-95 disabled:opacity-60'
          : ''
      } ${className}`}
    >
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${INNER_RADIUS_CLASSES[size]} ${
          isAnime
            ? 'bg-gradient-to-br from-[#1C0E33] via-[#0A0714] to-[#2A0818]'
            : 'bg-gradient-to-br from-zinc-800 via-zinc-950 to-zinc-900'
        }`}
      >
        <span
          className={`flex h-[68%] w-[78%] -rotate-[22deg] items-center justify-center rounded-full border-2 ${
            isAnime
              ? 'border-[#F43F5E] bg-[#090512]'
              : 'border-emerald-500/75 bg-zinc-950'
          }`}
        >
          <span
            dir="ltr"
            className={`font-mono text-[0.95em] font-black tracking-tight ${
              isAnime ? 'text-[#FAFAFA]' : 'text-emerald-300'
            }`}
          >
            UNO
          </span>
        </span>
        {stackCount !== undefined && stackCount > 0 && (
          <span className="tabular-nums-fa absolute inset-x-0 bottom-0.5 text-center font-mono text-[0.8em] font-black text-rose-300">
            +{stackCount}
          </span>
        )}
      </div>
    </Wrapper>
  )
})
