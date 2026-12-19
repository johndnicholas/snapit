import { nearestTrade } from './trade-matching.ts';

const TRADES = [
  'Builder',
  'Electrician',
  'Plumber',
  'Carpet Cleaner',
  'Gardener',
  'Landscaper',
  'Other',
] as const;

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

Deno.test('matches an exact supported trade', () => {
  assertEqual(nearestTrade('Plumber', TRADES), 'Plumber', 'exact trade');
});

Deno.test('matches supported trades case-insensitively', () => {
  assertEqual(nearestTrade('ELECTRICIAN', TRADES), 'Electrician', 'case-insensitive trade');
});

Deno.test('maps natural wording to the nearest trade', () => {
  assertEqual(nearestTrade('Carpet and rug cleaning', TRADES), 'Carpet Cleaner', 'carpet cleaning');
  assertEqual(nearestTrade('Domestic plumbing services', TRADES), 'Plumber', 'plumbing services');
});

Deno.test('ignores connector words when matching multi-word trades', () => {
  assertEqual(nearestTrade('Builder and construction', TRADES), 'Builder', 'connector words');
});

Deno.test('falls back to Other when no trade is close enough', () => {
  assertEqual(nearestTrade('Quantum widget consultancy', TRADES), 'Other', 'unknown business');
});

Deno.test('returns null for empty or unknown input', () => {
  assertEqual(nearestTrade('', TRADES), null, 'empty input');
  assertEqual(nearestTrade('Unknown', TRADES), null, 'unknown input');
  assertEqual(nearestTrade(null, TRADES), null, 'null input');
});
