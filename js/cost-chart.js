export function costBars(costs) {
  const entries = Object.entries(costs);
  const max = Math.max(...Object.values(costs));
  const cheapest = entries.reduce((best, entry) => entry[1] < best[1] ? entry : best);
  return entries.map(([key, cost]) => ({
    key,
    width: max > 0 ? cost / max : 0,
    cheapest: key === cheapest[0],
  }));
}
