import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import {
  generateRoomCode,
  getOrCreateClientId,
  isValidRoomCode,
  type ChannelStatus,
} from '../chess/online'
import type {
  ActiveTrap,
  SnakesMode,
  SnakesMoveResolution,
  SnakesPlayer,
  SnakesPowerType,
  SnakesRuleOptions,
  SnakesTokenColorId,
} from './types'

export { generateRoomCode, getOrCreateClientId, isValidRoomCode }
export type SnakesOnlineRole = 'host' | 'guest'

export interface SnakesPresenceMeta {
  clientId: string
  nickname: string
  role: SnakesOnlineRole
  joinedAt: number
}

export interface SnakesLobbyMember {
  clientId: string
  nickname: string
  role: SnakesOnlineRole
  colorId: SnakesTokenColorId
  isOnline: boolean
}

export interface SnakesOnlineSnapshot {
  roomCode: string
  role: SnakesOnlineRole
  myClientId: string
  myPlayerId: string
  mode: SnakesMode
  rules: SnakesRuleOptions
  players: SnakesPlayer[]
  turnIndex: number
  traps: ActiveTrap[]
  turnCount: number
}

export type SnakesBroadcastPayload =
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
      mode: SnakesMode
      rules: SnakesRuleOptions
      members: SnakesLobbyMember[]
    }
  | {
      type: 'match_start'
      senderId: string
      mode: SnakesMode
      rules: SnakesRuleOptions
      players: SnakesPlayer[]
      turnIndex: number
      traps: ActiveTrap[]
      turnCount: number
    }
  | {
      type: 'power_used'
      senderId: string
      playerId: string
      power: SnakesPowerType
      players: SnakesPlayer[]
      traps: ActiveTrap[]
    }
  | {
      type: 'double_dice_rolled'
      senderId: string
      playerId: string
      dice: [number, number]
    }
  | {
      type: 'turn_move'
      senderId: string
      resolution: SnakesMoveResolution
      players: SnakesPlayer[]
      traps: ActiveTrap[]
      nextTurnIndex: number
      turnCount: number
      winnerId?: string
    }
  | {
      type: 'skip_turn'
      senderId: string
      skippedPlayerId: string
      nextTurnIndex: number
      traps: ActiveTrap[]
      turnCount: number
    }
  | {
      type: 'rematch_start'
      senderId: string
      players: SnakesPlayer[]
      turnIndex: number
      traps: ActiveTrap[]
      turnCount: number
    }
  | {
      type: 'emote'
      senderId: string
      playerId: string
      emoteId: string
      text: string
    }

export interface SnakesChannelHandlers {
  onMessage?: (payload: SnakesBroadcastPayload) => void
  onPresenceSync?: (members: SnakesPresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}

export interface SnakesChannelHandle {
  channel: RealtimeChannel
  roomCode: string
  clientId: string
  send: (payload: SnakesBroadcastPayload) => Promise<void>
  trackPresence: (meta: SnakesPresenceMeta) => Promise<void>
  getPresenceMembers: () => SnakesPresenceMeta[]
  setHandlers: (handlers: SnakesChannelHandlers) => void
  destroy: () => void
}

function flattenPresence(
  state: Record<string, unknown[]>,
): SnakesPresenceMeta[] {
  const byClient = new Map<string, SnakesPresenceMeta>()
  for (const entries of Object.values(state)) {
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Partial<SnakesPresenceMeta>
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

export function createSnakesRoomChannel(opts: {
  roomCode: string
  clientId: string
  role: SnakesOnlineRole
  nickname: string
  onMessage: (payload: SnakesBroadcastPayload) => void
  onPresenceSync: (members: SnakesPresenceMeta[]) => void
  onStatusChange?: (status: ChannelStatus) => void
}): SnakesChannelHandle | null {
  if (!supabase) return null

  const channel = supabase.channel(`arena-snakes-${opts.roomCode}`, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: opts.clientId },
    },
  })

  const handlers: SnakesChannelHandlers = {
    onMessage: opts.onMessage,
    onPresenceSync: opts.onPresenceSync,
    onStatusChange: opts.onStatusChange,
  }

  const getPresenceMembers = (): SnakesPresenceMeta[] =>
    flattenPresence(channel.presenceState() as Record<string, unknown[]>)

  channel.on('broadcast', { event: 'snakes_event' }, ({ payload }) => {
    if (!payload || typeof payload !== 'object') return
    const typed = payload as SnakesBroadcastPayload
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

  const trackPresence = async (meta: SnakesPresenceMeta): Promise<void> => {
    try {
      await channel.track(meta)
    } catch {
      // Transient failures retry on reconnect
    }
  }

  const send = async (payload: SnakesBroadcastPayload): Promise<void> => {
    try {
      await channel.send({
        type: 'broadcast',
        event: 'snakes_event',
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

  const setHandlers = (next: SnakesChannelHandlers) => {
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
