import type { Player } from '../engine';
import type { GameMode } from '../game-controller';
import { C } from './theme';

export type PieceContent =
  | { type: 'symbol'; value: Player }
  | { type: 'letter'; value: string }
  | { type: 'avatar'; uri: string };

export interface PlayerAppearance {
  color: string;
  content: PieceContent;
}

export interface GameCustomization {
  playerX: PlayerAppearance;
  playerO: PlayerAppearance;
  boardColor: string;
}

export interface DecodedCustomization {
  customization: GameCustomization;
  warning: string | null;
  shouldClearStoredValue: boolean;
}

export interface PaletteColor {
  name: string;
  value: string;
}

export const SUPPORTED_AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const CUSTOMIZATION_STORAGE_VERSION = 1;

export const BARWOOD_APPEARANCE: PlayerAppearance = {
  color: C.O,
  content: { type: 'symbol', value: 'O' },
};
const BARWOOD_LIGHT_APPEARANCE: PlayerAppearance = {
  color: '#B3263B',
  content: { type: 'symbol', value: 'O' },
};

export const PIECE_COLOR_PALETTE: readonly PaletteColor[] = [
  { name: 'Azure', value: C.X },
  { name: 'Coral', value: C.O },
  { name: 'Sunshine', value: '#F6C453' },
  { name: 'Mint', value: '#48C78E' },
  { name: 'Lilac', value: '#B388FF' },
  { name: 'Cyan', value: '#45D6E8' },
  { name: 'Tangerine', value: '#FF9B54' },
  { name: 'Blossom', value: '#F47FB1' },
  { name: 'Deep blue', value: '#174EA6' },
  { name: 'Crimson', value: '#B3263B' },
  { name: 'Bronze', value: '#8A5A00' },
  { name: 'Evergreen', value: '#126B45' },
  { name: 'Violet', value: '#6840A5' },
  { name: 'Deep teal', value: '#006774' },
  { name: 'Ember', value: '#A1460A' },
  { name: 'Berry', value: '#A53064' },
];

export const BOARD_COLOR_PALETTE: readonly PaletteColor[] = [
  { name: 'Classic navy', value: C.cell },
  { name: 'Deep blue', value: '#111D35' },
  { name: 'Forest', value: '#19332F' },
  { name: 'Plum', value: '#30233F' },
  { name: 'Merlot', value: '#3B2930' },
  { name: 'Cloud', value: '#D9DFEA' },
  { name: 'Oat', value: '#E6DDC9' },
  { name: 'Lavender', value: '#D9D5E8' },
];

const defaultAppearance = (player: Player): PlayerAppearance => ({
  color: player === 'X' ? C.X : C.O,
  content: { type: 'symbol', value: player },
});

export function createDefaultCustomization(): GameCustomization {
  return {
    playerX: defaultAppearance('X'),
    playerO: defaultAppearance('O'),
    boardColor: C.cell,
  };
}

export function getPlayerAppearance(
  customization: GameCustomization,
  player: Player,
): PlayerAppearance {
  return player === 'X' ? customization.playerX : customization.playerO;
}

export function withPlayerAppearance(
  customization: GameCustomization,
  player: Player,
  appearance: PlayerAppearance,
): GameCustomization {
  return player === 'X'
    ? { ...customization, playerX: appearance }
    : { ...customization, playerO: appearance };
}

export function normalizeLetter(value: string): string | null {
  const normalized = value.toUpperCase();
  return /^[A-Z]$/.test(normalized) ? normalized : null;
}

export function arePlayerColorsDistinct(colorX: string, colorO: string): boolean {
  const x = parseHexColor(colorX);
  const o = parseHexColor(colorO);
  if (x === null || o === null) return false;

  const distance = Math.sqrt(
    (x[0] - o[0]) ** 2 +
    (x[1] - o[1]) ** 2 +
    (x[2] - o[2]) ** 2,
  );
  return distance >= 130;
}

export function hasAdequatePieceContrast(
  pieceColor: string,
  boardColor: string,
): boolean {
  const piece = parseHexColor(pieceColor);
  const board = parseHexColor(boardColor);
  if (piece === null || board === null) return false;

  const pieceLuminance = relativeLuminance(piece);
  const boardLuminance = relativeLuminance(board);
  const lighter = Math.max(pieceLuminance, boardLuminance);
  const darker = Math.min(pieceLuminance, boardLuminance);
  return (lighter + 0.05) / (darker + 0.05) >= 3;
}

export function hasModeContrast(
  customization: GameCustomization,
  mode: GameMode,
): boolean {
  const opponent = mode === 'barwood'
    ? getBarwoodAppearance(customization.boardColor)
    : customization.playerO;
  return hasAdequatePieceContrast(customization.playerX.color, customization.boardColor) &&
    hasAdequatePieceContrast(opponent.color, customization.boardColor);
}

export function getBarwoodAppearance(boardColor: string): PlayerAppearance {
  return hasAdequatePieceContrast(BARWOOD_APPEARANCE.color, boardColor)
    ? BARWOOD_APPEARANCE
    : BARWOOD_LIGHT_APPEARANCE;
}

export function isValidCustomization(
  value: unknown,
): value is GameCustomization {
  if (!isRecord(value)) return false;
  if (!isRecord(value.playerX) || !isRecord(value.playerO)) return false;
  if (typeof value.boardColor !== 'string') return false;
  if (!isPaletteColor(value.boardColor, BOARD_COLOR_PALETTE)) return false;

  const xValid = isValidAppearance(value.playerX, 'X');
  const oValid = isValidAppearance(value.playerO, 'O');
  return xValid && oValid;
}

export function normalizeCustomization(value: unknown): GameCustomization | null {
  if (!isValidCustomization(value)) return null;

  return {
    playerX: {
      color: value.playerX.color,
      content: { ...value.playerX.content },
    },
    playerO: {
      color: value.playerO.color,
      content: { ...value.playerO.content },
    },
    boardColor: value.boardColor,
  };
}

export function decodeSavedCustomization(
  serialized: string | null,
): DecodedCustomization {
  if (serialized === null) {
    return {
      customization: createDefaultCustomization(),
      warning: null,
      shouldClearStoredValue: false,
    };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(serialized);
  } catch {
    return invalidStoredCustomization('Saved appearance data was damaged and has been reset.');
  }

  if (!isStoredCustomization(decoded)) {
    return invalidStoredCustomization(
      'Saved appearance data was outdated or invalid and has been reset.',
    );
  }

  const customization = normalizeCustomization(decoded.customization);
  if (customization === null) {
    return invalidStoredCustomization('Saved appearance data was invalid and has been reset.');
  }

  return {
    customization,
    warning: null,
    shouldClearStoredValue: false,
  };
}

function isValidAppearance(
  value: Record<string, unknown>,
  player: Player,
): value is Record<string, unknown> & PlayerAppearance {
  if (typeof value.color !== 'string') return false;
  if (!isPaletteColor(value.color, PIECE_COLOR_PALETTE)) return false;
  if (!isRecord(value.content)) return false;

  if (value.content.type === 'symbol') {
    return value.content.value === player;
  }
  if (value.content.type === 'letter') {
    return typeof value.content.value === 'string' &&
      normalizeLetter(value.content.value) === value.content.value;
  }
  if (value.content.type === 'avatar') {
    return typeof value.content.uri === 'string' &&
      value.content.uri.length > 0 &&
      value.content.uri.length <= 3_000_000 &&
      isSupportedAvatarUri(value.content.uri);
  }

  return false;
}

function isSupportedAvatarUri(uri: string): boolean {
  return uri.startsWith('file://') ||
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(uri);
}

function isPaletteColor(
  value: string,
  palette: readonly PaletteColor[],
): boolean {
  return palette.some((color) => color.value === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStoredCustomization(
  value: unknown,
): value is { version: number; customization: unknown } {
  return isRecord(value) &&
    value.version === CUSTOMIZATION_STORAGE_VERSION &&
    'customization' in value;
}

function invalidStoredCustomization(warning: string): DecodedCustomization {
  return {
    customization: createDefaultCustomization(),
    warning,
    shouldClearStoredValue: true,
  };
}

function parseHexColor(value: string): [number, number, number] | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(value)) return null;
  return [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
  const linear = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}
