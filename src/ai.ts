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

interface TTEntry {
  score: number;
}

function stateKey(game: Game): string {
  const board = game.board.map((cell) => cell ?? '-').join('');

const repetitions = Object.entries(game.seen)
  .map(([key, value]) => `${key}:${Math.min(value, 2)}`)
  .sort((a, b) => a.localeCompare(b))
  .join('|');
  return `${board}|${game.turn}|${repetitions}`;
}

const MAX_SEARCH_DEPTH = 8;

function terminalEval(game: Game, aiPlayer: Player): number | null {
  if (game.winner !== null) {
    return game.winner === aiPlayer ? 1 : -1;
  }

  if (game.draw) return 0;

  return null;
}

function orderedActions(
  game: Game,
  aiPlayer: Player,
): GameAction[] {
  const actions = generateActions(game);

  const winning: GameAction[] = [];
  const remaining: GameAction[] = [];

  for (const action of actions) {
    const successor = applyTransition(game, action);

    if (successor.winner === aiPlayer) {
      winning.push(action);
    } else {
      remaining.push(action);
    }
  }

  return [...winning, ...remaining];
}

let nodes = 0;
let tthits = 0;
let cutoffs = 0;

function solve(
  game: Game,
  aiPlayer: Player,
  depth: number,
  tt: Map<string, TTEntry>,
): number {
  nodes++;

  const terminal = terminalEval(game, aiPlayer);

  if (terminal !== null) {
    return terminal;
  }

  if (depth >= MAX_SEARCH_DEPTH) {
    return 0;
  }

  const key = `${stateKey(game)}|d${depth}`;
  const cached = tt.get(key);

  if (cached) {
    tthits++;
    return cached.score;
  }

  const maximizing = game.turn === aiPlayer;
  const actions = orderedActions(game, aiPlayer);

  let best = maximizing ? -1 : 1;

  for (const action of actions) {
    const successor = applyTransition(game, action);
    const score = solve(successor, aiPlayer, depth + 1, tt);

    if (maximizing) {
      best = Math.max(best, score);
      if (best === 1) {
        cutoffs++;
        break;
      }
    } else {
      best = Math.min(best, score);
      if (best === -1) {
        cutoffs++;
        break;
      }
    }
  }

  tt.set(key, { score: best });

  return best;
}

export function selectAction(
  game: Game,
  aiPlayer: Player,
): GameAction | null {
  if (game.winner !== null || game.draw) {
    return null;
  }

  // Never search for a player who does not own the current turn.
  if (game.turn !== aiPlayer) {
    return null;
  }

  const actions = generateActions(game);

  if (actions.length === 0) {
    return null;
  }

  // Handle the opening placement directly. The search becomes most valuable
  // once board positions and repetition histories have been established.
  if (
    count(game.board, 'X') === 1 &&
    count(game.board, 'O') === 0
  ) {
    const openingPreference = [4, 0, 2, 6, 8, 1, 3, 5, 7];
    const preferred = openingPreference.find((cell) =>
      isActionValid(game, { type: 'PLACE', cell }),
    );
    if (preferred !== undefined) {
      return { type: 'PLACE', cell: preferred };
    }
  }

  nodes = 0;
  tthits = 0;
  cutoffs = 0;

  const tt = new Map<string, TTEntry>();

  let bestAction: GameAction | null = null;
  let bestScore = -1;

  for (const action of orderedActions(game, aiPlayer)) {
    const successor = applyTransition(game, action);
    const score = solve(successor, aiPlayer, 1, tt);

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }

    if (bestScore === 1) {
      break;
    }
  }

  lastDiags = {
    nodes,
    tthits,
    cutoffs,
  };

  return bestAction !== null && isActionValid(game, bestAction)
    ? bestAction
    : null;
}

export interface AIDiagnostics {
  nodes: number;
  tthits: number;
  cutoffs: number;
}

let lastDiags: AIDiagnostics = {
  nodes: 0,
  tthits: 0,
  cutoffs: 0,
};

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
