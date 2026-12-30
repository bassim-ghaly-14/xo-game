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
}

type Listener = (state: ControllerState) => void;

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

  getState(): ControllerState {
    return {
      game: this.game,
      mode: this.mode,
      humanPlayer: this.humanPlayer,
      aiPlayer: this.aiPlayer,
      aiThinking: this.aiThinking,
      status: this.computeStatus(),
    };
  }

  subscribe(callback: Listener): () => void {
    this.listeners.add(callback);
    callback(this.getState()); // deliver initial state
    return () => {
      this.listeners.delete(callback);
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
    const moving = isMoving(game.board);
    if (!moving) return `${game.turn}: place a piece`;
    return game.selected === null ? `${game.turn}: pick a piece` : `${game.turn}: move it anywhere empty`;
  }

  restart(): void {
    this.cancelPendingAI();
    this.generation++;
    this.game = newGame();
    this.aiThinking = false;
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

    const next = tap(this.game, index);
    if (next === this.game) return; // invalid tap (same reference)

    this.game = next;
    this.cancelPendingAI(); // human acted; clear any stale scheduled AI
    this.notify();

    // After a valid human action, schedule exactly one AI execution if it's BARWOOD's turn.
    if (this.isAITurn()) {
      this.scheduleAI();
    }
  }
}
