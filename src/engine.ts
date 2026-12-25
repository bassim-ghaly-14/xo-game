export type Player = 'X' | 'O';
export type Board = readonly (Player | null)[];
export interface Game {
  board: Board; turn: Player; selected: number | null;
  winner: Player | null; line: readonly number[] | null; draw: boolean;
  seen: Readonly<Record<string, number>>;
}
export const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]] as const;
export const newGame = (): Game => ({ board: Array(9).fill(null), turn: 'X', selected: null, winner: null, line: null, draw: false, seen: {} });
export const count = (b: Board, p: Player) => b.filter(c => c === p).length;
export const isMoving = (b: Board) => count(b, 'X') === 3 && count(b, 'O') === 3;
export const winningLine = (b: Board, p: Player) => LINES.find(l => l.every(i => b[i] === p)) ?? null;

/** Returns the same object when the tap is invalid. */
export function tap(g: Game, i: number): Game {
  if (g.winner || g.draw || i < 0 || i > 8) return g;
  const board = [...g.board];
  if (isMoving(board)) {
    if (board[i] === g.turn) return { ...g, selected: g.selected === i ? null : i };
    if (board[i] || g.selected === null) return g;
    board[g.selected] = null;
  } else if (board[i] || count(board, g.turn) >= 3) return g;
  board[i] = g.turn;
  const line = winningLine(board, g.turn);
  if (line) return { ...g, board, line, winner: g.turn, selected: null };
  const turn: Player = g.turn === 'X' ? 'O' : 'X';
  let seen = g.seen;
  let draw: boolean = g.draw;
  if (isMoving(board)) {
    // Draw: the same position with the same player to move, three times.
    const key = board.map(c => c ?? '-').join('') + turn;
    const n = (seen[key] ?? 0) + 1;
    seen = { ...seen, [key]: n };
    draw = n >= 3;
  }
  return { ...g, board, turn, seen, draw, selected: null };
}
