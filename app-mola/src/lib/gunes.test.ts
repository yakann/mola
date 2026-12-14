import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunduzMu } from './gunes.ts';

const ankara = (saat: string) => gunduzMu(new Date(`${saat}:00+03:00`), 39.93, 32.86);

test('Ankara, aralık: doğuş yaklaşık 08:00, batış yaklaşık 17:20', () => {
  assert.equal(ankara('2026-12-14T07:40'), false);
  assert.equal(ankara('2026-12-14T08:20'), true);
  assert.equal(ankara('2026-12-14T17:00'), true);
  assert.equal(ankara('2026-12-14T17:45'), false);
});

test('Ankara, haziran: doğuş yaklaşık 05:20, batış yaklaşık 20:10', () => {
  assert.equal(ankara('2026-06-21T04:55'), false);
  assert.equal(ankara('2026-06-21T05:45'), true);
  assert.equal(ankara('2026-06-21T19:50'), true);
  assert.equal(ankara('2026-06-21T20:35'), false);
});
