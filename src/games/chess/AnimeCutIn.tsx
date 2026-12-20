import { memo } from 'react'

export type AnimeCutInTone = 'crimson' | 'violet' | 'cyan' | 'amber'

export interface AnimeCutInEvent {
  id: number
  title: string
  kanji: string
  tone: AnimeCutInTone
}

interface AnimeCutInProps {
  event: AnimeCutInEvent | null
}

const TONE_STYLES: Record<
  AnimeCutInTone,
  {
    bg: string
    border: string
    kanjiColor: string
    edge: string
  }
> = {
  crimson: {
    bg: 'bg-[#0D0610]/96',
    border: 'border-[#F43F5E]',
    kanjiColor: 'text-[#F43F5E]',
    edge: 'shadow-[0_0_0_2px_#FAFAFA,0_6px_0_rgba(244,63,94,0.6)]',
  },
  violet: {
    bg: 'bg-[#0B0718]/96',
    border: 'border-[#8B5CF6]',
    kanjiColor: 'text-[#A78BFA]',
    edge: 'shadow-[0_0_0_2px_#FAFAFA,0_6px_0_rgba(139,92,246,0.65)]',
  },
  cyan: {
    bg: 'bg-[#051218]/96',
    border: 'border-cyan-400',
    kanjiColor: 'text-cyan-300',
    edge: 'shadow-[0_0_0_2px_#FAFAFA,0_6px_0_rgba(34,211,238,0.6)]',
  },
  amber: {
    bg: 'bg-[#140E05]/96',
    border: 'border-amber-400',
    kanjiColor: 'text-amber-300',
    edge: 'shadow-[0_0_0_2px_#FAFAFA,0_6px_0_rgba(245,158,11,0.6)]',
  },
}

export const AnimeCutIn = memo(function AnimeCutIn({ event }: AnimeCutInProps) {
  if (!event) return null
  const style = TONE_STYLES[event.tone]

  return (
    <div
      key={event.id}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      <div
        className={`animate-manga-cutin relative flex w-[118%] items-center justify-center gap-3 border-y-2 py-2.5 ${style.bg} ${style.border} ${style.edge}`}
      >
        <div className="manga-speed-lines pointer-events-none absolute inset-0 opacity-55" />
        <span
          className={`relative z-10 font-mono text-xs font-black tracking-[0.2em] opacity-90 sm:text-sm ${style.kanjiColor}`}
        >
          {event.kanji}
        </span>
        <span className="relative z-10 text-lg font-black tracking-tight text-[#FAFAFA] drop-shadow-[2px_2px_0_#07070C] sm:text-2xl">
          {event.title}
        </span>
        <span
          className={`relative z-10 font-mono text-xs font-black tracking-[0.2em] opacity-90 sm:text-sm ${style.kanjiColor}`}
        >
          {event.kanji}
        </span>
      </div>
    </div>
  )
})
