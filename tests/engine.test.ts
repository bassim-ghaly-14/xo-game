import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, LINES, count, isMoving, newGame, tap, winningLine, Board } from '../src/engine';
const play = (...m: number[]) => m.reduce(tap, newGame());
const full = () => play(0, 1, 2, 4, 3, 5); // X:0,2,3 O:1,4,5
test('initial state', () => { const g = newGame(); assert.equal(g.turn, 'X'); assert.ok(g.board.every(c => c === null)); });
test('placing alternates turns', () => { const g = play(0); assert.equal(g.board[0], 'X'); assert.equal(g.turn, 'O'); });
test('occupied cell rejected', () => { const g = play(0); assert.equal(tap(g, 0), g); });
test('movement phase caps pieces at three', () => { const g = full(); assert.ok(isMoving(g.board)); assert.equal(tap(g, 6), g); assert.equal(count(g.board, 'X'), 3); });
test('select own only', () => { const g = full(); assert.equal(tap(g, 1), g); assert.equal(tap(g, 0).selected, 0); assert.equal(tap(tap(g, 0), 0).selected, null); });
test('move and reject invalid', () => { const s = tap(full(), 0); assert.equal(tap(s, 1), s); const g = tap(s, 8); assert.equal(g.board[0], null); assert.equal(g.board[8], 'X'); assert.equal(g.turn, 'O'); });
test('all eight lines', () => { assert.equal(LINES.length, 8); for (const l of LINES) { const b: Board = Array.from({ length: 9 }, (_, i) => (l as readonly number[]).includes(i) ? 'O' : null); assert.deepEqual(winningLine(b, 'O'), l); } });
test('win while placing, then locked', () => { const g = play(0, 3, 1, 4, 2); assert.equal(g.winner, 'X'); assert.equal(tap(g, 5), g); });
test('win while moving', () => { const g = [2, 6].reduce(tap, full()); assert.equal(g.winner, 'X'); });
test('draw on third repetition only', () => {
  let g: Game = full();
  const cycle = [0, 6, 1, 7, 6, 0, 7, 1];
  g = cycle.reduce(tap, g); assert.equal(g.draw, false);
  g = cycle.reduce(tap, g); assert.equal(g.draw, true);
  assert.equal(tap(g, 0), g);
});
test('restart is clean', () => assert.deepEqual(newGame().seen, {}));
