import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidPlayerConfiguration,
  normalizePlayerName,
} from '../src/ui/setup-model';

test('player names are normalized for match display', () => {
  assert.equal(normalizePlayerName('  Alex   Morgan  '), 'Alex Morgan');
});

test('two-player setup requires distinct non-empty names', () => {
  assert.equal(
    isValidPlayerConfiguration('2p', { X: 'Player One', O: 'Player Two' }),
    true,
  );
  assert.equal(
    isValidPlayerConfiguration('2p', { X: '  ', O: 'Player Two' }),
    false,
  );
  assert.equal(
    isValidPlayerConfiguration('2p', { X: 'Alex', O: ' alex ' }),
    false,
  );
});

test('BARWOOD setup only requires a valid human name', () => {
  assert.equal(
    isValidPlayerConfiguration('barwood', { X: 'Alex', O: '' }),
    true,
  );
  assert.equal(
    isValidPlayerConfiguration('barwood', { X: '  ', O: 'BARWOOD' }),
    false,
  );
});

test('setup rejects names longer than the supported input length', () => {
  const tooLong = 'x'.repeat(21);
  assert.equal(
    isValidPlayerConfiguration('barwood', { X: tooLong, O: 'BARWOOD' }),
    false,
  );
  assert.equal(
    isValidPlayerConfiguration('2p', { X: 'Player One', O: tooLong }),
    false,
  );
});
