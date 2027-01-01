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

const BOARD_SIZE = 9;
const MAX_PIECES = 3;
const REPETITION_LIMIT = 3;

export const newGame = (): Game => ({
  board: Array(BOARD_SIZE).fill(null),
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
  count(board, 'X') === MAX_PIECES &&
  count(board, 'O') === MAX_PIECES;

export const winningLine = (
  board: Board,
  player: Player,
): readonly number[] | null =>
  LINES.find((line) =>
    line.every((index) => board[index] === player),
  ) ?? null;

export type GameAction =
  | { type: 'PLACE'; cell: number }
  | { type: 'MOVE'; source: number; destination: number };

const isValidCell = (index: number): boolean =>
  Number.isInteger(index) &&
  index >= 0 &&
  index < BOARD_SIZE;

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

  if (line !== null) {
    return {
      ...game,
      board,
      line,
      winner: game.turn,
      selected,
    };
  }

  const turn = opponentOf(game.turn);

  if (!isMoving(board)) {
    return {
      ...game,
      board,
      turn,
      selected,
    };
  }

  const key = repetitionKey(board, turn);
  const occurrences = (game.seen[key] ?? 0) + 1;

  return {
    ...game,
    board,
    turn,
    selected,
    seen: {
      ...game.seen,
      [key]: occurrences,
    },
    draw: occurrences >= REPETITION_LIMIT,
  };
}

/**
 * Handles selecting a piece and moving it to an empty cell.
 */
function handleMovementTap(
  game: Game,
  board: (Player | null)[],
  index: number,
): Game {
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

/**
 * Handles placing a piece during the initial phase.
 */
function handlePlacementTap(
  game: Game,
  board: (Player | null)[],
  index: number,
): Game {
  if (
    board[index] !== null ||
    count(board, game.turn) >= MAX_PIECES
  ) {
    return game;
  }

  board[index] = game.turn;

  return commit(game, board);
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

  return isMoving(board)
    ? handleMovementTap(game, board, index)
    : handlePlacementTap(game, board, index);
}

/**
 * Validates a placement action.
 */
function isValidPlacement(
  game: Game,
  cell: number,
): boolean {
  return (
    isValidCell(cell) &&
    game.board[cell] === null &&
    count(game.board, game.turn) < MAX_PIECES
  );
}

/**
 * Validates a movement action.
 */
function isValidMovement(
  game: Game,
  source: number,
  destination: number,
): boolean {
  const { board, turn } = game;

  return (
    isMoving(board) &&
    isValidCell(source) &&
    isValidCell(destination) &&
    source !== destination &&
    board[source] === turn &&
    board[destination] === null
  );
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

  if (action.type === 'PLACE') {
    return isValidPlacement(game, action.cell);
  }

  if (action.type === 'MOVE') {
    return isValidMovement(
      game,
      action.source,
      action.destination,
    );
  }

  return false;
}

/**
 * Generates all legal movement actions.
 * Preserves the original source/destination ordering.
 */
function generateMoveActions(
  board: Board,
  player: Player,
): GameAction[] {
  const actions: GameAction[] = [];

  for (let source = 0; source < BOARD_SIZE; source++) {
    if (board[source] !== player) continue;

    for (
      let destination = 0;
      destination < BOARD_SIZE;
      destination++
    ) {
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

/**
 * Generates all legal placement actions.
 */
function generatePlaceActions(board: Board): GameAction[] {
  const actions: GameAction[] = [];

  for (let cell = 0; cell < BOARD_SIZE; cell++) {
    if (board[cell] !== null) continue;

    actions.push({
      type: 'PLACE',
      cell,
    });
  }

  return actions;
}

/**
 * Generates every legal atomic action for the current player.
 */
export function generateActions(game: Game): GameAction[] {
  if (game.winner !== null || game.draw) {
    return [];
  }

  const { board, turn } = game;

  return isMoving(board)
    ? generateMoveActions(board, turn)
    : generatePlaceActions(board);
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