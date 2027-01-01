import {
  Game,
  Player,
  GameAction,
  applyTransition,
  generateActions,
  isActionValid,
  newGame,
  tap,
  count,
  isMoving,
} from './engine';
import { selectAction } from './ai';

export type GameMode = '2p' | 'barwood';

export interface ControllerState {
  game: Game;
  mode: GameMode;
  humanPlayer: Player;
  aiPlayer: Player;
  aiThinking: boolean;
  status: string;
  turnTimeRemainingMs: number | null;
  turnRevision: number;
  lastTimedOutPlayer: Player | null;
}

type Listener = (state: ControllerState) => void;

export const TURN_DURATION_MS = 14_000;

export interface TimerScheduler {
  now(): number;
  schedule(callback: () => void, delayMs: number): () => void;
}

const systemTimerScheduler: TimerScheduler = {
  now: () => globalThis.performance?.now() ?? Date.now(),
  schedule: (callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => clearTimeout(handle);
  },
};

/**
 * Framework-independent game controller.
 *
 * Owns game state, mode, player identities, AI scheduling, and lifecycle.
 * React UI subscribes via subscribe() and re-renders on notification.
 */
export class GameController {
  private game: Game = newGame();
  private mode: GameMode = '2p';
  private humanPlayer: Player = 'X';
  private aiPlayer: Player = 'O';
  private aiThinking = false;
  private listeners = new Set<Listener>();

  // Generation counter + timeout handle for stale-callback protection.
  private generation = 0;
  private aiTimeout: ReturnType<typeof setTimeout> | null = null;
  private readonly timerScheduler: TimerScheduler;
  private turnDeadline: number | null = null;
  private turnTimerCancel: (() => void) | null = null;
  private timerGeneration = 0;
  private turnRevision = 0;
  private lastTimedOutPlayer: Player | null = null;

  constructor(timerScheduler: TimerScheduler = systemTimerScheduler) {
    this.timerScheduler = timerScheduler;
    this.beginTurnClock();
  }

  getState(): ControllerState {
    return {
      game: this.game,
      mode: this.mode,
      humanPlayer: this.humanPlayer,
      aiPlayer: this.aiPlayer,
      aiThinking: this.aiThinking,
      status: this.computeStatus(),
      turnTimeRemainingMs: this.getTurnTimeRemainingMs(),
      turnRevision: this.turnRevision,
      lastTimedOutPlayer: this.lastTimedOutPlayer,
    };
  }

  subscribe(callback: Listener): () => void {
    this.listeners.add(callback);
    callback(this.getState()); // deliver initial state
    this.scheduleTurnTick();
    return () => {
      this.listeners.delete(callback);
      if (this.listeners.size === 0) this.cancelScheduledTurnTick();
    };
  }

  private notify(): void {
    const state = this.getState();
    for (const listener of this.listeners) listener(state);
  }

  private computeStatus(): string {
    const { game, mode, humanPlayer, aiPlayer, aiThinking } = this;
    if (game.winner !== null) {
      const name = game.winner === aiPlayer && mode === 'barwood' ? 'BARWOOD' : game.winner;
      return `${name} wins!`;
    }
    if (game.draw) return 'Draw: position repeated 3 times';
    if (aiThinking) return 'BARWOOD is thinking...';
    if (mode === '2p' && this.lastTimedOutPlayer !== null) {
      return `${this.lastTimedOutPlayer} ran out of time; ${game.turn}'s turn`;
    }
    const moving = isMoving(game.board);
    if (!moving) return `${game.turn}: place a piece`;
    return game.selected === null ? `${game.turn}: pick a piece` : `${game.turn}: move it anywhere empty`;
  }

  private getTurnTimeRemainingMs(): number | null {
    if (
      this.mode !== '2p' ||
      this.game.winner !== null ||
      this.game.draw ||
      this.turnDeadline === null
    ) {
      return null;
    }

    return Math.max(0, this.turnDeadline - this.timerScheduler.now());
  }

  private cancelScheduledTurnTick(): void {
    if (this.turnTimerCancel !== null) {
      this.turnTimerCancel();
      this.turnTimerCancel = null;
      this.timerGeneration++;
    }
  }

  private stopTurnClock(): void {
    this.cancelScheduledTurnTick();
    this.timerGeneration++;
    this.turnDeadline = null;
    this.turnRevision++;
  }

  private beginTurnClock(): void {
    this.cancelScheduledTurnTick();
    this.timerGeneration++;
    this.turnDeadline = this.timerScheduler.now() + TURN_DURATION_MS;
    this.turnRevision++;
    this.scheduleTurnTick();
  }

  private scheduleTurnTick(): void {
    if (
      this.listeners.size === 0 ||
      this.turnTimerCancel !== null ||
      this.getTurnTimeRemainingMs() === null
    ) {
      return;
    }

    const remaining = this.getTurnTimeRemainingMs();
    if (remaining === null) return;

    const expectedGeneration = this.timerGeneration;
    if (remaining <= 0) {
      this.expireTurn(expectedGeneration);
      return;
    }

    this.turnTimerCancel = this.timerScheduler.schedule(() => {
      if (expectedGeneration !== this.timerGeneration) return;
      this.turnTimerCancel = null;

      const currentRemaining = this.getTurnTimeRemainingMs();
      if (currentRemaining === null) return;
      if (currentRemaining <= 0) {
        this.expireTurn(expectedGeneration);
        return;
      }

      this.notify();
      this.scheduleTurnTick();
    }, Math.min(250, remaining));
  }

  private expireTurn(expectedGeneration: number): void {
    if (
      expectedGeneration !== this.timerGeneration ||
      this.turnDeadline === null ||
      this.mode !== '2p' ||
      this.game.winner !== null ||
      this.game.draw
    ) {
      return;
    }

    if (this.timerScheduler.now() < this.turnDeadline) {
      this.scheduleTurnTick();
      return;
    }

    this.cancelScheduledTurnTick();
    this.timerGeneration++;
    this.lastTimedOutPlayer = this.game.turn;
    this.game = {
      ...this.game,
      turn: this.game.turn === 'X' ? 'O' : 'X',
      selected: null,
    };
    this.turnDeadline = this.timerScheduler.now() + TURN_DURATION_MS;
    this.turnRevision++;
    this.notify();
    this.scheduleTurnTick();
  }

  restart(): void {
    this.cancelPendingAI();
    this.generation++;
    this.game = newGame();
    this.aiThinking = false;
    this.lastTimedOutPlayer = null;
    if (this.mode === '2p') this.beginTurnClock();
    else this.stopTurnClock();
    this.notify();
  }

  selectMode(mode: GameMode): void {
    // Switching modes resets the match safely and cancels any pending AI.
    this.cancelPendingAI();
    this.generation++;
    this.mode = mode;
    this.game = newGame();
    this.humanPlayer = 'X';
    this.aiPlayer = 'O';
    this.aiThinking = false;
    this.lastTimedOutPlayer = null;
    if (mode === '2p') this.beginTurnClock();
    else this.stopTurnClock();
    this.notify();
  }

  private cancelPendingAI(): void {
    this.aiThinking = false;
    if (this.aiTimeout !== null) {
      clearTimeout(this.aiTimeout);
      this.aiTimeout = null;
    }
  }

  /** Is it currently the AI's turn to act? */
  private isAITurn(): boolean {
    return this.mode === 'barwood' && this.game.turn === this.aiPlayer && !this.game.winner && !this.game.draw;
  }

  private scheduleAI(): void {
    if (this.aiTimeout !== null) return; // already scheduled
    const gen = this.generation;
    this.aiThinking = true;
    this.notify();

    this.aiTimeout = setTimeout(() => {
      // Stale-callback rejection: a callback from an earlier match must never
      // affect a newer match, even if cancellation came too late to stop it.
      if (gen !== this.generation) {
        this.aiTimeout = null;
        return;
      }
      this.aiTimeout = null;
      this.executeAI(gen);
    }, 0);
  }

  private executeAI(expectedGen: number): void {
    if (expectedGen !== this.generation) return;
    if (this.game.winner || this.game.draw) {
      this.aiThinking = false;
      this.notify();
      return;
    }
    if (this.game.turn !== this.aiPlayer) {
      // Turn changed before AI ran (e.g. human tapped). Don't double-act.
      this.aiThinking = false;
      this.notify();
      return;
    }

    const action = selectAction(this.game, this.aiPlayer);

    // If unmount/restart happened mid-search, discard the result.
    if (expectedGen !== this.generation) {
      this.aiThinking = false;
      this.notify();
      return;
    }

    if (action === null || !isActionValid(this.game, action)) {
      // No legal action or safety failure: end turn cleanly rather than act.
      this.aiThinking = false;
      this.notify();
      return;
    }

    const next = applyTransition(this.game, action);
    this.game = next;
    this.aiThinking = false;
    this.notify();
  }

  handleCellTap(index: number): void {
    // Reject input when game over, AI thinking, not human's turn, or wrong mode.
    if (this.game.winner || this.game.draw) return;
    if (this.aiThinking) return;
    if (this.mode === 'barwood' && this.game.turn !== this.humanPlayer) return;
    if (index < 0 || index > 8) return;
    if (
      this.mode === '2p' &&
      this.turnDeadline !== null &&
      this.timerScheduler.now() >= this.turnDeadline
    ) {
      this.expireTurn(this.timerGeneration);
      return;
    }

    const previousTurn = this.game.turn;
    const next = tap(this.game, index);
    if (next === this.game) return; // invalid tap (same reference)

    this.game = next;
    this.lastTimedOutPlayer = null;
    this.cancelPendingAI(); // human acted; clear any stale scheduled AI
    if (this.mode === '2p') {
      if (this.game.winner !== null || this.game.draw) {
        this.stopTurnClock();
      } else if (this.game.turn !== previousTurn) {
        this.beginTurnClock();
      }
    }
    this.notify();

    // After a valid human action, schedule exactly one AI execution if it's BARWOOD's turn.
    if (this.isAITurn()) {
      this.scheduleAI();
    }
  }
}
