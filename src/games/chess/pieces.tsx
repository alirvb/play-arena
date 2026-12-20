import { memo } from 'react'
import type { Color, PieceSymbol } from 'chess.js'

interface PieceProps {
  type: PieceSymbol
  color: Color
  className?: string
}

interface Palette {
  body: string
  shade: string
  highlight: string
  stroke: string
  detail: string
  eyeFill: string
}

const WHITE_PALETTE: Palette = {
  body: '#F4F6F9',
  shade: '#CBD5E1',
  highlight: '#FFFFFF',
  stroke: '#0F172A',
  detail: '#1E293B',
  eyeFill: '#0F172A',
}

const BLACK_PALETTE: Palette = {
  body: '#26272E',
  shade: '#131317',
  highlight: '#52525B',
  stroke: '#D4D4D8',
  detail: '#A1A1AA',
  eyeFill: '#E4E4E7',
}

function PawnSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Subtle right-side shading bevel */}
      <path
        d="M22.5 10.1c1.7 0 2.9 1.35 2.9 2.9 0 1.2-.55 2.05-1.2 2.7 2.2 1 3.7 3.05 3.7 5.3 0 1.9-.95 3.55-2.55 4.65 2.95 1.3 6.6 5.2 7.2 12.65h-9.05c1.15-4.3 1-8.7-.6-12.65 1.15-.95 1.9-2.45 1.9-4.1 0-2.15-1.1-4.1-2.75-5.15.6-.7.95-1.55.95-2.5 0-1.5-.3-2.9-.5-3.8z"
        fill={p.shade}
        opacity="0.6"
      />
      {/* Left-edge highlight */}
      <path
        d="M19.8 11.4c-.5.9-.3 2.3.5 3.1M17.7 20.6c.2-1.8 1.2-3.4 2.7-4.3M14.2 35.8c.8-3.5 2.7-6.5 5-8"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.15"
        opacity="0.65"
      />
      {/* Base rim detail */}
      <path
        d="M11.6 38.2h21.8"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.25"
        opacity="0.7"
      />
    </g>
  )
}

function RookSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5l-3 3v12.5l1.5 2.5h-20l1.5-2.5V17l-3-3z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Shade bevel */}
      <path
        d="M23.5 14h9.2l-2.3 2.5v13l1.3 2h-8.2V14z"
        fill={p.shade}
        opacity="0.58"
      />
      <path
        d="M23.5 32.5h8.8v3h-8.8v-3zM23.5 36.5h11.8v2H23.5v-2z"
        fill={p.shade}
        opacity="0.55"
      />
      {/* Structural horizontal lines */}
      <path
        d="M11.5 14h22M14.2 17h16.6M14.2 29.5h16.6M12.2 32h20.6"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.15"
      />
      {/* Specular highlight */}
      <path
        d="M15.8 18.4v9.6M12.8 10.6v2.2"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.15"
        opacity="0.65"
      />
    </g>
  )
}

function KnightSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* Main body + mane */}
      <path
        d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Head + snout */}
      <path
        d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Sculpted shade along neck and back */}
      <path
        d="M23.6 11.4c8.6 1.5 13.4 7.7 13.2 26.6H26c.8-7.5 3.6-14.2 1.2-21.3-.9-2.7-2.2-4.2-3.6-5.3z"
        fill={p.shade}
        opacity="0.62"
      />
      {/* Mane ridge */}
      <path
        d="M24.55 10.4L24.1 11.85 24.6 12c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
        fill={p.detail}
        opacity="0.55"
      />
      {/* Specular highlight on cheek */}
      <path
        d="M12.2 16.5c-1.8 3-3.5 6.4-4 9"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.15"
        opacity="0.6"
      />
      {/* Eye and nostril */}
      <path
        d="M9.5 25.5A.65.65 0 1 1 8.2 25.5a.65.65 0 1 1 1.3 0z"
        fill={p.eyeFill}
      />
      <path
        d="M15.1 15.2a.55 1.35 30 1 1-.95-.55.55 1.35 30 1 1 .95.55z"
        fill={p.eyeFill}
      />
      {/* Base bar */}
      <path
        d="M15.2 38.2h22.4"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.2"
        opacity="0.7"
      />
    </g>
  )
}

function BishopSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* Ribbons / base */}
      <path
        d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Mitre body */}
      <path
        d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Finial orb */}
      <circle
        cx="22.5"
        cy="8"
        r="2.4"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.45"
      />
      {/* Right-side shade */}
      <path
        d="M22.5 11.4c4.9 2.1 7.2 6.8 6.4 10.8-.5 2.2-1.8 3.6-2.9 4.2 1.8.8 3.2 2.1 3.3 3.8v1.2c-2 1.4-4.5 1.8-6.8 1.8V11.4z"
        fill={p.shade}
        opacity="0.58"
      />
      {/* Specular left curve */}
      <path
        d="M16.8 22.8c-1.2-3.5-.1-7.8 3.2-10.1"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.2"
        opacity="0.65"
      />
      {/* Collar & cross slit */}
      <path
        d="M17.5 26h10M15.4 30h14.2M22.5 15.8v5.2M20 18.2h5"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.35"
      />
    </g>
  )
}

function QueenSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* Crown spikes */}
      <path
        d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Lower body & base */}
      <path
        d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Shade bevel on right side */}
      <path
        d="M22.5 25.3c4.7 0 9.4.3 12.6 1 0 1.4-1.2 1.8-2 3.3-.7 1.3-.7 1.5-.3 3.4 1.1.8 1.2 1.7 1.2 2.2.8.8.4 1.7-.4 2.1-3.3.5-7.3.8-11.1.8V25.3z"
        fill={p.shade}
        opacity="0.58"
      />
      {/* Crown pearls */}
      {[
        [6, 12],
        [14, 9],
        [22.5, 8],
        [31, 9],
        [39, 12],
      ].map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="1.95"
          fill={p.body}
          stroke={p.stroke}
          strokeWidth="1.4"
        />
      ))}
      {/* Inner rings */}
      <path
        d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0M11 36.6c7.5-1 15.5-1 23 0"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.2"
      />
      {/* Highlight */}
      <path
        d="M11.5 24.5l-2.3-8.3M15.8 23.4l-.8-9.2"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.05"
        opacity="0.58"
      />
    </g>
  )
}

function KingSvg({ p }: { p: Palette }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* Cross */}
      <path
        d="M22.5 11.63V6M20 8h5"
        fill="none"
        stroke={p.stroke}
        strokeWidth="1.85"
      />
      {/* Top dome */}
      <path
        d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Arches */}
      <path
        d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
        fill={p.body}
        stroke={p.stroke}
        strokeWidth="1.5"
      />
      {/* Right-side shade */}
      <path
        d="M22.6 24.2c2.5-6.6 10.4-9.5 14.3-4.6 2.5 4.8-3.6 8.5-5.3 9.7v6.8c-2.8 1.6-6 2.3-9 2.3V24.2z"
        fill={p.shade}
        opacity="0.58"
      />
      {/* Inner arch bands */}
      <path
        d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"
        fill="none"
        stroke={p.detail}
        strokeWidth="1.25"
      />
      {/* Left-edge specular curve */}
      <path
        d="M8.8 26.8c-1.8-2.4-2.1-5-.8-6.9 2.2-3.4 7.7-2.6 10.7 1.2"
        fill="none"
        stroke={p.highlight}
        strokeWidth="1.15"
        opacity="0.6"
      />
    </g>
  )
}

export const ChessPiece = memo(function ChessPiece({
  type,
  color,
  className = 'w-full h-full',
}: PieceProps) {
  const palette = color === 'w' ? WHITE_PALETTE : BLACK_PALETTE
  return (
    <svg
      viewBox="0 0 45 45"
      className={`chess-piece-svg ${className}`}
      data-color={color}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {type === 'p' && <PawnSvg p={palette} />}
      {type === 'r' && <RookSvg p={palette} />}
      {type === 'n' && <KnightSvg p={palette} />}
      {type === 'b' && <BishopSvg p={palette} />}
      {type === 'q' && <QueenSvg p={palette} />}
      {type === 'k' && <KingSvg p={palette} />}
    </svg>
  )
})
