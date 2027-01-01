import type { GameMode } from '../game-controller';
import type { Player } from '../engine';

export type SetupStage = 'mode' | 'players' | 'appearance' | 'preview';
export type PlayerNames = Record<Player, string>;

export function normalizePlayerName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function isValidPlayerConfiguration(
  mode: GameMode,
  names: PlayerNames,
): boolean {
  const xName = normalizePlayerName(names.X);
  if (xName.length === 0 || xName.length > 20) return false;
  if (mode === 'barwood') return true;

  const oName = normalizePlayerName(names.O);
  return (
    oName.length > 0 &&
    oName.length <= 20 &&
    xName.toLowerCase() !== oName.toLowerCase()
  );
}
