import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ColumnRect, dropTarget, LogColumn, moveColumn } from '../../shared/logColumns';

/** Pointer travel before a sideways drag on a row becomes a column drag, px. */
const THRESHOLD = 6;

export interface ColumnDragView {
  /** Shade over the dragged column and the drop indicator, relative to the `.table-wrap` element. */
  left: number;
  width: number;
  indicatorX: number;
}

/**
 * Reordering columns by dragging sideways on the rows (IntelliJ's log has no visible header either).
 * The row is selected on mousedown as before; a drag starts only after more than 6 px of mostly horizontal
 * movement with the left button and no modifier. Mouseup moves the column, Esc or losing focus cancels.
 * `order` is the full saved order, hidden columns included, so they keep their place.
 */
export function useColumnDrag(wrapRef: RefObject<HTMLElement>, order: LogColumn[], onMove: (order: LogColumn[]) => void) {
  const [drag, setDrag] = useState<ColumnDragView | undefined>();
  const cleanup = useRef<(() => void) | undefined>();
  useEffect(() => () => cleanup.current?.(), []);

  const onRowMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-col]');
    const row = cell?.closest<HTMLElement>('.log-row');
    const wrap = wrapRef.current;
    if (!cell || !row || !wrap) return;
    cleanup.current?.();
    const col = cell.dataset.col as LogColumn;
    const startX = e.clientX;
    const startY = e.clientY;
    let rects: ColumnRect[] | undefined;
    let before: LogColumn | null = null;

    const move = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!rects) {
        if (Math.abs(dy) > THRESHOLD && Math.abs(dy) >= Math.abs(dx)) return end();
        if (Math.abs(dx) <= THRESHOLD || Math.abs(dx) <= Math.abs(dy)) return;
        rects = [...row.querySelectorAll<HTMLElement>('[data-col]')].map(c => {
          const r = c.getBoundingClientRect();
          return { col: c.dataset.col as LogColumn, left: r.left, right: r.right };
        });
        document.body.classList.add('col-dragging');
      }
      ev.preventDefault();
      const own = rects.find(r => r.col === col)!;
      const t = dropTarget(rects, ev.clientX);
      before = t.before;
      const base = wrap.getBoundingClientRect().left;
      setDrag({ left: own.left + dx - base, width: own.right - own.left, indicatorX: t.x - base });
    };
    const up = () => {
      if (rects) {
        const next = moveColumn(order, col, before);
        if (next.some((c, i) => c !== order[i])) onMove(next);
      }
      end();
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (rects) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      end();
    };
    const end = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', end);
      document.body.classList.remove('col-dragging');
      cleanup.current = undefined;
      setDrag(undefined);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
    document.addEventListener('keydown', key, true);
    window.addEventListener('blur', end);
    cleanup.current = end;
  };

  return { onRowMouseDown, drag };
}
