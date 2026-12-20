import { Chess, type Color, type Move } from 'chess.js'
import {
  pickAiCardAction,
  pickAiMoveDetailed,
  type AiCardDecision,
} from './ai'
import type { BotDifficulty, GameMode, TacticalState } from './types'

export interface AiWorkerRequest {
  requestId: number
  action: 'move' | 'card_and_move'
  fen: string
  difficulty: BotDifficulty
  mode: GameMode
  tactical: TacticalState
  botColor: Color
  historyFens?: string[]
  timeBudgetMs?: number
}

export interface AiWorkerResponse {
  requestId: number
  cardDecision: AiCardDecision | null
  move: Move | null
  depthReached: number
  score: number
  nodes: number
  elapsedMs: number
  fromBook: boolean
}

self.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const req = event.data
  let cardDecision: AiCardDecision | null = null

  if (req.action === 'card_and_move' && req.mode === 'cards') {
    const chess = new Chess(req.fen)
    cardDecision = pickAiCardAction(
      chess,
      req.tactical,
      req.difficulty,
      req.botColor,
    )
    if (cardDecision) {
      // Return card decision immediately so UI can animate it before AI moves
      const cardResp: AiWorkerResponse = {
        requestId: req.requestId,
        cardDecision,
        move: null,
        depthReached: 0,
        score: 0,
        nodes: 0,
        elapsedMs: 0,
        fromBook: false,
      }
      self.postMessage(cardResp)
      return
    }
  }

  const result = pickAiMoveDetailed(
    req.fen,
    req.difficulty,
    req.mode,
    req.tactical,
    {
      historyFens: req.historyFens,
      timeBudgetMs: req.timeBudgetMs,
    },
  )

  const response: AiWorkerResponse = {
    requestId: req.requestId,
    cardDecision: null,
    move: result.move,
    depthReached: result.depthReached,
    score: result.score,
    nodes: result.nodes,
    elapsedMs: result.elapsedMs,
    fromBook: result.fromBook,
  }
  self.postMessage(response)
}
