/** Score once, preserving encounter order for ties. Most readers ask for just 5–16 results. */
export function highestScoring<T>(items: readonly T[], limit: number, score: (item: T) => number): T[] {
  if (limit === 0) return [];
  if (!Number.isInteger(limit) || limit < 0 || limit > 32) {
    return items.map((item) => ({ item, value: score(item) }))
      .sort((a, b) => b.value - a.value).slice(0, limit).map(({ item }) => item);
  }
  const best: { item: T; value: number }[] = [];
  for (const item of items) {
    const value = score(item);
    if (best.length === limit && value <= best[limit - 1]!.value) continue;
    let i = best.length;
    while (i > 0 && value > best[i - 1]!.value) i--;
    best.splice(i, 0, { item, value });
    if (best.length > limit) best.pop();
  }
  return best.map(({ item }) => item);
}
