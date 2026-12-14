import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_COLUMN_ORDER, dropColumn, dropTarget, isDefaultColumnOrder, LogColumn, moveColumn, normalizeColumnOrder } from '../src/shared/logColumns';

const DEFAULT: LogColumn[] = ['subject', 'author', 'date', 'hash', 'signature'];

test('default column order', () => {
  assert.deepEqual([...DEFAULT_COLUMN_ORDER], DEFAULT);
});

test('normalizeColumnOrder: missing or invalid saved order gives the default', () => {
  assert.deepEqual(normalizeColumnOrder(undefined), DEFAULT);
  assert.deepEqual(normalizeColumnOrder('x'), DEFAULT);
  assert.deepEqual(normalizeColumnOrder([]), DEFAULT);
});

test('normalizeColumnOrder: drops unknown and duplicate entries, appends missing ones', () => {
  assert.deepEqual(normalizeColumnOrder(['date', 'bogus', 'date', 'author']), ['date', 'author', 'subject', 'hash', 'signature']);
});

test('moveColumn inserts before the target or at the end', () => {
  assert.deepEqual(moveColumn(DEFAULT, 'date', 'subject'), ['date', 'subject', 'author', 'hash', 'signature']);
  assert.deepEqual(moveColumn(DEFAULT, 'subject', null), ['author', 'date', 'hash', 'signature', 'subject']);
});

test('moveColumn next to its own position is a no-op', () => {
  assert.deepEqual(moveColumn(DEFAULT, 'author', 'author'), DEFAULT);
  assert.deepEqual(moveColumn(DEFAULT, 'author', 'date'), DEFAULT);
});

test('moveColumn keeps hidden columns in place', () => {
  // hash hidden: visible order subject, author, date, signature; drop signature before date.
  assert.deepEqual(moveColumn(DEFAULT, 'signature', 'date'), ['subject', 'author', 'signature', 'date', 'hash']);
});

test('dropTarget picks the first column whose midpoint is right of the pointer', () => {
  const rects = [
    { col: 'subject' as const, left: 0, right: 400 },
    { col: 'author' as const, left: 400, right: 520 },
    { col: 'date' as const, left: 520, right: 660 },
  ];
  assert.deepEqual(dropTarget(rects, 10), { before: 'subject', x: 0 });
  assert.deepEqual(dropTarget(rects, 450), { before: 'author', x: 400 });
  assert.deepEqual(dropTarget(rects, 470), { before: 'date', x: 520 });
  assert.deepEqual(dropTarget(rects, 650), { before: null, x: 660 });
});

test('only the subject column visible: dragging it changes nothing visible', () => {
  assert.deepEqual(dropTarget([{ col: 'subject', left: 0, right: 800 }], 700), { before: null, x: 800 });
  const moved = moveColumn(DEFAULT, 'subject', null);
  assert.deepEqual(moved.filter(c => c === 'subject'), ['subject']);
});

test('isDefaultColumnOrder', () => {
  assert.equal(isDefaultColumnOrder(DEFAULT), true);
  assert.equal(isDefaultColumnOrder(moveColumn(DEFAULT, 'date', 'subject')), false);
});

test('dropColumn past the last visible column keeps hidden columns in place (review I1)', () => {
  // Default setup: hash and signature hidden. Dropping Date after the last visible column changes nothing.
  assert.deepEqual(dropColumn(DEFAULT, ['subject', 'author', 'date'], 'date', null), DEFAULT);
  // Author dropped at the end goes right after Date, before the hidden Hash.
  assert.deepEqual(dropColumn(DEFAULT, ['subject', 'author', 'date'], 'author', null), ['subject', 'date', 'author', 'hash', 'signature']);
  // Every fixed column hidden: dragging Subject changes nothing.
  assert.deepEqual(dropColumn(DEFAULT, ['subject'], 'subject', null), DEFAULT);
  // A drop before a visible column is a plain move.
  assert.deepEqual(dropColumn(DEFAULT, ['subject', 'author', 'date'], 'date', 'subject'), ['date', 'subject', 'author', 'hash', 'signature']);
});
