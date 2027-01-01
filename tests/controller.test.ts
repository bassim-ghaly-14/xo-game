import test from 'node:test';
import assert from 'node:assert/strict';

import { GameController, TimerScheduler, TURN_DURATION_MS } from '../src/game-controller';
import { newGame } from '../src/engine';

class ManualClock implements TimerScheduler {
  private currentTime = 0;
  private nextId = 0;
  private tasks = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.currentTime;
  }

  schedule(callback: () => void, delayMs: number): () => void {
    const id = this.nextId++;
    this.tasks.set(id, { at: this.currentTime + delayMs, callback });
    return () => this.tasks.delete(id);
  }

  get pendingTaskCount(): number {
    return this.tasks.size;
  }

  elapseWithoutRunning(ms: number): void {
    this.currentTime += ms;
  }

  advance(ms: number): void {
    const target = this.currentTime + ms;
    let runs = 0;

    while (true) {
      const next = [...this.tasks.entries()]
        .filter(([, task]) => task.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      if (++runs > 1_000) throw new Error('Manual clock exceeded its callback limit');

      const [id, task] = next;
      this.tasks.delete(id);
      this.currentTime = task.at;
      task.callback();
    }

    this.currentTime = target;
  }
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
  const states: ReturnType<GameController['getState']>[] = [];
  const unsubscribe = controller.subscribe((state) => states.push(state));

  assert.equal(states.length, 1);
  assert.equal(states[0].game.turn, 'X');

  controller.handleCellTap(0);

  assert.ok(states.length >= 2);
  assert.equal(states[states.length - 1].game.turn, 'O');
  unsubscribe();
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
// Two-player turn timer and timeout lifecycle.
// ---------------------------------------------------------------------------

test('2-player clock starts at 14 seconds and follows elapsed time', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  assert.equal(controller.getState().turnTimeRemainingMs, TURN_DURATION_MS);
  clock.advance(3_500);
  assert.equal(controller.getState().turnTimeRemainingMs, 10_500);
  assert.equal(clock.pendingTaskCount, 1);

  unsubscribe();
  assert.equal(clock.pendingTaskCount, 0);
});

test('only a completed turn transition resets the countdown', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  clock.advance(4_000);
  controller.handleCellTap(0);
  assert.equal(controller.getState().game.turn, 'O');
  assert.equal(controller.getState().turnTimeRemainingMs, TURN_DURATION_MS);

  clock.advance(1_200);
  controller.handleCellTap(0);
  assert.equal(controller.getState().turnTimeRemainingMs, 12_800);

  controller.handleCellTap(1);
  assert.equal(controller.getState().game.turn, 'X');
  assert.equal(controller.getState().turnTimeRemainingMs, TURN_DURATION_MS);

  unsubscribe();
});

test('timeout transfers once without ending the match', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const revisions = new Set<number>();
  const unsubscribe = controller.subscribe((state) => {
    if (state.lastTimedOutPlayer !== null) revisions.add(state.turnRevision);
  });

  clock.advance(TURN_DURATION_MS);
  const state = controller.getState();
  assert.equal(state.game.turn, 'O');
  assert.equal(state.game.winner, null);
  assert.equal(state.game.draw, false);
  assert.equal(state.lastTimedOutPlayer, 'X');
  assert.equal(state.status, "X ran out of time; O's turn");
  assert.equal(state.turnTimeRemainingMs, TURN_DURATION_MS);
  assert.equal(revisions.size, 1);

  clock.advance(TURN_DURATION_MS);
  assert.equal(controller.getState().game.turn, 'X');
  assert.equal(controller.getState().lastTimedOutPlayer, 'O');
  assert.equal(revisions.size, 2);

  unsubscribe();
});

test('timeout clears a selected movement piece', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  for (const cell of [0, 1, 2, 3, 4, 5]) controller.handleCellTap(cell);
  assert.equal(controller.getState().game.turn, 'X');
  controller.handleCellTap(0);
  assert.equal(controller.getState().game.selected, 0);

  clock.advance(TURN_DURATION_MS);
  assert.equal(controller.getState().game.turn, 'O');
  assert.equal(controller.getState().game.selected, null);
  assert.equal(controller.getState().game.board.filter((cell) => cell !== null).length, 6);

  unsubscribe();
});

test('a late tap loses the turn instead of applying an expired action', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  clock.elapseWithoutRunning(TURN_DURATION_MS);
  controller.handleCellTap(0);

  assert.equal(controller.getState().game.turn, 'O');
  assert.equal(controller.getState().game.board[0], null);
  assert.equal(controller.getState().lastTimedOutPlayer, 'X');
  assert.equal(clock.pendingTaskCount, 1);

  unsubscribe();
});

test('leaving and returning preserves elapsed time and resolves an overdue turn', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  unsubscribe();
  assert.equal(clock.pendingTaskCount, 0);
  clock.elapseWithoutRunning(5_000);

  const unsubscribeAgain = controller.subscribe(() => {});
  assert.equal(controller.getState().turnTimeRemainingMs, 9_000);
  unsubscribeAgain();

  clock.elapseWithoutRunning(9_000);
  const unsubscribeAfterExpiry = controller.subscribe(() => {});
  assert.equal(controller.getState().game.turn, 'O');
  assert.equal(controller.getState().lastTimedOutPlayer, 'X');
  unsubscribeAfterExpiry();
});

test('winning ends the active countdown without a later timeout', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  for (const cell of [0, 3, 1, 4, 2]) controller.handleCellTap(cell);

  assert.equal(controller.getState().game.winner, 'X');
  assert.equal(controller.getState().turnTimeRemainingMs, null);
  assert.equal(clock.pendingTaskCount, 0);

  clock.advance(TURN_DURATION_MS);
  assert.equal(controller.getState().game.winner, 'X');
  assert.equal(controller.getState().lastTimedOutPlayer, null);

  unsubscribe();
});

test('restart resets the clock and BARWOOD has no two-player timer', () => {
  const clock = new ManualClock();
  const controller = new GameController(clock);
  const unsubscribe = controller.subscribe(() => {});

  clock.advance(5_000);
  controller.restart();
  assert.equal(controller.getState().turnTimeRemainingMs, TURN_DURATION_MS);
  assert.equal(controller.getState().game.turn, 'X');

  controller.selectMode('barwood');
  assert.equal(controller.getState().turnTimeRemainingMs, null);
  assert.equal(clock.pendingTaskCount, 0);

  controller.selectMode('2p');
  assert.equal(controller.getState().turnTimeRemainingMs, TURN_DURATION_MS);
  assert.equal(clock.pendingTaskCount, 1);

  unsubscribe();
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
