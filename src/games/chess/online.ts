import type { Color, PieceSymbol, Square } from 'chess.js'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type {
  GameMode,
  LastMoveInfo,
  TacticalCardType,
  TacticalState,
  TimeControl,
} from './types'

const CLIENT_ID_SESSION_KEY = 'play.ali-rvb.cv:client-id'

export function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'server'
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_SESSION_KEY)
    if (existing) return existing
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    window.sessionStorage.setItem(CLIENT_ID_SESSION_KEY, created)
    return created
  } catch {
    return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }
}

export function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000))
}

export function isValidRoomCode(value: string): boolean {
  return /^\d{4}$/.test(value)
}

export type OnlineRole = 'host' | 'guest'

export interface OnlinePresenceMeta {
  clientId: string
  nickname: string
  role: OnlineRole
  joinedAt: number
}

export interface OnlineMatchSnapshot {
  roomCode: string
  role: OnlineRole
  myColor: Color
  opponentColor: Color
  myName: string
  opponentName: string
  opponentClientId: string
  mode: GameMode
  timeControl: TimeControl
  fen: string
  tactical: TacticalState
  clocksMs: Record<Color, number>
  clockStarted: boolean
  lastMove: Omit<LastMoveInfo, 'id'> | null
  moveCount: number
  historyLen?: number
  isReconnect?: boolean
}

export type OnlineBroadcastPayload =
  | {
      type: 'join_request'
      senderId: string
      nickname: string
      timestamp: number
    }
  | {
      type: 'match_start'
      senderId: string
      targetId: string
      mode: GameMode
      timeControl: TimeControl
      hostColor: Color
      guestColor: Color
      hostName: string
      guestName: string
      hostClientId: string
      fen: string
      tactical: TacticalState
      clocksMs: Record<Color, number>
      clockStarted: boolean
      lastMove: Omit<LastMoveInfo, 'id'> | null
      moveCount: number
      historyLen?: number
      isReconnect: boolean
    }
  | {
      type: 'room_full'
      senderId: string
      targetId: string
    }
  | {
      type: 'move'
      senderId: string
      from: Square
      to: Square
      promotion?: Exclude<PieceSymbol, 'p' | 'k'>
      san: string
      fen: string
      clocksMs: Record<Color, number>
      moveNumber: number
      tactical?: TacticalState
    }
  | {
      type: 'card_used'
      senderId: string
      card: TacticalCardType
      target: Square
      tactical: TacticalState
    }
  | {
      type: 'resign'
      senderId: string
      color: Color
    }
  | {
      type: 'timeout'
      senderId: string
      loserColor: Color
    }
  | {
      type: 'draw_offer'
      senderId: string
      fromColor: Color
    }
  | {
      type: 'draw_response'
      senderId: string
      accepted: boolean
    }
  | {
      type: 'rematch_request'
      senderId: string
      fromColor: Color
    }
  | {
      type: 'rematch_accept'
      senderId: string
      hostColor: Color
      guestColor: Color
      fen: string
      tactical: TacticalState
      clocksMs: Record<Color, number>
    }
  | {
      type: 'emote'
      senderId: string
      emoteId: string
      text: string
      fromColor: Color
    }

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'

export interface ChannelHandlers {
  onMessage?: (payload: OnlineBroadcastPayload) => void
  onPresenceSync?: (members: OnlinePresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}

export interface OnlineChannelHandle {
  channel: RealtimeChannel
  roomCode: string
  clientId: string
  send: (payload: OnlineBroadcastPayload) => Promise<void>
  trackPresence: (meta: OnlinePresenceMeta) => Promise<void>
  getPresenceMembers: () => OnlinePresenceMeta[]
  setHandlers: (handlers: ChannelHandlers) => void
  destroy: () => void
}

export interface CreateRoomChannelOptions {
  roomCode: string
  clientId: string
  role: OnlineRole
  nickname: string
  onMessage: (payload: OnlineBroadcastPayload) => void
  onPresenceSync: (members: OnlinePresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}

function flattenPresence(
  state: Record<string, unknown[]>,
): OnlinePresenceMeta[] {
  const byClient = new Map<string, OnlinePresenceMeta>()
  for (const entries of Object.values(state)) {
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Partial<OnlinePresenceMeta>
      if (
        typeof item.clientId === 'string' &&
        typeof item.nickname === 'string' &&
        (item.role === 'host' || item.role === 'guest')
      ) {
        const existing = byClient.get(item.clientId)
        if (!existing || (item.joinedAt ?? 0) >= existing.joinedAt) {
          byClient.set(item.clientId, {
            clientId: item.clientId,
            nickname: item.nickname,
            role: item.role,
            joinedAt: typeof item.joinedAt === 'number' ? item.joinedAt : 0,
          })
        }
      }
    }
  }
  return Array.from(byClient.values())
}

export function createRoomChannel({
  roomCode,
  clientId,
  role,
  nickname,
  onMessage,
  onPresenceSync,
  onStatusChange,
}: CreateRoomChannelOptions): OnlineChannelHandle | null {
  if (!supabase) return null

  const channelName = `arena-chess-${roomCode}`
  const channel = supabase.channel(channelName, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: clientId },
    },
  })

  const handlers: ChannelHandlers = {
    onMessage,
    onPresenceSync,
    onStatusChange,
  }

  const getPresenceMembers = (): OnlinePresenceMeta[] => {
    const state = channel.presenceState() as Record<string, unknown[]>
    return flattenPresence(state)
  }

  channel.on('broadcast', { event: 'chess_event' }, ({ payload }) => {
    if (!payload || typeof payload !== 'object') return
    const typed = payload as OnlineBroadcastPayload
    if (!('senderId' in typed) || typed.senderId === clientId) return
    handlers.onMessage?.(typed)
  })

  channel.on('presence', { event: 'sync' }, () => {
    handlers.onPresenceSync?.(getPresenceMembers())
  })

  channel.on('presence', { event: 'join' }, () => {
    handlers.onPresenceSync?.(getPresenceMembers())
  })

  channel.on('presence', { event: 'leave' }, () => {
    handlers.onPresenceSync?.(getPresenceMembers())
  })

  const trackPresence = async (meta: OnlinePresenceMeta): Promise<void> => {
    try {
      await channel.track(meta)
    } catch {
      // Ignore transient track failures; reconnect will retry
    }
  }

  const send = async (payload: OnlineBroadcastPayload): Promise<void> => {
    try {
      await channel.send({
        type: 'broadcast',
        event: 'chess_event',
        payload,
      })
    } catch {
      // Handled gracefully by UI presence indicators
    }
  }

  channel.subscribe((status) => {
    handlers.onStatusChange?.(status as ChannelStatus)
    if (status === 'SUBSCRIBED') {
      void trackPresence({
        clientId,
        nickname,
        role,
        joinedAt: Date.now(),
      })
    }
  })

  const setHandlers = (next: ChannelHandlers) => {
    handlers.onMessage = next.onMessage
    handlers.onPresenceSync = next.onPresenceSync
    handlers.onStatusChange = next.onStatusChange
  }

  const destroy = () => {
    handlers.onMessage = undefined
    handlers.onPresenceSync = undefined
    handlers.onStatusChange = undefined
    void channel.untrack().catch(() => {})
    void supabase?.removeChannel(channel)
  }

  return {
    channel,
    roomCode,
    clientId,
    send,
    trackPresence,
    getPresenceMembers,
    setHandlers,
    destroy,
  }
}
