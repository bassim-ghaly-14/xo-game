export type Player = 'X' | 'O';

export type Board = readonly (Player | null)[];

export interface Game {
  board: Board;
  turn: Player;
  selected: number | null;
  winner: Player | null;
  line: readonly number[] | null;
  draw: boolean;
  seen: Readonly<Record<string, number>>;
}

export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export const newGame = (): Game => ({
  board: Array(9).fill(null),
  turn: 'X',
  selected: null,
  winner: null,
  line: null,
  draw: false,
  seen: {},
});

export const count = (board: Board, player: Player): number =>
  board.filter((cell) => cell === player).length;

export const isMoving = (board: Board): boolean =>
  count(board, 'X') === 3 && count(board, 'O') === 3;

export const winningLine = (
  board: Board,
  player: Player,
): readonly number[] | null =>
  LINES.find((line) => line.every((index) => board[index] === player)) ?? null;

export type GameAction =
  | { type: 'PLACE'; cell: number }
  | { type: 'MOVE'; source: number; destination: number };

const isValidCell = (index: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < 9;

const opponentOf = (player: Player): Player =>
  player === 'X' ? 'O' : 'X';

function repetitionKey(board: Board, nextTurn: Player): string {
  return board.map((cell) => cell ?? '-').join('') + nextTurn;
}

/**
 * Commits a complete logical move.
 * Handles winning, turn alternation and repetition tracking.
 * Never mutates the original game or board.
 */
function commit(
  game: Game,
  board: Board,
  selected: number | null = null,
): Game {
  const line = winningLine(board, game.turn);

  if (line) {
    return {
      ...game,
      board,
      line,
      winner: game.turn,
      selected,
    };
  }

  const turn = opponentOf(game.turn);

  let seen = game.seen;
  let draw = false;

  if (isMoving(board)) {
    const key = repetitionKey(board, turn);
    const occurrences = (seen[key] ?? 0) + 1;

    seen = {
      ...seen,
      [key]: occurrences,
    };

    draw = occurrences >= 3;
  }

  return {
    ...game,
    board,
    turn,
    seen,
    draw,
    selected,
  };
}

/**
 * Returns the same game reference for invalid taps.
 * Preserves the original two-tap selection/movement interaction.
 */
export function tap(game: Game, index: number): Game {
  if (
    game.winner !== null ||
    game.draw ||
    !isValidCell(index)
  ) {
    return game;
  }

  const board = [...game.board];

  if (isMoving(board)) {
    if (board[index] === game.turn) {
      return {
        ...game,
        selected: game.selected === index ? null : index,
      };
    }

    if (board[index] !== null || game.selected === null) {
      return game;
    }

    if (
      !isValidCell(game.selected) ||
      board[game.selected] !== game.turn
    ) {
      return game;
    }

    board[game.selected] = null;
    board[index] = game.turn;

    return commit(game, board);
  }

  if (
    board[index] !== null ||
    count(board, game.turn) >= 3
  ) {
    return game;
  }

  board[index] = game.turn;

  return commit(game, board);
}

/**
 * Validates an atomic logical action for the current player.
 */
export function isActionValid(
  game: Game,
  action: GameAction,
): boolean {
  if (
    game.winner !== null ||
    game.draw ||
    !action ||
    typeof action !== 'object'
  ) {
    return false;
  }

  const board = game.board;

  if (action.type === 'PLACE') {
    const { cell } = action;

    return (
      isValidCell(cell) &&
      board[cell] === null &&
      count(board, game.turn) < 3
    );
  }

  if (action.type === 'MOVE') {
    const { source, destination } = action;

    return (
      isMoving(board) &&
      isValidCell(source) &&
      isValidCell(destination) &&
      source !== destination &&
      board[source] === game.turn &&
      board[destination] === null
    );
  }

  return false;
}

/**
 * Generates every legal atomic action for the current player.
 */
export function generateActions(game: Game): GameAction[] {
  if (game.winner !== null || game.draw) {
    return [];
  }

  const actions: GameAction[] = [];
  const board = game.board;

  if (isMoving(board)) {
    for (let source = 0; source < 9; source++) {
      if (board[source] !== game.turn) continue;

      for (let destination = 0; destination < 9; destination++) {
        if (board[destination] !== null) continue;

        actions.push({
          type: 'MOVE',
          source,
          destination,
        });
      }
    }

    return actions;
  }

  for (let cell = 0; cell < 9; cell++) {
    if (board[cell] !== null) continue;

    actions.push({
      type: 'PLACE',
      cell,
    });
  }

  return actions;
}

/**
 * Atomically applies a complete logical action.
 *
 * Guarantees:
 * - Does not mutate the input game.
 * - Does not mutate the original board.
 * - Does not mutate the original repetition history.
 * - Returns the same reference for invalid actions.
 * - Uses the same transition rules as tap().
 */
export function applyTransition(
  game: Game,
  action: GameAction,
): Game {
  if (!isActionValid(game, action)) {
    return game;
  }

  const board = [...game.board];

  if (action.type === 'PLACE') {
    board[action.cell] = game.turn;
    return commit(game, board);
  }

  board[action.source] = null;
  board[action.destination] = game.turn;

  return commit(game, board);
}