import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import type {
  OnlineChannelHandle,
  OnlineMatchSnapshot,
} from './games/chess/online'
import type { ChessConfig } from './games/chess/types'
import { loadChessConfig, saveChessConfig } from './games/chess/utils'
import {
  loadPantomimeConfig,
  savePantomimeConfig,
} from './games/pantomime/storage'
import type { PantomimeConfig } from './games/pantomime/types'
import type { GameId } from './games/registry'
import type {
  SnakesChannelHandle,
  SnakesOnlineSnapshot,
} from './games/snakes/online'
import { loadSnakesConfig, saveSnakesConfig } from './games/snakes/rules'
import type { SnakesConfig } from './games/snakes/types'
import type { UnoChannelHandle, UnoOnlineSnapshot } from './games/uno/online'
import { loadUnoConfig, saveUnoConfig } from './games/uno/rules'
import type { UnoConfig } from './games/uno/types'
import { Hub } from './pages/Hub'
import { sound } from './utils/sound'
import {
  applyVisualTheme,
  loadVisualTheme,
  saveVisualTheme,
  type VisualTheme,
} from './utils/theme'

// Route-level code-splitting for all 4 games so the initial Hub bundle stays lean
const ChessSetup = lazy(() =>
  import('./games/chess/ChessSetup').then((m) => ({ default: m.ChessSetup })),
)
const OnlineLobby = lazy(() =>
  import('./games/chess/OnlineLobby').then((m) => ({ default: m.OnlineLobby })),
)
const ChessGame = lazy(() =>
  import('./games/chess/ChessGame').then((m) => ({ default: m.ChessGame })),
)
const SnakesSetup = lazy(() =>
  import('./games/snakes/SnakesSetup').then((m) => ({
    default: m.SnakesSetup,
  })),
)
const SnakesOnlineLobby = lazy(() =>
  import('./games/snakes/SnakesOnlineLobby').then((m) => ({
    default: m.SnakesOnlineLobby,
  })),
)
const SnakesGame = lazy(() =>
  import('./games/snakes/SnakesGame').then((m) => ({ default: m.SnakesGame })),
)
const UnoSetup = lazy(() =>
  import('./games/uno/UnoSetup').then((m) => ({ default: m.UnoSetup })),
)
const UnoOnlineLobby = lazy(() =>
  import('./games/uno/UnoOnlineLobby').then((m) => ({
    default: m.UnoOnlineLobby,
  })),
)
const UnoGame = lazy(() =>
  import('./games/uno/UnoGame').then((m) => ({ default: m.UnoGame })),
)
const PantomimeSetup = lazy(() =>
  import('./games/pantomime/PantomimeSetup').then((m) => ({
    default: m.PantomimeSetup,
  })),
)
const PantomimeGame = lazy(() =>
  import('./games/pantomime/PantomimeGame').then((m) => ({
    default: m.PantomimeGame,
  })),
)

type RouteView =
  | 'hub'
  | 'chess-setup'
  | 'chess-online-lobby'
  | 'chess-game'
  | 'snakes-setup'
  | 'snakes-lobby'
  | 'snakes-game'
  | 'uno-setup'
  | 'uno-lobby'
  | 'uno-game'
  | 'pantomime-setup'
  | 'pantomime-game'

function isValidRoomCodeParam(value: string): boolean {
  return /^\d{4}$/.test(value)
}

function getInitialInvite(): { game: GameId; room: string } | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const room = params.get('room')?.trim() ?? ''
  if (!isValidRoomCodeParam(room)) return null
  const gameParam = params.get('game')?.trim().toLowerCase()
  const game: GameId =
    gameParam === 'snakes' || gameParam === 'snakes-and-ladders'
      ? 'snakes-and-ladders'
      : gameParam === 'uno'
        ? 'uno'
        : 'chess'
  return { game, room }
}

function clearInviteQueryParams(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  let changed = false
  if (url.searchParams.has('room')) {
    url.searchParams.delete('room')
    changed = true
  }
  if (url.searchParams.has('game')) {
    url.searchParams.delete('game')
    changed = true
  }
  if (changed) {
    window.history.replaceState(
      {},
      '',
      `${url.pathname}${url.search}${url.hash}`,
    )
  }
}

function RouteFallback({ visualTheme }: { visualTheme: VisualTheme }) {
  const isAnime = visualTheme === 'anime'
  return (
    <div className="arena-bg flex min-h-[100dvh] w-full flex-col items-center justify-center p-6">
      <div
        className={`manga-panel flex items-center gap-3 rounded-2xl border px-5 py-3.5 ${
          isAnime
            ? 'border-[#8B5CF6] bg-[#120D22] text-[#E9D5FF]'
            : 'border-zinc-800 bg-[#121216] text-zinc-200'
        }`}
      >
        <span
          className={`h-4 w-4 animate-spin rounded-full border-2 border-t-transparent ${
            isAnime ? 'border-[#F43F5E]' : 'border-emerald-400'
          }`}
        />
        <span className="text-xs font-extrabold">در حال بارگذاری بازی...</span>
      </div>
    </div>
  )
}

export default function App() {
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(
    () => getInitialInvite()?.room ?? null,
  )
  const [view, setView] = useState<RouteView>(() => {
    const invite = getInitialInvite()
    if (!invite) return 'hub'
    if (invite.game === 'snakes-and-ladders') return 'snakes-lobby'
    if (invite.game === 'uno') return 'uno-lobby'
    return 'chess-online-lobby'
  })
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted())
  const [visualTheme, setVisualTheme] = useState<VisualTheme>(() => {
    const initial = loadVisualTheme()
    applyVisualTheme(initial)
    return initial
  })

  const [chessConfig, setChessConfig] = useState<ChessConfig>(() => {
    const saved = loadChessConfig()
    if (getInitialInvite()?.game === 'chess') {
      return { ...saved, opponent: 'online' }
    }
    return saved
  })
  const [snakesConfig, setSnakesConfig] = useState<SnakesConfig>(() => {
    const saved = loadSnakesConfig()
    if (getInitialInvite()?.game === 'snakes-and-ladders') {
      return { ...saved, opponent: 'online' }
    }
    return saved
  })
  const [unoConfig, setUnoConfig] = useState<UnoConfig>(() => {
    const saved = loadUnoConfig()
    if (getInitialInvite()?.game === 'uno') {
      return { ...saved, opponent: 'online' }
    }
    return saved
  })
  const [pantomimeConfig, setPantomimeConfig] = useState<PantomimeConfig>(() =>
    loadPantomimeConfig(),
  )

  const [chessOnlineSession, setChessOnlineSession] = useState<{
    snapshot: OnlineMatchSnapshot
    handle: OnlineChannelHandle
  } | null>(null)
  const [snakesOnlineSession, setSnakesOnlineSession] = useState<{
    snapshot: SnakesOnlineSnapshot
    handle: SnakesChannelHandle
  } | null>(null)
  const [unoOnlineSession, setUnoOnlineSession] = useState<{
    snapshot: UnoOnlineSnapshot
    handle: UnoChannelHandle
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

  const cleanupAllOnlineSessions = useCallback(() => {
    setChessOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    setSnakesOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
    setUnoOnlineSession((prev) => {
      prev?.handle.destroy()
      return null
    })
  }, [])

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
    setMuted(sound.toggleMute())
  }, [])

  const handleSelectGame = useCallback((gameId: GameId) => {
    sound.playSelect()
    if (gameId === 'chess') setView('chess-setup')
    else if (gameId === 'snakes-and-ladders') setView('snakes-setup')
    else if (gameId === 'uno') setView('uno-setup')
    else setView('pantomime-setup')
  }, [])

  const handleChessConfigChange = useCallback((next: ChessConfig) => {
    setChessConfig(next)
    saveChessConfig(next)
  }, [])

  const handleSnakesConfigChange = useCallback((next: SnakesConfig) => {
    setSnakesConfig(next)
    saveSnakesConfig(next)
  }, [])

  const handleUnoConfigChange = useCallback((next: UnoConfig) => {
    setUnoConfig(next)
    saveUnoConfig(next)
  }, [])

  const handlePantomimeConfigChange = useCallback((next: PantomimeConfig) => {
    setPantomimeConfig(next)
    savePantomimeConfig(next)
  }, [])

  const handleStartChess = useCallback(() => {
    cleanupAllOnlineSessions()
    if (chessConfig.opponent === 'online') {
      sound.playSelect()
      setInviteRoomCode(null)
      setView('chess-online-lobby')
      return
    }
    sound.playCard()
    setGameSessionKey((k) => k + 1)
    setView('chess-game')
  }, [chessConfig.opponent, cleanupAllOnlineSessions])

  const handleStartSnakes = useCallback(() => {
    cleanupAllOnlineSessions()
    if (snakesConfig.opponent === 'online') {
      sound.playSelect()
      setInviteRoomCode(null)
      setView('snakes-lobby')
      return
    }
    sound.playCard()
    setGameSessionKey((k) => k + 1)
    setView('snakes-game')
  }, [snakesConfig.opponent, cleanupAllOnlineSessions])

  const handleStartUno = useCallback(() => {
    cleanupAllOnlineSessions()
    if (unoConfig.opponent === 'online') {
      sound.playSelect()
      setInviteRoomCode(null)
      setView('uno-lobby')
      return
    }
    sound.playCard()
    setGameSessionKey((k) => k + 1)
    setView('uno-game')
  }, [unoConfig.opponent, cleanupAllOnlineSessions])

  const handleStartPantomime = useCallback(() => {
    cleanupAllOnlineSessions()
    sound.playCard()
    setGameSessionKey((k) => k + 1)
    setView('pantomime-game')
  }, [cleanupAllOnlineSessions])

  const handleChessOnlineReady = useCallback(
    (snapshot: OnlineMatchSnapshot, handle: OnlineChannelHandle) => {
      clearInviteQueryParams()
      setInviteRoomCode(null)
      setChessOnlineSession((prev) => {
        if (prev && prev.handle !== handle) prev.handle.destroy()
        return { snapshot, handle }
      })
      setGameSessionKey((k) => k + 1)
      setView('chess-game')
    },
    [],
  )

  const handleSnakesOnlineReady = useCallback(
    (snapshot: SnakesOnlineSnapshot, handle: SnakesChannelHandle) => {
      clearInviteQueryParams()
      setInviteRoomCode(null)
      setSnakesOnlineSession((prev) => {
        if (prev && prev.handle !== handle) prev.handle.destroy()
        return { snapshot, handle }
      })
      setGameSessionKey((k) => k + 1)
      setView('snakes-game')
    },
    [],
  )

  const handleUnoOnlineReady = useCallback(
    (snapshot: UnoOnlineSnapshot, handle: UnoChannelHandle) => {
      clearInviteQueryParams()
      setInviteRoomCode(null)
      setUnoOnlineSession((prev) => {
        if (prev && prev.handle !== handle) prev.handle.destroy()
        return { snapshot, handle }
      })
      setGameSessionKey((k) => k + 1)
      setView('uno-game')
    },
    [],
  )

  const handleLeaveToHub = useCallback(() => {
    clearInviteQueryParams()
    setInviteRoomCode(null)
    cleanupAllOnlineSessions()
    sound.playSelect()
    setView('hub')
  }, [cleanupAllOnlineSessions])

  const handleLeaveToChessSetup = useCallback(() => {
    clearInviteQueryParams()
    setInviteRoomCode(null)
    cleanupAllOnlineSessions()
    sound.playSelect()
    setView('chess-setup')
  }, [cleanupAllOnlineSessions])

  const handleLeaveToSnakesSetup = useCallback(() => {
    clearInviteQueryParams()
    setInviteRoomCode(null)
    cleanupAllOnlineSessions()
    sound.playSelect()
    setView('snakes-setup')
  }, [cleanupAllOnlineSessions])

  const handleLeaveToUnoSetup = useCallback(() => {
    clearInviteQueryParams()
    setInviteRoomCode(null)
    cleanupAllOnlineSessions()
    sound.playSelect()
    setView('uno-setup')
  }, [cleanupAllOnlineSessions])

  const handleLeaveToPantomimeSetup = useCallback(() => {
    clearInviteQueryParams()
    setInviteRoomCode(null)
    cleanupAllOnlineSessions()
    sound.playSelect()
    setView('pantomime-setup')
  }, [cleanupAllOnlineSessions])

  const handleQuickJoinRoom = useCallback(
    (roomCode: string, game: GameId) => {
      sound.playSelect()
      cleanupAllOnlineSessions()
      setInviteRoomCode(roomCode)
      if (game === 'snakes-and-ladders') {
        setSnakesConfig((prev) => {
          const updated: SnakesConfig = { ...prev, opponent: 'online' }
          saveSnakesConfig(updated)
          return updated
        })
        setView('snakes-lobby')
      } else if (game === 'uno') {
        setUnoConfig((prev) => {
          const updated: UnoConfig = { ...prev, opponent: 'online' }
          saveUnoConfig(updated)
          return updated
        })
        setView('uno-lobby')
      } else {
        setChessConfig((prev) => {
          const updated: ChessConfig = { ...prev, opponent: 'online' }
          saveChessConfig(updated)
          return updated
        })
        setView('chess-online-lobby')
      }
    },
    [cleanupAllOnlineSessions],
  )

  const renderView = () => {
    if (view === 'chess-setup') {
      return (
        <ChessSetup
          config={chessConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          muted={muted}
          onToggleMute={handleToggleMute}
          onChange={handleChessConfigChange}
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
          onConfigChange={handleChessConfigChange}
          onBack={handleLeaveToChessSetup}
          onMatchReady={handleChessOnlineReady}
        />
      )
    }

    if (view === 'chess-game') {
      return (
        <ChessGame
          key={`chess-${gameSessionKey}`}
          config={chessConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          onlineMatch={chessOnlineSession?.snapshot ?? null}
          onlineChannel={chessOnlineSession?.handle ?? null}
          muted={muted}
          onToggleMute={handleToggleMute}
          onBackToHub={handleLeaveToHub}
          onOpenSettings={handleLeaveToChessSetup}
        />
      )
    }

    if (view === 'snakes-setup') {
      return (
        <SnakesSetup
          config={snakesConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          muted={muted}
          onToggleMute={handleToggleMute}
          onChange={handleSnakesConfigChange}
          onBack={handleLeaveToHub}
          onStart={handleStartSnakes}
        />
      )
    }

    if (view === 'snakes-lobby') {
      return (
        <SnakesOnlineLobby
          config={snakesConfig}
          initialRoomCode={inviteRoomCode}
          muted={muted}
          onToggleMute={handleToggleMute}
          onConfigChange={handleSnakesConfigChange}
          onBack={handleLeaveToSnakesSetup}
          onMatchReady={handleSnakesOnlineReady}
        />
      )
    }

    if (view === 'snakes-game') {
      return (
        <SnakesGame
          key={`snakes-${gameSessionKey}`}
          config={snakesConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          onlineMatch={snakesOnlineSession?.snapshot ?? null}
          onlineChannel={snakesOnlineSession?.handle ?? null}
          muted={muted}
          onToggleMute={handleToggleMute}
          onBackToHub={handleLeaveToHub}
          onOpenSettings={handleLeaveToSnakesSetup}
        />
      )
    }

    if (view === 'uno-setup') {
      return (
        <UnoSetup
          config={unoConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          muted={muted}
          onToggleMute={handleToggleMute}
          onChange={handleUnoConfigChange}
          onBack={handleLeaveToHub}
          onStart={handleStartUno}
        />
      )
    }

    if (view === 'uno-lobby') {
      return (
        <UnoOnlineLobby
          config={unoConfig}
          initialRoomCode={inviteRoomCode}
          muted={muted}
          onToggleMute={handleToggleMute}
          onConfigChange={handleUnoConfigChange}
          onBack={handleLeaveToUnoSetup}
          onMatchReady={handleUnoOnlineReady}
        />
      )
    }

    if (view === 'uno-game') {
      return (
        <UnoGame
          key={`uno-${gameSessionKey}`}
          config={unoConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          onlineMatch={unoOnlineSession?.snapshot ?? null}
          onlineChannel={unoOnlineSession?.handle ?? null}
          muted={muted}
          onToggleMute={handleToggleMute}
          onBackToHub={handleLeaveToHub}
          onOpenSettings={handleLeaveToUnoSetup}
        />
      )
    }

    if (view === 'pantomime-setup') {
      return (
        <PantomimeSetup
          config={pantomimeConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          muted={muted}
          onToggleMute={handleToggleMute}
          onChange={handlePantomimeConfigChange}
          onBack={handleLeaveToHub}
          onStart={handleStartPantomime}
        />
      )
    }

    if (view === 'pantomime-game') {
      return (
        <PantomimeGame
          key={`pantomime-${gameSessionKey}`}
          config={pantomimeConfig}
          visualTheme={visualTheme}
          onToggleVisualTheme={handleToggleVisualTheme}
          muted={muted}
          onToggleMute={handleToggleMute}
          onBackToHub={handleLeaveToHub}
          onOpenSettings={handleLeaveToPantomimeSetup}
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

  return (
    <Suspense fallback={<RouteFallback visualTheme={visualTheme} />}>
      {renderView()}
    </Suspense>
  )
}
