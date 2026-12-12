import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunucuAdresi } from './sunucuAdresi.ts';

test('telefonda localhost, Expo sunucusunun adresi olur', () => {
  assert.equal(sunucuAdresi('http://localhost:8000', '192.168.1.5:8090'), 'http://192.168.1.5:8000');
  assert.equal(sunucuAdresi('http://127.0.0.1:8000', '192.168.1.5:8090'), 'http://192.168.1.5:8000');
  assert.equal(sunucuAdresi('https://ornek.test', '192.168.1.5:8090'), 'https://ornek.test');
  assert.equal(sunucuAdresi('http://localhost:8000', undefined), 'http://localhost:8000');
  assert.equal(sunucuAdresi(undefined, '192.168.1.5:8090'), undefined);
});
