import test from 'node:test';
import assert from 'node:assert/strict';

import {
  newGame,
  tap,
  type Player,
  type Game,
  type GameAction,
  applyTransition,
  isActionValid,
} from '../src/engine';

import {
  AI_DECISION_BUDGET_MS,
  getLastDiagnostics,
  selectAction,
} from '../src/ai';

// ---------------------------------------------------------------------------
// Independent reference solver.
//
// Does not use src/ai.ts search logic or src/engine.ts transition logic.
// Re-implements move generation, winning, and repetition handling.
// ---------------------------------------------------------------------------

const R_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

type RCell = 'X' | 'O' | null;
type RPlayer = 'X' | 'O';
type ROutcome = 'WIN' | 'DRAW' | 'LOSS';

function rCount(board: RCell[], player: RPlayer): number {
  return board.filter((cell) => cell === player).length;
}

function rMoving(board: RCell[]): boolean {
  return rCount(board, 'X') === 3 && rCount(board, 'O') === 3;
}

function rWon(board: RCell[], player: RPlayer): boolean {
  return R_LINES.some((line) =>
    line.every((index) => board[index] === player),
  );
}

function rOpp(player: RPlayer): RPlayer {
  return player === 'X' ? 'O' : 'X';
}

function rApply(
  board: RCell[],
  source: number | null,
  destination: number,
  player: RPlayer,
): RCell[] {
  const nextBoard = board.slice();

  if (source !== null) {
    nextBoard[source] = null;
  }

  nextBoard[destination] = player;

  return nextBoard;
}

function rPlacementMoves(
  board: RCell[],
  player: RPlayer,
): number[] {
  if (rCount(board, player) >= 3) {
    return [];
  }

  const moves: number[] = [];

  for (let index = 0; index < 9; index++) {
    if (board[index] === null) {
      moves.push(index);
    }
  }

  return moves;
}

function rMovementMoves(
  board: RCell[],
  player: RPlayer,
): { source: number; destination: number }[] {
  const moves: { source: number; destination: number }[] = [];

  for (let source = 0; source < 9; source++) {
    if (board[source] !== player) continue;

    for (let destination = 0; destination < 9; destination++) {
      if (board[destination] === null) {
        moves.push({ source, destination });
      }
    }
  }

  return moves;
}

function rSolve(
  board: RCell[],
  turn: RPlayer,
  seen: Map<string, number>,
  ai: RPlayer,
): ROutcome {
  if (rWon(board, 'X')) {
    return ai === 'X' ? 'WIN' : 'LOSS';
  }

  if (rWon(board, 'O')) {
    return ai === 'O' ? 'WIN' : 'LOSS';
  }

  const moves = rMoving(board)
    ? rMovementMoves(board, turn).map((move) => ({
        source: move.source,
        destination: move.destination,
        type: 'MOVE' as const,
      }))
    : rPlacementMoves(board, turn).map((cell) => ({
        cell,
        type: 'PLACE' as const,
      }));

  if (moves.length === 0) {
    return 'DRAW';
  }
  // Check immediate wins before exploring deeper branches.
// This avoids solving irrelevant subtrees when the current player
// already has a winning move.
for (const move of moves) {
  const nextBoard = rApply(
    board,
    move.type === 'MOVE' ? move.source : null,
    move.type === 'MOVE' ? move.destination : move.cell,
    turn,
  );

  if (rWon(nextBoard, turn)) {
    return turn === ai ? 'WIN' : 'LOSS';
  }
}

  const maximizing = turn === ai;
  let best: ROutcome = maximizing ? 'LOSS' : 'WIN';

  for (const move of moves) {
    const nextBoard = rApply(
      board,
      move.type === 'MOVE' ? move.source : null,
      move.type === 'MOVE' ? move.destination : move.cell,
      turn,
    );

    if (rWon(nextBoard, turn)) {
      return maximizing ? 'WIN' : 'LOSS';
    }

    const nextTurn = rOpp(turn);

    let result: ROutcome;

    if (rMoving(nextBoard)) {
      const key = nextBoard.join('') + nextTurn;
      const occurrences = (seen.get(key) ?? 0) + 1;

      if (occurrences >= 3) {
        result = 'DRAW';
      } else {
        const nextSeen = new Map(seen);
        nextSeen.set(key, occurrences);

        result = rSolve(nextBoard, nextTurn, nextSeen, ai);
      }
    } else {
      result = rSolve(nextBoard, nextTurn, seen, ai);
    }

    if (maximizing) {
      if (result === 'WIN') return 'WIN';
      if (result === 'DRAW') best = 'DRAW';
    } else {
      if (result === 'LOSS') return 'LOSS';
      if (result === 'DRAW') best = 'DRAW';
    }
  }

  return best;
}

function boardOf(game: Game): RCell[] {
  return game.board.slice() as RCell[];
}

function optimalOutcome(game: Game, ai: RPlayer): ROutcome {
  return rSolve(
    boardOf(game),
    game.turn,
    new Map(),
    ai,
  );
}

function play(...moves: number[]): Game {
  return moves.reduce((game, index) => tap(game, index), newGame());
}

function expectLegalAction(
  game: Game,
  action: GameAction | null,
): asserts action is GameAction {
  assert.ok(action !== null, 'Expected an action, received null');
  assert.ok(
    isActionValid(game, action),
    `Illegal action: ${JSON.stringify(action)}`,
  );

  const next = applyTransition(game, action);

  assert.notStrictEqual(
    next,
    game,
    'A legal action should produce a new game state',
  );
}

// ---------------------------------------------------------------------------
// Action selection and turn validation.
// ---------------------------------------------------------------------------

test('selectAction returns a legal action or null', () => {
  const game = play(0, 3, 1, 4);

  assert.equal(game.turn, 'X');

  const action = selectAction(game, 'X');

  expectLegalAction(game, action);

  assert.deepEqual(action, {
    type: 'PLACE',
    cell: 2,
  });
});

test('selectAction returns null when called outside AI turn', () => {
  const game = play(0, 3, 1);

  assert.equal(game.turn, 'O');

  assert.equal(selectAction(game, 'X'), null);
});

test('selectAction returns null on terminal game', () => {
  const game = play(0, 3, 1, 4, 2);

  assert.equal(game.winner, 'X');
  assert.equal(selectAction(game, 'O'), null);
  assert.equal(selectAction(game, 'X'), null);
});

test('selectAction never returns an illegal action', () => {
  const cases: [Game, Player][] = [
    [play(0, 3, 1, 4), 'X'],
    [play(0, 1, 3, 4, 8), 'O'],
  ];

  for (const [game, ai] of cases) {
    assert.equal(game.turn, ai);

    const action = selectAction(game, ai);

    expectLegalAction(game, action);
  }
});

// ---------------------------------------------------------------------------
// Immediate winning moves.
// ---------------------------------------------------------------------------

test('BARWOOD takes immediate win when available (X)', () => {
  const game = play(0, 3, 1, 4);

  const action = selectAction(game, 'X');

  expectLegalAction(game, action);

  assert.deepEqual(action, {
    type: 'PLACE',
    cell: 2,
  });

  assert.equal(
    applyTransition(game, action).winner,
    'X',
  );
});

test('BARWOOD takes immediate win when available (O)', () => {
  const game = play(0, 1, 3, 4, 8);

  assert.equal(game.turn, 'O');

  const action = selectAction(game, 'O');

  expectLegalAction(game, action);

  assert.deepEqual(action, {
    type: 'PLACE',
    cell: 7,
  });

  assert.equal(
    applyTransition(game, action).winner,
    'O',
  );
});

// ---------------------------------------------------------------------------
// Independent reference solver comparisons.
// ---------------------------------------------------------------------------

test('reference solver agrees with BARWOOD on immediate wins (X)', () => {
  const game = play(0, 3, 1, 4);

  const action = selectAction(game, 'X');

  expectLegalAction(game, action);

  const next = applyTransition(game, action);

  assert.equal(next.winner, 'X');
  assert.equal(optimalOutcome(game, 'X'), 'WIN');
});

test('reference solver agrees with BARWOOD on immediate wins (O)', () => {
  const game = play(0, 1, 3, 4, 8);

  const action = selectAction(game, 'O');

  expectLegalAction(game, action);

  const next = applyTransition(game, action);

  assert.equal(next.winner, 'O');
  assert.equal(optimalOutcome(game, 'O'), 'WIN');
});

test('reference solver identifies an opponent win as an AI loss', () => {
  const game = play(0, 3, 1, 4, 2);

  assert.equal(game.winner, 'X');
  assert.equal(optimalOutcome(game, 'O'), 'LOSS');
  assert.equal(optimalOutcome(game, 'X'), 'WIN');
});

test('BARWOOD blocks an immediate opponent win', () => {
  const game = play(0, 3, 1);
  assert.equal(game.turn, 'O');

  const action = selectAction(game, 'O');

  expectLegalAction(game, action);
  assert.deepEqual(action, { type: 'PLACE', cell: 2 });
});

test('BARWOOD returns a valid fallback when its search deadline is reached', () => {
  const game = play(0, 2, 4, 7, 6);
  const action = selectAction(game, 'O', { timeBudgetMs: 50 });

  expectLegalAction(game, action);
  assert.equal(getLastDiagnostics().budgetExpired, true);
  assert.ok(getLastDiagnostics().nodes > 0);
});

test('BARWOOD searches movement positions with repetition history', () => {
  let game = play(0, 1, 2, 4, 3, 5);
  const cycle: GameAction[] = [
    { type: 'MOVE', source: 0, destination: 6 },
    { type: 'MOVE', source: 1, destination: 7 },
    { type: 'MOVE', source: 6, destination: 0 },
    { type: 'MOVE', source: 7, destination: 1 },
  ];

  for (const action of cycle) game = applyTransition(game, action);

  assert.equal(game.draw, false);
  assert.ok(Object.keys(game.seen).length > 0);

  const action = selectAction(game, game.turn);
  expectLegalAction(game, action);
});

test('BARWOOD performance stays within budget in placement and movement phases', () => {
  let movementGame = play(0, 1, 2, 4, 3, 5);
  for (const action of [
    { type: 'MOVE', source: 0, destination: 7 },
    { type: 'MOVE', source: 1, destination: 0 },
    { type: 'MOVE', source: 2, destination: 8 },
  ] satisfies GameAction[]) {
    movementGame = applyTransition(movementGame, action);
  }

  const positions: [string, Game][] = [
    ['placement', play(0, 2, 4, 7, 6)],
    ['movement', movementGame],
  ];

  for (const [phase, game] of positions) {
    const elapsed: number[] = [];
    const nodeCounts: number[] = [];

    for (let run = 0; run < 3; run++) {
      const startedAt = performance.now();
      const action = selectAction(game, game.turn);
      elapsed.push(performance.now() - startedAt);

      expectLegalAction(game, action);
      const diagnostics = getLastDiagnostics();
      nodeCounts.push(diagnostics.nodes);
      assert.ok(diagnostics.nodes > 0);
      assert.ok(diagnostics.elapsedMs <= AI_DECISION_BUDGET_MS + 250);
    }

    const sorted = [...elapsed].sort((a, b) => a - b);
    const average = elapsed.reduce((total, value) => total + value, 0) / elapsed.length;
    const median = sorted[Math.floor(sorted.length / 2)];
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    const maximum = sorted[sorted.length - 1];
    const warm = elapsed.slice(1);
    const warmAverage = warm.reduce((total, value) => total + value, 0) / warm.length;
    const warmSorted = [...warm].sort((a, b) => a - b);
    const warmMedian = warmSorted[Math.floor(warmSorted.length / 2)];
    const warmP95 = warmSorted[Math.ceil(warmSorted.length * 0.95) - 1];
    const warmMaximum = warmSorted[warmSorted.length - 1];
    const averageNodes = nodeCounts.reduce((total, value) => total + value, 0) /
      nodeCounts.length;

    console.info(
      `BARWOOD ${phase} benchmark ms: first-run=${elapsed[0].toFixed(2)} ` +
      `repeat avg=${warmAverage.toFixed(2)} median=${warmMedian.toFixed(2)} ` +
      `p95=${warmP95.toFixed(2)} max=${warmMaximum.toFixed(2)} ` +
      `(all-run avg=${average.toFixed(2)} median=${median.toFixed(2)} ` +
      `p95=${p95.toFixed(2)} max=${maximum.toFixed(2)} nodes avg=${averageNodes.toFixed(0)})`,
    );
    assert.ok(maximum < 5_000, `${phase} decision exceeded 5 seconds`);
  }
});
