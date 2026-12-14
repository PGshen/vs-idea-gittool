# Git Log: reorder columns by dragging (#41)

## Intent

Users coming from IntelliJ arrange the Log columns in their own order, e.g. Date, Author, then the graph and
message. Today the order is fixed: Subject (graph + labels + message), Author, Date, Hash, GPG Signature.
Issue #41 asks for drag-to-reorder, with the graph and message moving together as one column, like IntelliJ.

## Goals

- Drag any column (Subject, Author, Date, Hash, GPG Signature) to a new position.
- The order is remembered and shared by every Log tab and file history, like column widths.
- An easy way back to the default order.

## Non-goals / anti-goals

- No visible column header, no header-on-hover. The table stays headerless like IntelliJ.
- Row selection must not get worse: a plain click selects exactly as before.

## Approaches

- **A. Slim header row, drag header cells.** Discoverable, no conflict with selection; adds ~22 px and breaks
  the headerless look.
- **B. Drag horizontally on the rows (picked by the user).** Closest to IntelliJ's invisible header; needs a
  drag threshold so clicks still select.
- **C. Move Left / Move Right in the Columns menu.** Simplest, but not drag, which the issue asks for.

## Design

- **Movable columns:** `subject`, `author`, `date`, `hash`, `signature`. The repository color strip stays
  fixed on the far left.
- **Click vs. drag:** mousedown on a row selects immediately, as today. A column drag starts only when the
  left button is held, no modifier key is pressed, and the pointer moves more than 6 px horizontally with
  |dx| > |dy|. Right click, Ctrl/Cmd/Shift clicks and the graph's jump arrows never start a drag.
- **Feedback while dragging:** the dragged column is shaded across the table, a vertical line shows the drop
  position, the cursor is `grabbing`. Mouseup commits; Esc cancels.
- **Persistence:** new setting `columnOrder: LogColumn[]`, default
  `['subject', 'author', 'date', 'hash', 'signature']`. Loading normalizes it: unknown and duplicate entries
  are dropped, missing ones appended in default order. Hidden columns keep their place.
- **Resizing:** resize handles are computed from the order. A fixed column left of Subject resizes at its right
  edge, one right of Subject at its left edge. Width storage is unchanged.
- **Reset:** View Options ▸ Columns ▸ *Reset Column Order* (zh-cn translated), disabled when the order is
  already the default.

## Testing

- Unit tests: order normalization; drop index from pointer position and column edges; the move itself.
- Preview render (`scripts/preview.mjs`) with a non-default order.

## Left to the builder

Exact shading/indicator styling (use existing theme variables), where the pure helpers live.
