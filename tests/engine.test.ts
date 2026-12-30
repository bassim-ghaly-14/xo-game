import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, LINES, count, isMoving, newGame, tap, winningLine, Board, GameAction, generateActions, isActionValid, applyTransition } from '../src/engine';
const play = (...m: number[]) => m.reduce(tap, newGame());
const full = () => play(0, 1, 2, 4, 3, 5); // X:0,2,3 O:1,4,5 (both placed, turn X)

function movePhaseGame(): Game {
  // X:0,2,3 O:1,4,5; X moves 0->6, then O moves 1->7
  let g = full();
  g = tap(tap(g, 0), 6);
  g = tap(tap(g, 1), 7);
  return g; // X:6,2,3 O:7,4,5; turn X
}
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

// ---- Atomic action generation ----

test('generateActions placement: every empty cell', () => {
  const g = newGame();
  const acts = generateActions(g);
  assert.equal(acts.length, 9);
  assert.ok(acts.every(a => a.type === 'PLACE'));
});

test('generateActions placement respects three-piece cap', () => {
  let g = play(0, 1, 2, 3, 4);
  const acts = generateActions(g);
  assert.ok(acts.every(a => a.type === 'PLACE'));
  assert.equal(acts.length, 4);
});

test('generateActions movement: source own piece, dest empty', () => {
  const g = movePhaseGame();
  const acts = generateActions(g);
  assert.ok(acts.every(a => a.type === 'MOVE'));
  assert.ok(acts.some(a => a.source === 6 && a.destination === 0));
});

test('generateActions empty when game over', () => {
  const g = play(0, 3, 1, 4, 2);
  assert.deepEqual(generateActions(g), []);
});

test('isActionValid placement true/false', () => {
  const g = newGame();
  assert.ok(isActionValid(g, { type: 'PLACE', cell: 4 }));
  const g2 = tap(g, 4);
  assert.ok(!isActionValid(g2, { type: 'PLACE', cell: 4 }));
  assert.ok(!isActionValid(g2, { type: 'PLACE', cell: 9 }));
});

test('isActionValid movement true/false', () => {
  const g = movePhaseGame();
  assert.ok(isActionValid(g, { type: 'MOVE', source: 6, destination: 0 }));
  assert.ok(!isActionValid(g, { type: 'MOVE', source: 0, destination: 1 }));
  assert.ok(!isActionValid(g, { type: 'MOVE', source: 6, destination: 2 }));
  assert.ok(!isActionValid(g, { type: 'MOVE', source: 9, destination: 0 }));
});

test('applyTransition placement atomic and equivalent to tap', () => {
  const g = newGame();
  const byTap = tap(g, 4);
  const byTransition = applyTransition(g, { type: 'PLACE', cell: 4 });
  assert.deepEqual(byTap, byTransition);
  assert.notStrictEqual(byTap, g);
  assert.deepEqual(g.board, Array(9).fill(null));
});

test('applyTransition movement atomic', () => {
  const g = movePhaseGame();
  const before = JSON.stringify(g);
  const next = applyTransition(g, { type: 'MOVE', source: 6, destination: 0 });
  assert.equal(next.board[6], null);
  assert.equal(next.board[0], 'X');
  assert.equal(next.turn, 'O');
  assert.equal(next.selected, null);
  assert.deepEqual(JSON.parse(before), g);
});

test('applyTransition invalid action returns same reference', () => {
  const g = newGame();
  const occupied = tap(g, 0);
  assert.strictEqual(applyTransition(occupied, { type: 'PLACE', cell: 0 }), occupied);
  assert.strictEqual(applyTransition(g, { type: 'MOVE', source: 0, destination: 1 }), g);
  assert.strictEqual(applyTransition(g, { type: 'PLACE', cell: 9 }), g);
});

test('applyTransition wrong player movement rejected', () => {
  const g = movePhaseGame();
  const next = applyTransition(g, { type: 'MOVE', source: 7, destination: 0 });
  assert.strictEqual(next, g);
});

test('applyTransition turn alternation', () => {
  let g = newGame();
  g = applyTransition(g, { type: 'PLACE', cell: 0 });
  assert.equal(g.turn, 'O');
  g = applyTransition(g, { type: 'PLACE', cell: 1 });
  assert.equal(g.turn, 'X');
});

test('applyTransition winner preserved and locked', () => {
  const g = play(0, 3, 1, 4, 2);
  const next = applyTransition(g, { type: 'PLACE', cell: 5 });
  assert.strictEqual(next, g);
  assert.equal(g.winner, 'X');
});

test('applyTransition repetition tracking and draw', () => {
  let g = full();
  g = applyTransition(g, { type: 'MOVE', source: 0, destination: 6 });
  g = applyTransition(g, { type: 'MOVE', source: 1, destination: 7 });
  g = applyTransition(g, { type: 'MOVE', source: 6, destination: 0 });
  g = applyTransition(g, { type: 'MOVE', source: 7, destination: 1 });
  g = applyTransition(g, { type: 'MOVE', source: 0, destination: 6 });
  g = applyTransition(g, { type: 'MOVE', source: 1, destination: 7 });
  assert.equal(g.draw, false);
  g = applyTransition(g, { type: 'MOVE', source: 6, destination: 0 });
  g = applyTransition(g, { type: 'MOVE', source: 7, destination: 1 });
  assert.equal(g.draw, true);
});

test('applyTransition input immutability for invalid action', () => {
  const g = newGame();
  const g2 = tap(g, 0);
  const captured = JSON.stringify(g2);
  applyTransition(g2, { type: 'PLACE', cell: 0 });
  assert.deepEqual(JSON.parse(captured), g2);
});
