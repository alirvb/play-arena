import { useCallback, useEffect, useState } from 'react'
import { ChessGame } from './games/chess/ChessGame'
import { ChessSetup } from './games/chess/ChessSetup'
import {
  isValidRoomCode,
  type OnlineChannelHandle,
  type OnlineMatchSnapshot,
} from './games/chess/online'
import { OnlineLobby } from './games/chess/OnlineLobby'
import type { ChessConfig } from './games/chess/types'
import { loadChessConfig, saveChessConfig } from './games/chess/utils'
import type { GameId } from './games/registry'
import { Hub } from './pages/Hub'
import { sound } from './utils/sound'
import {
  applyVisualTheme,
  loadVisualTheme,
  saveVisualTheme,
  type VisualTheme,
} from './utils/theme'

type RouteView = 'hub' | 'chess-setup' | 'chess-online-lobby' | 'chess-game'

function getInitialRoomParam(): string | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const room = params.get('room')?.trim() ?? ''
  return isValidRoomCode(room) ? room : null
}

function clearRoomQueryParam(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (url.searchParams.has('room')) {
    url.searchParams.delete('room')
    window.history.replaceState(
      {},
      '',
      `${url.pathname}${url.search}${url.hash}`,
    )
  }
}

export default function App() {
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(() =>
    getInitialRoomParam(),
  )
  const [view, setView] = useState<RouteView>(() =>
    getInitialRoomParam() ? 'chess-online-lobby' : 'hub',
  )
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted())
  const [visualTheme, setVisualTheme] = useState<VisualTheme>(() => {
    const initial = loadVisualTheme()
    applyVisualTheme(initial)
    return initial
  })
  const [chessConfig, setChessConfig] = useState<ChessConfig>(() => {
    const saved = loadChessConfig()
    if (getInitialRoomParam()) {
      return { ...saved, opponent: 'online' }
    }
    return saved
  })
  const [onlineSession, setOnlineSession] = useState<{
    snapshot: OnlineMatchSnapshot
    handle: OnlineChannelHandle
  } | null>(null)
  const [gameSessionKey, setGameSessionKey] = useState<number>(1)

  useEffect(() => {
    const unlockOnce = () => {
      sound.unlock()
      window.removeEventListener('pointerdown', unlockOnce)
    }
    window.addEventListener('pointerdown', unlockOnce, { passive: true })
    return () => window.removeEventListener('pointerdown', unlockOnce)
  }, [])

  useEffect(() => {
    applyVisualTheme(visualTheme)
  }, [visualTheme])

  const handleToggleVisualTheme = useCallback(() => {
    const next: VisualTheme = visualTheme === 'tactical' ? 'anime' : 'tactical'
    setVisualTheme(next)
    saveVisualTheme(next)
    applyVisualTheme(next)
    if (next === 'anime') {
      const updated: ChessConfig = { ...chessConfig, theme: 'shadow' }
      setChessConfig(updated)
      saveChessConfig(updated)
    }
    sound.playCard()
  }, [visualTheme, chessConfig])

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute()
    setMuted(nextMuted)
  }, [])

  const handleSelectGame = useCallback((gameId: GameId) => {
    if (gameId === 'chess') {
      sound.playSelect()
      setView('chess-setup')
    }
  }, [])

  const handleConfigChange = useCallback((next: ChessConfig) => {
    setChessConfig(next)
    saveChessConfig(next)
  }, [])

  const handleStartChess = useCallback(() => {
    if (chessConfig.opponent === 'online') {
      sound.playSelect()
      setOnlineSession((prev) => {
        prev?.handle.destroy()
        return null
      })
      setInviteRoomCode(null)
      setView('chess-online-lobby')
      return
    }
    sound.playCard()
    setOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    setGameSessionKey((k) => k + 1)
    setView('chess-game')
  }, [chessConfig.opponent])

  const handleOnlineMatchReady = useCallback(
    (snapshot: OnlineMatchSnapshot, handle: OnlineChannelHandle) => {
      clearRoomQueryParam()
      setInviteRoomCode(null)
      setOnlineSession((prev) => {
        if (prev && prev.handle !== handle) {
          prev.handle.destroy()
        }
        return { snapshot, handle }
      })
      setGameSessionKey((k) => k + 1)
      setView('chess-game')
    },
    [],
  )

  const handleLeaveToHub = useCallback(() => {
    clearRoomQueryParam()
    setInviteRoomCode(null)
    setOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    sound.playSelect()
    setView('hub')
  }, [])

  const handleLeaveToSetup = useCallback(() => {
    clearRoomQueryParam()
    setInviteRoomCode(null)
    setOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    sound.playSelect()
    setView('chess-setup')
  }, [])

  const handleQuickJoinRoom = useCallback((roomCode: string) => {
    sound.playSelect()
    setOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    setChessConfig((prev) => {
      const updated: ChessConfig = { ...prev, opponent: 'online' }
      saveChessConfig(updated)
      return updated
    })
    setInviteRoomCode(roomCode)
    setView('chess-online-lobby')
  }, [])

  if (view === 'chess-setup') {
    return (
      <ChessSetup
        config={chessConfig}
        visualTheme={visualTheme}
        onToggleVisualTheme={handleToggleVisualTheme}
        muted={muted}
        onToggleMute={handleToggleMute}
        onChange={handleConfigChange}
        onBack={handleLeaveToHub}
        onStart={handleStartChess}
      />
    )
  }

  if (view === 'chess-online-lobby') {
    return (
      <OnlineLobby
        config={chessConfig}
        initialRoomCode={inviteRoomCode}
        muted={muted}
        onToggleMute={handleToggleMute}
        onConfigChange={handleConfigChange}
        onBack={handleLeaveToSetup}
        onMatchReady={handleOnlineMatchReady}
      />
    )
  }

  if (view === 'chess-game') {
    return (
      <ChessGame
        key={gameSessionKey}
        config={chessConfig}
        visualTheme={visualTheme}
        onToggleVisualTheme={handleToggleVisualTheme}
        onlineMatch={onlineSession?.snapshot ?? null}
        onlineChannel={onlineSession?.handle ?? null}
        muted={muted}
        onToggleMute={handleToggleMute}
        onBackToHub={handleLeaveToHub}
        onOpenSettings={handleLeaveToSetup}
      />
    )
  }

  return (
    <Hub
      visualTheme={visualTheme}
      onToggleVisualTheme={handleToggleVisualTheme}
      muted={muted}
      onToggleMute={handleToggleMute}
      onSelectGame={handleSelectGame}
      onQuickJoinRoom={handleQuickJoinRoom}
    />
  )
}
