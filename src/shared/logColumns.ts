/** Columns of the commit table that can be reordered (IntelliJ VcsLogColumnsOrder). The root color strip is not one of them. */
export type LogColumn = 'subject' | 'author' | 'date' | 'hash' | 'signature';

export const DEFAULT_COLUMN_ORDER: readonly LogColumn[] = ['subject', 'author', 'date', 'hash', 'signature'];

/** A saved order with unknown and duplicate entries dropped and missing columns appended in default order. */
export function normalizeColumnOrder(order: unknown): LogColumn[] {
  const known = new Set<string>(DEFAULT_COLUMN_ORDER);
  const out: LogColumn[] = [];
  if (Array.isArray(order)) {
    for (const c of order) if (typeof c === 'string' && known.has(c) && !out.includes(c as LogColumn)) out.push(c as LogColumn);
  }
  for (const c of DEFAULT_COLUMN_ORDER) if (!out.includes(c)) out.push(c);
  return out;
}

/** Moves `col` before `before`, or to the end when `before` is null. Hidden columns keep their place. */
export function moveColumn(order: readonly LogColumn[], col: LogColumn, before: LogColumn | null): LogColumn[] {
  if (col === before) return [...order];
  const rest = order.filter(c => c !== col);
  const i = before === null ? rest.length : rest.indexOf(before);
  rest.splice(i < 0 ? rest.length : i, 0, col);
  return rest;
}

export interface ColumnRect {
  col: LogColumn;
  left: number;
  right: number;
}

/**
 * Where a column dragged to `x` lands: before the first visible column whose midpoint is right of `x`
 * (`null`: after the last one), and the x of the drop indicator. `rects` are the visible columns in display order.
 */
export function dropTarget(rects: readonly ColumnRect[], x: number): { before: LogColumn | null; x: number } {
  for (const r of rects) if ((r.left + r.right) / 2 > x) return { before: r.col, x: r.left };
  return { before: null, x: rects.length ? rects[rects.length - 1].right : 0 };
}

export function isDefaultColumnOrder(order: readonly LogColumn[]): boolean {
  const n = normalizeColumnOrder(order);
  return n.every((c, i) => c === DEFAULT_COLUMN_ORDER[i]);
}
