export function balancedColumns(count: number, max: number): number {
  const limit = Math.max(1, Math.min(count, max));
  for (let columns = limit; columns > 1; columns -= 1) if (count % columns === 0) return columns;
  let best = limit;
  for (let columns = limit; columns > 1; columns -= 1)
    if (columns - (count % columns) < best - (count % best)) best = columns;
  return best;
}
