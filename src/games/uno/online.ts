import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import {
  generateRoomCode,
  getOrCreateClientId,
  isValidRoomCode,
  type ChannelStatus,
} from '../chess/online'
import type {
  UnoCard,
  UnoColor,
  UnoGameState,
  UnoMode,
  UnoPublicState,
  UnoRouletteReveal,
  UnoRuleOptions,
} from './types'

export { generateRoomCode, getOrCreateClientId, isValidRoomCode }
export type UnoOnlineRole = 'host' | 'guest'

export interface UnoPresenceMeta {
  clientId: string
  nickname: string
  role: UnoOnlineRole
  joinedAt: number
}

export interface UnoLobbyMember {
  clientId: string
  nickname: string
  role: UnoOnlineRole
  isOnline: boolean
}

export interface UnoOnlineSnapshot {
  roomCode: string
  role: UnoOnlineRole
  myClientId: string
  myPlayerId: string
  mode: UnoMode
  rules: UnoRuleOptions
  initialPublicState: UnoPublicState
  initialMyHand: UnoCard[]
  // Only populated on host!
  authoritativeState?: UnoGameState
}

export type UnoActionRequest =
  | { kind: 'play_card'; cardId: string; isJumpIn?: boolean }
  | { kind: 'draw_card' }
  | { kind: 'pass_turn' }
  | { kind: 'choose_color'; color: UnoColor }
  | { kind: 'choose_swap'; targetPlayerId: string }
  | { kind: 'roulette_pick'; color: UnoColor }
  | { kind: 'uno_shout' }
  | { kind: 'catch_uno'; targetPlayerId: string }

export type UnoBroadcastPayload =
  | {
      type: 'join_request'
      senderId: string
      nickname: string
      timestamp: number
    }
  | {
      type: 'room_rejected'
      senderId: string
      targetId: string
      reason: 'full' | 'in_progress'
    }
  | {
      type: 'lobby_sync'
      senderId: string
      mode: UnoMode
      rules: UnoRuleOptions
      members: UnoLobbyMember[]
    }
  | {
      type: 'match_start'
      senderId: string
      publicState: UnoPublicState
    }
  | {
      type: 'public_state'
      senderId: string
      state: UnoPublicState
      rouletteReveal?: UnoRouletteReveal
    }
  | {
      type: 'hand_sync'
      senderId: string
      targetClientId: string
      playerId: string
      hand: UnoCard[]
    }
  | {
      type: 'action_request'
      senderId: string
      playerId: string
      action: UnoActionRequest
    }
  | {
      type: 'rematch_start'
      senderId: string
      publicState: UnoPublicState
    }
  | {
      type: 'emote'
      senderId: string
      playerId: string
      emoteId: string
      text: string
    }

export interface UnoChannelHandlers {
  onMessage?: (payload: UnoBroadcastPayload) => void
  onPresenceSync?: (members: UnoPresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}

export interface UnoChannelHandle {
  channel: RealtimeChannel
  roomCode: string
  clientId: string
  send: (payload: UnoBroadcastPayload) => Promise<void>
  trackPresence: (meta: UnoPresenceMeta) => Promise<void>
  getPresenceMembers: () => UnoPresenceMeta[]
  setHandlers: (handlers: UnoChannelHandlers) => void
  destroy: () => void
}

function flattenPresence(
  state: Record<string, unknown[]>,
): UnoPresenceMeta[] {
  const byClient = new Map<string, UnoPresenceMeta>()
  for (const entries of Object.values(state)) {
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Partial<UnoPresenceMeta>
      if (
        typeof item.clientId === 'string' &&
        typeof item.nickname === 'string' &&
        (item.role === 'host' || item.role === 'guest')
      ) {
        const prev = byClient.get(item.clientId)
        if (!prev || (item.joinedAt ?? 0) >= prev.joinedAt) {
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

export function createUnoRoomChannel(opts: {
  roomCode: string
  clientId: string
  role: UnoOnlineRole
  nickname: string
  onMessage: (payload: UnoBroadcastPayload) => void
  onPresenceSync: (members: UnoPresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}): UnoChannelHandle | null {
  if (!supabase) return null

  const channel = supabase.channel(`arena-uno-${opts.roomCode}`, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: opts.clientId },
    },
  })

  const handlers: UnoChannelHandlers = {
    onMessage: opts.onMessage,
    onPresenceSync: opts.onPresenceSync,
    onStatusChange: opts.onStatusChange,
  }

  const getPresenceMembers = (): UnoPresenceMeta[] =>
    flattenPresence(channel.presenceState() as Record<string, unknown[]>)

  channel.on('broadcast', { event: 'uno_event' }, ({ payload }) => {
    if (!payload || typeof payload !== 'object') return
    const typed = payload as UnoBroadcastPayload
    if (!('senderId' in typed) || typed.senderId === opts.clientId) return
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

  const trackPresence = async (meta: UnoPresenceMeta): Promise<void> => {
    try {
      await channel.track(meta)
    } catch {
      // Transient failures retry on reconnect
    }
  }

  const send = async (payload: UnoBroadcastPayload): Promise<void> => {
    try {
      await channel.send({
        type: 'broadcast',
        event: 'uno_event',
        payload,
      })
    } catch {
      // Handled gracefully by UI presence status
    }
  }

  channel.subscribe((status) => {
    handlers.onStatusChange?.(status as ChannelStatus)
    if (status === 'SUBSCRIBED') {
      void trackPresence({
        clientId: opts.clientId,
        nickname: opts.nickname,
        role: opts.role,
        joinedAt: Date.now(),
      })
    }
  })

  const setHandlers = (next: UnoChannelHandlers) => {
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
    roomCode: opts.roomCode,
    clientId: opts.clientId,
    send,
    trackPresence,
    getPresenceMembers,
    setHandlers,
    destroy,
  }
}
