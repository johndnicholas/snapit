/**
 * Maps natural business-type wording to the nearest supported trade.
 * The matcher intentionally compares stems, so "cleaning" and "cleaner"
 * both match "Carpet Cleaner".
 */
export function nearestTrade(
  value: string | null | undefined,
  tradeNames: readonly string[],
  unknownValue = 'Unknown'
): string | null {
  if (!value?.trim() || value.trim().toLocaleLowerCase() === unknownValue.toLocaleLowerCase()) {
    return null;
  }

  const stem = (word: string) =>
    word
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/(ing|ers|er|ed|es|s)$/g, '');
  const words = value.split(/[^a-z0-9]+/i).map(stem).filter((word) => word && word !== 'and');
  const input = new Set(words);
  let best: { name: string; score: number } | null = null;

  for (const name of tradeNames) {
    if (name === 'Other') continue;
    const tradeWords = name.split(/[^a-z0-9]+/i).map(stem).filter((word) => word && word !== 'and');
    const matches = tradeWords.filter((word) => input.has(word)).length;
    const score = tradeWords.length ? matches / tradeWords.length : 0;
    if (!best || score > best.score) best = { name, score };
  }

  return best && best.score > 0 ? best.name : 'Other';
}
