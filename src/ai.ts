import {
  Game,
  Player,
  GameAction,
  applyTransition,
  generateActions,
  isActionValid,
  count,
  isMoving,
  newGame,
} from './engine';

type Bound = 'EXACT' | 'LOWER' | 'UPPER';

interface TTEntry {
  score: number;
  bound: Bound;
}

interface SearchContext {
  deadline: number;
  nodes: number;
  tthits: number;
  cutoffs: number;
  maxDepth: number;
  aborted: boolean;
  tt: Map<string, TTEntry>;
}

export interface AIOptions {
  timeBudgetMs?: number;
}

export interface AIDiagnostics {
  nodes: number;
  tthits: number;
  cutoffs: number;
  elapsedMs: number;
  maxDepth: number;
  budgetExpired: boolean;
}

export const AI_DECISION_BUDGET_MS = 4_000;

const MAX_SEARCH_DEPTH = 8;
const CLOCK_CHECK_INTERVAL = 16;

function now(): number {
  return globalThis.performance?.now() ?? Date.now();
}

function stateKey(game: Game): string {
  let board = '';
  for (const cell of game.board) board += cell ?? '-';

  const repetitionKeys = Object.keys(game.seen).sort();
  let repetitions = '';

  for (const key of repetitionKeys) {
    repetitions += `${key}:${Math.min(game.seen[key], 2)}|`;
  }

  return `${board}|${game.turn}|${repetitions}`;
}

function terminalEval(game: Game, aiPlayer: Player): number | null {
  if (game.winner !== null) {
    return game.winner === aiPlayer ? 1 : -1;
  }

  if (game.draw) return 0;

  return null;
}

function hasImmediateWin(game: Game, player: Player): boolean {
  return generateActions(game).some(
    (action) => applyTransition(game, action).winner === player,
  );
}

function orderedActions(
  game: Game,
  aiPlayer: Player,
  prioritizeBlocks = false,
): GameAction[] {
  const actions = generateActions(game);
  const winning: GameAction[] = [];
  const blocking: GameAction[] = [];
  const remaining: GameAction[] = [];
  const opponent = game.turn === 'X' ? 'O' : 'X';
  const opponentThreat = prioritizeBlocks &&
    hasImmediateWin({ ...game, turn: opponent }, opponent);

  for (const action of actions) {
    const successor = applyTransition(game, action);

    if (successor.winner === aiPlayer) {
      winning.push(action);
    } else if (
      opponentThreat &&
      !hasImmediateWin(successor, successor.turn)
    ) {
      blocking.push(action);
    } else {
      remaining.push(action);
    }
  }

  return [...winning, ...blocking, ...remaining];
}

function shouldAbort(context: SearchContext): boolean {
  if (
    context.nodes % CLOCK_CHECK_INTERVAL === 0 &&
    now() >= context.deadline
  ) {
    context.aborted = true;
  }
  return context.aborted;
}

function solve(
  game: Game,
  aiPlayer: Player,
  depth: number,
  depthLimit: number,
  alpha: number,
  beta: number,
  context: SearchContext,
): number {
  context.nodes++;
  if (shouldAbort(context)) return 0;

  const terminal = terminalEval(game, aiPlayer);
  if (terminal !== null) return terminal;
  if (depth >= depthLimit) return 0;

  const key = `${stateKey(game)}|d${depth}|l${depthLimit}`;
  const alphaOriginal = alpha;
  const betaOriginal = beta;
  const cached = context.tt.get(key);

  if (cached !== undefined) {
    context.tthits++;
    if (cached.bound === 'EXACT') return cached.score;
    if (cached.bound === 'LOWER') alpha = Math.max(alpha, cached.score);
    else beta = Math.min(beta, cached.score);
    if (alpha >= beta) return cached.score;
  }

  const maximizing = game.turn === aiPlayer;
  const actions = orderedActions(game, aiPlayer);
  let best = maximizing ? -Infinity : Infinity;

  for (const action of actions) {
    const successor = applyTransition(game, action);
    const score = solve(
      successor,
      aiPlayer,
      depth + 1,
      depthLimit,
      alpha,
      beta,
      context,
    );

    if (context.aborted) return 0;

    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }

    if (alpha >= beta) {
      context.cutoffs++;
      break;
    }
  }

  if (actions.length === 0) best = 0;

  const bound: Bound = best <= alphaOriginal
    ? 'UPPER'
    : best >= betaOriginal
      ? 'LOWER'
      : 'EXACT';
  context.tt.set(key, { score: best, bound });

  return best;
}

let lastDiags: AIDiagnostics = {
  nodes: 0,
  tthits: 0,
  cutoffs: 0,
  elapsedMs: 0,
  maxDepth: 0,
  budgetExpired: false,
};

function saveDiagnostics(context: SearchContext, startedAt: number): void {
  lastDiags = {
    nodes: context.nodes,
    tthits: context.tthits,
    cutoffs: context.cutoffs,
    elapsedMs: now() - startedAt,
    maxDepth: context.maxDepth,
    budgetExpired: context.aborted,
  };
}

export function selectAction(
  game: Game,
  aiPlayer: Player,
  options: AIOptions = {},
): GameAction | null {
  const startedAt = now();

  if (game.winner !== null || game.draw || game.turn !== aiPlayer) {
    lastDiags = {
      nodes: 0,
      tthits: 0,
      cutoffs: 0,
      elapsedMs: now() - startedAt,
      maxDepth: 0,
      budgetExpired: false,
    };
    return null;
  }

  const actions = generateActions(game);
  if (actions.length === 0) {
    lastDiags = {
      nodes: 0,
      tthits: 0,
      cutoffs: 0,
      elapsedMs: now() - startedAt,
      maxDepth: 0,
      budgetExpired: false,
    };
    return null;
  }

  if (
    count(game.board, 'X') === 1 &&
    count(game.board, 'O') === 0
  ) {
    const openingPreference = [4, 0, 2, 6, 8, 1, 3, 5, 7];
    const preferred = openingPreference.find((cell) =>
      isActionValid(game, { type: 'PLACE', cell }),
    );
    if (preferred !== undefined) {
      lastDiags = {
        nodes: 0,
        tthits: 0,
        cutoffs: 0,
        elapsedMs: now() - startedAt,
        maxDepth: 0,
        budgetExpired: false,
      };
      return { type: 'PLACE', cell: preferred };
    }
  }

  const requestedBudget = options.timeBudgetMs ?? AI_DECISION_BUDGET_MS;
  const budgetMs = Number.isFinite(requestedBudget)
    ? Math.max(0, Math.min(AI_DECISION_BUDGET_MS, requestedBudget))
    : AI_DECISION_BUDGET_MS;
  const context: SearchContext = {
    deadline: startedAt + budgetMs,
    nodes: 0,
    tthits: 0,
    cutoffs: 0,
    maxDepth: 0,
    aborted: false,
    tt: new Map(),
  };
  let bestAction = actions[0];

  if (now() >= context.deadline) {
    context.aborted = true;
    saveDiagnostics(context, startedAt);
    return isActionValid(game, bestAction) ? bestAction : null;
  }

  const rootActions = orderedActions(game, aiPlayer, true);

  for (let depth = 1; depth <= MAX_SEARCH_DEPTH; depth++) {
    if (now() >= context.deadline) {
      context.aborted = true;
      break;
    }

    let iterationBestAction = rootActions[0] ?? bestAction;
    let iterationBestScore = -Infinity;
    let alpha = -Infinity;

    for (const action of rootActions) {
      const score = solve(
        applyTransition(game, action),
        aiPlayer,
        1,
        depth,
        alpha,
        Infinity,
        context,
      );

      if (context.aborted) break;
      if (score > iterationBestScore) {
        iterationBestScore = score;
        iterationBestAction = action;
      }

      alpha = Math.max(alpha, iterationBestScore);
      if (iterationBestScore === 1) break;
    }

    if (context.aborted) break;

    bestAction = iterationBestAction;
    context.maxDepth = depth;
    if (iterationBestScore === 1) break;
  }

  saveDiagnostics(context, startedAt);

  return isActionValid(game, bestAction) ? bestAction : null;
}

export function getLastDiagnostics(): AIDiagnostics {
  return { ...lastDiags };
}

// Engine helpers exposed for tests and non-UI game logic.
export {
  newGame,
  count,
  isMoving,
  generateActions,
  isActionValid,
  applyTransition,
};
