import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sureMetni } from './sure.ts';

test('dakika saat ve dakika olarak yazılır', () => {
  assert.equal(sureMetni(460), '7 sa 40 dk');
  assert.equal(sureMetni(120), '2 sa');
  assert.equal(sureMetni(45), '45 dk');
});
