import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePlayerColorsDistinct,
  BARWOOD_APPEARANCE,
  BOARD_COLOR_PALETTE,
  createDefaultCustomization,
  decodeSavedCustomization,
  getBarwoodAppearance,
  hasAdequatePieceContrast,
  hasModeContrast,
  isValidCustomization,
  normalizeCustomization,
  normalizeLetter,
  PIECE_COLOR_PALETTE,
} from '../src/ui/appearance-model';

test('custom letters normalize lowercase and reject non-single English letters', () => {
  assert.equal(normalizeLetter('m'), 'M');
  assert.equal(normalizeLetter('A'), 'A');

  for (const invalid of ['', 'AB', '1', ' ', ' A', '🙂', 'é']) {
    assert.equal(normalizeLetter(invalid), null, `expected ${JSON.stringify(invalid)} to be rejected`);
  }
});

test('default appearances are valid and retain classic player identity', () => {
  const defaults = createDefaultCustomization();

  assert.equal(isValidCustomization(defaults), true);
  assert.deepEqual(defaults.playerX.content, { type: 'symbol', value: 'X' });
  assert.deepEqual(defaults.playerO.content, { type: 'symbol', value: 'O' });
  assert.deepEqual(BARWOOD_APPEARANCE.content, { type: 'symbol', value: 'O' });
});

test('every board palette supports high-contrast color choices', () => {
  for (const boardColor of BOARD_COLOR_PALETTE) {
    const highContrastColors = PIECE_COLOR_PALETTE.filter((pieceColor) =>
      hasAdequatePieceContrast(pieceColor.value, boardColor.value),
    );
    assert.ok(
      highContrastColors.length >= 2,
      `${boardColor.name} has fewer than two legible piece colors`,
    );
  }

  assert.equal(hasAdequatePieceContrast('#3D8BFF', '#D9DFEA'), false);
  assert.equal(hasAdequatePieceContrast('#174EA6', '#D9DFEA'), true);
});

test('light board picks require contrast while BARWOOD uses its accessible preset', () => {
  const defaults = createDefaultCustomization();
  const lightBoard = { ...defaults, boardColor: '#D9DFEA' };

  assert.equal(isValidCustomization(lightBoard), true);
  assert.equal(hasModeContrast(lightBoard, 'barwood'), false);
  assert.equal(getBarwoodAppearance(lightBoard.boardColor).color, '#B3263B');

  const accessibleBarwood = {
    ...lightBoard,
    playerX: { ...lightBoard.playerX, color: '#174EA6' },
  };
  assert.equal(hasModeContrast(accessibleBarwood, 'barwood'), true);
  assert.equal(hasModeContrast(accessibleBarwood, '2p'), false);
});

test('similar player colors are detected without invalidating the customization', () => {
  const defaults = createDefaultCustomization();
  const similar = {
    ...defaults,
    playerO: { ...defaults.playerO, color: defaults.playerX.color },
  };

  assert.equal(arePlayerColorsDistinct(similar.playerX.color, similar.playerO.color), false);
  assert.equal(isValidCustomization(similar), true);
});

test('custom letters and durable avatar URIs validate while malformed values fall back', () => {
  const defaults = createDefaultCustomization();
  const letter = {
    ...defaults,
    playerX: {
      ...defaults.playerX,
      content: { type: 'letter' as const, value: 'M' },
    },
  };
  const avatar = {
    ...defaults,
    playerO: {
      ...defaults.playerO,
      content: { type: 'avatar' as const, uri: 'file:///documents/xo-custom-avatars/O-1.png' },
    },
  };

  assert.equal(isValidCustomization(letter), true);
  assert.deepEqual(normalizeCustomization(letter), letter);
  assert.equal(isValidCustomization(avatar), true);
  assert.equal(normalizeCustomization({
    ...letter,
    playerX: {
      ...letter.playerX,
      content: { type: 'letter', value: '1' },
    },
  }), null);
});

test('saved appearance loading restores valid data and safely resets damaged or outdated data', () => {
  const defaults = createDefaultCustomization();
  const saved = decodeSavedCustomization(JSON.stringify({
    version: 1,
    customization: {
      ...defaults,
      playerX: { ...defaults.playerX, content: { type: 'letter', value: 'M' } },
    },
  }));
  assert.deepEqual(saved.customization.playerX.content, { type: 'letter', value: 'M' });
  assert.equal(saved.warning, null);
  assert.equal(saved.shouldClearStoredValue, false);

  const damaged = decodeSavedCustomization('{not json');
  assert.equal(damaged.shouldClearStoredValue, true);
  assert.equal(isValidCustomization(damaged.customization), true);

  const outdated = decodeSavedCustomization(JSON.stringify({
    version: 0,
    customization: defaults,
  }));
  assert.equal(outdated.shouldClearStoredValue, true);
  assert.equal(isValidCustomization(outdated.customization), true);
});
