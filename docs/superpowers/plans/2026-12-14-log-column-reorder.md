# Log Column Reordering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users drag Log columns (Subject, Author, Date, Hash, GPG Signature) into their own order by dragging horizontally on the rows, remembered across tabs and sessions (#41).

**Architecture:** A pure column-order model in `src/shared/logColumns.ts` (normalize, move, drop target) backs a new `columnOrder` setting. `LogTable` renders cells in that order, with resize handles inside each fixed cell, and a `useColumnDrag` hook turns a sideways drag on a row into a move.

**Tech Stack:** TypeScript, Preact (webview), node:test via `npm test` (esbuild bundle with a vscode stub), Playwright previews via `scripts/preview.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-14-log-column-reorder-design.md`

## Global Constraints

- Work on branch `log-column-reorder` from `master`; the spec and this plan are committed with Task 1.

- Movable columns: `subject`, `author`, `date`, `hash`, `signature`; the repository color strip stays fixed on the far left.
- Default order: `['subject', 'author', 'date', 'hash', 'signature']`.
- Drag starts only with the left button, no Ctrl/Cmd/Shift/Alt, after > 6 px horizontal movement with |dx| > |dy|. Mousedown still selects immediately, as today.
- While dragging: dragged column shaded, vertical drop indicator, `cursor: grabbing`; mouseup commits, Esc cancels.
- Setting `columnOrder`, shared by all Log tabs and file history; normalized on load (unknown/duplicate dropped, missing appended in default order). Hidden columns keep their place.
- Fixed column left of Subject resizes at its right edge, right of Subject at its left edge. `columnWidths` unchanged.
- View Options ▸ Columns ▸ *Reset Column Order* (zh-cn: 重置列顺序), disabled when already default.
- No visible header. UI strings go through `t()` with a zh-cn entry in `l10n/bundle.l10n.zh-cn.json`; `npm run l10n -- --strict` must pass.

## Review Focus

1. A plain click, Shift-click, Ctrl-click or a vertical mouse wiggle on a row selects exactly as before and never starts a column drag (Task 3, preview act check).
2. Releasing the mouse outside the webview or the window losing focus mid-drag ends the drag without a stuck shade/cursor (Task 3: listen on `document`/`window`, cancel on `blur`).
3. Saved settings from older versions (no `columnOrder`) or with junk entries load as the default order (Task 1 tests).
4. With every fixed column hidden, dragging Subject changes nothing; moving a column next to its own position is a no-op (Task 1 tests).
5. Mousedown on a resize handle neither selects the row nor starts a column drag, and a column left of Subject gets wider when dragged right (Task 2 preview check).

---

### Task 1: Column-order model and setting

**Files:**
- Create: `src/shared/logColumns.ts`
- Modify: `src/shared/logProtocol.ts` (`LogUiSettings`, `DEFAULT_LOG_SETTINGS`)
- Modify: `src/features/log/logTab.ts:35` (`getLogSettings`)
- Test: `test/logColumns.test.ts`

**Interfaces:**
- Produces:
  - `type LogColumn = 'subject' | 'author' | 'date' | 'hash' | 'signature'`
  - `const DEFAULT_COLUMN_ORDER: readonly LogColumn[]`
  - `normalizeColumnOrder(order: unknown): LogColumn[]`
  - `moveColumn(order: readonly LogColumn[], col: LogColumn, before: LogColumn | null): LogColumn[]` — removes `col`, reinserts it before `before` (or at the end when `null`). Returns an equal-content array when nothing changes.
  - `interface ColumnRect { col: LogColumn; left: number; right: number }`
  - `dropTarget(rects: readonly ColumnRect[], x: number): { before: LogColumn | null; x: number }` — `rects` are the visible columns in display order; `before` is the first column whose midpoint is right of `x` (else `null`), `x` is the indicator position (that column's `left`, or the last column's `right`).
  - `isDefaultColumnOrder(order: readonly LogColumn[]): boolean`
  - `LogUiSettings.columnOrder: LogColumn[]`, default `[...DEFAULT_COLUMN_ORDER]`.

- [ ] **Step 1: Write the failing tests** in `test/logColumns.test.ts`:
  - `normalizeColumnOrder(undefined)` and `normalizeColumnOrder('x')` deep-equal the default.
  - `normalizeColumnOrder(['date', 'bogus', 'date', 'author'])` → `['date', 'author', 'subject', 'hash', 'signature']`.
  - `moveColumn(DEFAULT, 'date', 'subject')` → `['date', 'subject', 'author', 'hash', 'signature']`.
  - `moveColumn(DEFAULT, 'subject', null)` → `['author', 'date', 'hash', 'signature', 'subject']`.
  - No-ops: `moveColumn(DEFAULT, 'author', 'author')` and `moveColumn(DEFAULT, 'author', 'date')` equal DEFAULT.
  - Hidden columns keep place: with `hash` hidden, moving `signature` before `date` gives `['subject', 'author', 'signature', 'date', 'hash']`.
  - `dropTarget` with rects subject 0–400, author 400–520, date 520–660: x=10 → `{ before: 'subject', x: 0 }`; x=450 → `{ before: 'author', x: 400 }`; x=470 → `{ before: 'date', x: 520 }`; x=650 → `{ before: null, x: 660 }`.
  - Only subject visible: `dropTarget([{ col: 'subject', left: 0, right: 800 }], 700)` → `{ before: null, x: 800 }`, and `moveColumn(DEFAULT, 'subject', null)` then rendering only visible columns still shows just subject.
  - `isDefaultColumnOrder(DEFAULT)` true; after a move, false.

- [ ] **Step 2: Run** `npm test 2>&1 | grep -E "logColumns|^ℹ fail"` — expected: fails to build/import `logColumns`.

- [ ] **Step 3: Implement** `src/shared/logColumns.ts` with the signatures above; add `columnOrder` to `LogUiSettings` and the default; in `getLogSettings` set `columnOrder: normalizeColumnOrder(s.columnOrder)`.

- [ ] **Step 4: Run** `npm test 2>&1 | grep -E "^ℹ (pass|fail)"` and `npx tsc --noEmit -p .` — expected: 0 failures, no type errors.

- [ ] **Step 5: Commit** `git add docs/superpowers src/shared/logColumns.ts src/shared/logProtocol.ts src/features/log/logTab.ts test/logColumns.test.ts && git commit -m "Git log: column order model and setting (#41)"`

### Task 2: Render columns in order, resize handles inside cells

**Files:**
- Modify: `src/webview/log/table.tsx` (row rendering at ~258–293, `startResize`, the `resizers` block and its render at ~204–215 and ~298–300)
- Modify: `src/webview/log/log.css` (`.col-resizer`, `.cell`)

**Interfaces:**
- Consumes: `normalizeColumnOrder`, `LogColumn` (Task 1).
- Produces: every rendered cell of a movable column carries `data-col="<LogColumn>"` (Task 3 measures these on the first `.log-row`).

- [ ] **Step 1: Render cells in order.** In `LogTable`, `const order = normalizeColumnOrder(settings.columnOrder)` (defensive for fixtures); render the root strip first, then `order.filter(visible)` mapped to the existing cell JSX (subject is always visible). Add `data-col` to each cell.

- [ ] **Step 2: Move resizing into cells.** Delete the arithmetic `resizers` array and the overlay handles. Each fixed cell gets `position: relative` and a child `<div class="col-resizer left|right">` on the edge facing Subject (cell index < subject index → `right`, else `left`). `onMouseDown` calls `e.stopPropagation()` (no row selection) and `startResize(col, side, e)`, where width = `startW + dx` for `right` and `startW - dx` for `left`, min 40 (as today). CSS: `.col-resizer { position:absolute; top:0; bottom:0; width:6px; cursor:col-resize }`, `.col-resizer.left { left:0 }`, `.col-resizer.right { right:0 }` — inside the cell, because cells keep `overflow: hidden`.

- [ ] **Step 3: Verify** with a scratch fixture (in the session scratchpad) that re-exports `test/fixtures/log.mjs` with `columnOrder: ['date', 'author', 'subject', 'hash', 'signature']`, rendered via `node scripts/build.mjs && CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/preview.mjs log <fixture> <out.png> --size=1000x420 --vscode=dark`. Expected: Date, Author, then graph + subject; graph lanes aligned. In the same fixture's `act(page)`, mouse-down on the Date cell's resize handle, move +40 px, release; read the cell width via `page.evaluate` — expected ~+40 and no row gained `.selected` from that mousedown (Review Focus 5). Also render the default fixture and compare with master: identical layout.

- [ ] **Step 4: Run** `npx tsc --noEmit -p . && npm test 2>&1 | grep -E "^ℹ fail"` — expected `ℹ fail 0`.

- [ ] **Step 5: Commit** `git commit -am "Git log: render columns in the saved order (#41)"`

### Task 3: Drag a column to a new position

**Files:**
- Create: `src/webview/log/columnDrag.ts`
- Modify: `src/webview/log/table.tsx` (row `onMouseDown`, overlay render)
- Modify: `src/webview/log/log.css` (`.col-drag-shade`, `.col-drop-indicator`, `body.col-dragging`)

**Interfaces:**
- Consumes: `dropTarget`, `moveColumn`, `ColumnRect`, `LogColumn` (Task 1); `data-col` cells (Task 2); `store.updateSettings({ columnOrder })`.
- Produces: `useColumnDrag(tableRef: RefObject<HTMLElement>, order: LogColumn[], onMove: (order: LogColumn[]) => void): { onRowMouseDown(e: MouseEvent): void; drag?: { left: number; width: number; indicatorX: number } }` — coordinates relative to `.table-wrap`.

- [ ] **Step 1: Implement `useColumnDrag`.** On `onRowMouseDown`: ignore unless `e.button === 0` and no modifier; find the cell under the pointer via `closest('[data-col]')`; record start point. On document `mousemove`: before starting, require `|dx| > 6 && |dx| > |dy|`, else (|dy| > 6 first) abandon. Once started: measure `ColumnRect`s from the first `.log-row`'s `[data-col]` cells, add `body.col-dragging`, update `drag` with the shade (dragged column's rect shifted by dx) and `dropTarget(...).x`. On `mouseup`: `onMove(moveColumn(order, col, before))` when the result differs; on `keydown` Escape or `window` `blur`: cancel. Always remove listeners and the body class at the end.

- [ ] **Step 2: Wire it in `table.tsx`.** Row `onMouseDown` keeps the current selection call, then calls `onRowMouseDown(e)`. Graph arrows already stop propagation. Render `drag` as two absolutely positioned divs in `.table-wrap`. `onMove = order => s.updateSettings({ columnOrder: order })`. Suppress the click-generated `onDblClick` path only if a drag happened (a drag never ends with a dblclick in practice; no extra code unless the check shows otherwise).

- [ ] **Step 3: CSS.** Shade: `background: var(--focus); opacity: .15; pointer-events: none`. Indicator: 2 px wide, `background: var(--focus)`, full table height. `body.col-dragging, body.col-dragging * { cursor: grabbing !important; user-select: none }`.

- [ ] **Step 4: Verify** with a scratch fixture `act(page)`:
  - Drag from the Author cell of row 3 to the far left of the table (steps of 10 px): screenshot mid-drag shows shade + indicator at x of Subject's left; after mouseup, `columnOrder` sent via `saveSettings` (read `window.__calls`) is `['author', 'subject', 'date', 'hash', 'signature']` and cells render in that order.
  - Mousedown on row 5, move 4 px right, release: row 5 selected, no `saveSettings` with a new `columnOrder` (Review Focus 1). Same with Shift held, and with a 20 px vertical move.
  - Start a drag, press Escape: order unchanged, `body` has no `col-dragging`. Start a drag, dispatch `window.blur`: same (Review Focus 2).

- [ ] **Step 5: Run** `npx tsc --noEmit -p . && npm test 2>&1 | grep -E "^ℹ fail"` — expected `ℹ fail 0`.

- [ ] **Step 6: Commit** `git add src/webview/log/columnDrag.ts && git commit -am "Git log: drag columns to reorder them (#41)"`

### Task 4: Reset Column Order, translation, changelog

**Files:**
- Modify: `src/webview/log/menus.ts` (`viewOptionsMenu` Columns children)
- Modify: `l10n/bundle.l10n.zh-cn.json` (`"Reset Column Order": "重置列顺序"`)
- Modify: `CHANGELOG.md` (Unreleased)

**Interfaces:**
- Consumes: `DEFAULT_COLUMN_ORDER`, `isDefaultColumnOrder` (Task 1).

- [ ] **Step 1: Menu item.** After GPG Signature: `{ separator: true }`, then `{ label: t('Reset Column Order'), disabled: isDefaultColumnOrder(s.columnOrder), action: () => store.updateSettings({ columnOrder: [...DEFAULT_COLUMN_ORDER] }) }`.

- [ ] **Step 2: Translation and changelog.** Add the zh-cn entry. CHANGELOG line: `- Git log: drag a column sideways on the rows to move it, e.g. Date and Author before the graph and message, like IntelliJ; View Options ▸ Columns ▸ *Reset Column Order* restores the default (#41).`

- [ ] **Step 3: Verify** `npm run l10n -- --strict` exits 0; `ACT=menu` preview of the log (see `scripts/preview-vscode.sh`) with a non-default order shows the item enabled in the Columns submenu (open it in a scratch `act`).

- [ ] **Step 4: Run** `npx tsc --noEmit -p . && npm test 2>&1 | grep -E "^ℹ (pass|fail)"` — expected 0 failures.

- [ ] **Step 5: Commit** `git commit -am "Git log: Reset Column Order (#41)"`
