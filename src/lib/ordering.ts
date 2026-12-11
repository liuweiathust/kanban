/**
 * Fractional ordering helpers.
 *
 * Items store a `position` (double precision). To place an item between two
 * neighbors we take the midpoint of their positions, which avoids renumbering
 * the whole list on every move. Positions may be negative — that's fine.
 */

/**
 * Compute a position that sorts between `before` and `after`.
 * - both undefined  -> 0            (first item in an empty list)
 * - only `after`    -> after - 1    (insert at the head)
 * - only `before`   -> before + 1   (append to the tail)
 * - both defined    -> midpoint     ((before + after) / 2)
 */
export function positionBetween(before?: number, after?: number): number {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return (after as number) - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

/**
 * Given an ordered array of positions and a target index, return the position
 * for an item being inserted/moved to that index.
 *
 * `positions` MUST be sorted ascending and MUST NOT include the moving item.
 * `index` is the destination slot in that array (0..positions.length).
 */
export function positionForIndex(positions: number[], index: number): number {
  const clamped = Math.max(0, Math.min(index, positions.length));
  const before = clamped > 0 ? positions[clamped - 1] : undefined;
  const after = clamped < positions.length ? positions[clamped] : undefined;
  return positionBetween(before, after);
}

/**
 * True when two adjacent positions have collapsed too close together to split
 * further with meaningful float precision — a signal to rebalance the list.
 */
export function needsRebalance(a: number, b: number): boolean {
  return Math.abs(b - a) < 1e-6;
}
