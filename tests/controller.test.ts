import test from 'node:test';
import assert from 'node:assert/strict';

import { GameController } from '../src/game-controller';
import { newGame } from '../src/engine';

function capture(controller: GameController) {
  const states: ReturnType<GameController['getState']>[] = [];

  controller.subscribe((state) => states.push(state));

  return states;
}

function waitForAI(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

// ---------------------------------------------------------------------------
// Initial state and subscriptions.
// ---------------------------------------------------------------------------

test('start fresh: X goes first, not thinking, 2p default', () => {
  const controller = new GameController();
  const state = controller.getState();

  assert.equal(state.mode, '2p');
  assert.equal(state.humanPlayer, 'X');
  assert.equal(state.aiPlayer, 'O');
  assert.equal(state.game.turn, 'X');
  assert.equal(state.aiThinking, false);
  assert.equal(state.game.winner, null);
  assert.equal(state.game.draw, false);
});

test('subscribe delivers initial state and notifies on changes', () => {
  const controller = new GameController();
  const states = capture(controller);

  assert.equal(states.length, 1);
  assert.equal(states[0].game.turn, 'X');

  controller.handleCellTap(0);

  assert.ok(states.length >= 2);
  assert.equal(states[states.length - 1].game.turn, 'O');
});

test('unsubscribe stops notifications', () => {
  const controller = new GameController();

  let calls = 0;

  const unsubscribe = controller.subscribe(() => {
    calls++;
  });

  assert.equal(calls, 1);

  controller.handleCellTap(0);

  assert.equal(calls, 2);

  unsubscribe();

  controller.handleCellTap(1);

  assert.equal(calls, 2);
});

// ---------------------------------------------------------------------------
// Classic two-player mode.
// ---------------------------------------------------------------------------

test('turn alternation in 2-player mode', () => {
  const controller = new GameController();

  controller.handleCellTap(0);

  assert.equal(controller.getState().game.turn, 'O');

  controller.handleCellTap(1);

  assert.equal(controller.getState().game.turn, 'X');
  assert.equal(controller.getState().aiThinking, false);
});

test('AI never thinks in 2-player mode', async () => {
  const controller = new GameController();

  controller.handleCellTap(0);
  controller.handleCellTap(1);

  await waitForAI();

  assert.equal(controller.getState().aiThinking, false);
  assert.equal(controller.getState().game.turn, 'X');
});

// ---------------------------------------------------------------------------
// BARWOOD mode and human input.
// ---------------------------------------------------------------------------

test('AI thinking after human move in BARWOOD mode', () => {
  const controller = new GameController();

  controller.selectMode('barwood');

  assert.equal(controller.getState().game.turn, 'X');

  controller.handleCellTap(0);

  const state = controller.getState();

  assert.equal(state.game.turn, 'O');
  assert.equal(state.aiThinking, true);
  assert.equal(state.status, 'BARWOOD is thinking...');
});

test('input blocked while AI is thinking', () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  const boardBefore = controller.getState().game.board;

  controller.handleCellTap(2);

  assert.strictEqual(
    controller.getState().game.board,
    boardBefore,
  );

  assert.equal(controller.getState().aiThinking, true);
});

test('input blocked when game over', () => {
  const controller = new GameController();

  controller.handleCellTap(0);
  controller.handleCellTap(3);
  controller.handleCellTap(1);
  controller.handleCellTap(4);
  controller.handleCellTap(2);

  assert.equal(controller.getState().game.winner, 'X');

  const overState = controller.getState();

  controller.handleCellTap(5);

  assert.deepEqual(controller.getState(), overState);
});

test('input blocked when not human turn in BARWOOD mode', () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  const boardBefore = controller.getState().game.board;

  controller.handleCellTap(2);

  assert.strictEqual(
    controller.getState().game.board,
    boardBefore,
  );

  assert.equal(controller.getState().game.turn, 'O');
});

// ---------------------------------------------------------------------------
// Restart and mode lifecycle.
// ---------------------------------------------------------------------------

test('restart resets game and cancels pending AI', async () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  controller.restart();

  const state = controller.getState();

  assert.equal(state.aiThinking, false);
  assert.equal(state.game.turn, 'X');
  assert.equal(state.game.winner, null);
  assert.equal(state.game.draw, false);

  assert.deepEqual(state.game.board, newGame().board);

  await waitForAI();

  assert.deepEqual(
    controller.getState().game.board,
    newGame().board,
  );

  assert.equal(controller.getState().game.turn, 'X');
});

test('mode switch resets match safely', () => {
  const controller = new GameController();

  controller.handleCellTap(0);

  assert.notDeepEqual(
    controller.getState().game.board,
    newGame().board,
  );

  controller.handleCellTap(1);

  controller.selectMode('barwood');

  const state = controller.getState();

  assert.equal(state.mode, 'barwood');
  assert.equal(state.game.turn, 'X');
  assert.equal(state.aiThinking, false);

  assert.deepEqual(state.game.board, newGame().board);
});

test('mode switch cancels pending AI', async () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  controller.selectMode('2p');

  const state = controller.getState();

  assert.equal(state.mode, '2p');
  assert.equal(state.aiThinking, false);
  assert.equal(state.game.turn, 'X');

  assert.deepEqual(state.game.board, newGame().board);

  await waitForAI();

  assert.deepEqual(
    controller.getState().game.board,
    newGame().board,
  );

  assert.equal(controller.getState().game.turn, 'X');
});

test('no duplicate AI scheduling from repeated human input', () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  const boardBefore = controller.getState().game.board;

  controller.handleCellTap(0);
  controller.handleCellTap(1);
  controller.handleCellTap(2);

  assert.strictEqual(
    controller.getState().game.board,
    boardBefore,
  );

  assert.equal(controller.getState().aiThinking, true);
});

test('multiple consecutive matches in BARWOOD mode', async () => {
  const controller = new GameController();

  controller.selectMode('barwood');

  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);

  controller.restart();

  assert.equal(controller.getState().aiThinking, false);
  assert.equal(controller.getState().game.turn, 'X');

  await waitForAI();

  assert.deepEqual(
    controller.getState().game.board,
    newGame().board,
  );

  controller.handleCellTap(0);

  assert.equal(controller.getState().aiThinking, true);
});

// ---------------------------------------------------------------------------
// AI execution and status.
// ---------------------------------------------------------------------------

test('BARWOOD executes exactly one legal move after human move', async () => {
  const controller = new GameController();

  controller.selectMode('barwood');

  controller.handleCellTap(0);

  assert.equal(controller.getState().game.turn, 'O');
  assert.equal(controller.getState().aiThinking, true);

  await waitForAI();

  const state = controller.getState();

  assert.equal(state.aiThinking, false);
  assert.equal(state.game.turn, 'X');

  assert.equal(
    state.game.board.filter((cell) => cell === 'X').length,
    1,
  );

  assert.equal(
    state.game.board.filter((cell) => cell === 'O').length,
    1,
  );

  assert.equal(state.game.winner, null);
  assert.equal(state.game.draw, false);
});

test('status reflects BARWOOD thinking and restart', () => {
  const controller = new GameController();

  controller.selectMode('barwood');
  controller.handleCellTap(0);

  assert.equal(
    controller.getState().status,
    'BARWOOD is thinking...',
  );

  controller.restart();

  assert.equal(
    controller.getState().status,
    'X: place a piece',
  );
});
