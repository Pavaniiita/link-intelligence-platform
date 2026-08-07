/**
 * Base62 encoder/decoder for generating compact short codes.
 * Charset: [0-9A-Za-z] — 62 characters
 * A 7-character code supports 62^7 = ~3.52 trillion unique URLs.
 */

const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = BigInt(CHARSET.length); // 62n
const PAD_LENGTH = 7;

/**
 * Encodes a positive integer into a Base62 string.
 * @param {number | bigint} num - The integer to encode.
 * @returns {string} A Base62-encoded string, left-padded to PAD_LENGTH chars.
 */
export function encode(num) {
  let n = BigInt(num);
  if (n === 0n) return CHARSET[0].padStart(PAD_LENGTH, CHARSET[0]);

  let result = '';
  while (n > 0n) {
    result = CHARSET[Number(n % BASE)] + result;
    n = n / BASE;
  }
  return result.padStart(PAD_LENGTH, CHARSET[0]);
}

/**
 * Decodes a Base62 string back into a BigInt.
 * @param {string} str - The Base62 string to decode.
 * @returns {bigint} The decoded number.
 */
export function decode(str) {
  let result = 0n;
  for (const char of str) {
    const index = CHARSET.indexOf(char);
    if (index === -1) throw new Error(`Invalid Base62 character: ${char}`);
    result = result * BASE + BigInt(index);
  }
  return result;
}

/**
 * Generates a short code from a numeric ID and optional custom alias.
 * @param {number} id - The auto-incremented link ID from PostgreSQL.
 * @param {string | null} customAlias - Optional human-readable alias.
 * @returns {string} The resolved short code.
 */
export function generateShortCode(id, customAlias = null) {
  if (customAlias) return customAlias.toLowerCase().trim();
  return encode(id);
}
