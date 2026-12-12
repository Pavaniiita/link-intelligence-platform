import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, generateShortCode } from '../src/utils/base62.js';

test('encode pads output to 7 Base62 characters and round-trips via decode', () => {
  const encodedZero = encode(0);
  assert.equal(encodedZero, '0000000');
  assert.equal(decode(encodedZero), 0n);

  const sampleIds = [1, 61, 62, 123456, 987654321];
  for (const id of sampleIds) {
    const code = encode(id);
    assert.equal(code.length, 7);
    assert.equal(decode(code), BigInt(id));
  }
});

test('decode throws on invalid Base62 character', () => {
  assert.throws(() => decode('abc$123'), /Invalid Base62 character/);
});

test('generateShortCode normalizes custom aliases and encodes numeric IDs otherwise', () => {
  assert.equal(generateShortCode(42, '  My-Campaign  '), 'my-campaign');
  assert.equal(generateShortCode(42), encode(42));
});