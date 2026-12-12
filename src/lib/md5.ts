import * as Crypto from 'expo-crypto';

const SHIFT_AMOUNTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const ROUND_CONSTANTS = Array.from({ length: 64 }, (_, index) =>
  Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000)
);

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Small byte-oriented MD5 fallback for web, where WebCrypto does not expose MD5. */
function md5Bytes(bytes: Uint8Array): string {
  const bitLength = bytes.length * 8;
  const wordCount = (((bytes.length + 8) >>> 6) + 1) * 16;
  const words = new Uint32Array(wordCount);

  for (let index = 0; index < bytes.length; index += 1) {
    words[index >>> 2] |= bytes[index] << ((index & 3) * 8);
  }
  words[bytes.length >>> 2] |= 0x80 << ((bytes.length & 3) * 8);
  words[wordCount - 2] = bitLength;

  let a = 0x67452301;
  let b = 0xefcdab89;
  let c = 0x98badcfe;
  let d = 0x10325476;

  for (let offset = 0; offset < wordCount; offset += 16) {
    const startA = a;
    const startB = b;
    const startC = c;
    const startD = d;

    for (let round = 0; round < 64; round += 1) {
      let functionValue: number;
      let wordIndex: number;
      if (round < 16) {
        functionValue = (b & c) | (~b & d);
        wordIndex = round;
      } else if (round < 32) {
        functionValue = (d & b) | (~d & c);
        wordIndex = (5 * round + 1) % 16;
      } else if (round < 48) {
        functionValue = b ^ c ^ d;
        wordIndex = (3 * round + 5) % 16;
      } else {
        functionValue = c ^ (b | ~d);
        wordIndex = (7 * round) % 16;
      }

      const sum = (a + functionValue + ROUND_CONSTANTS[round] + words[offset + wordIndex]) >>> 0;
      const rotated = (sum << SHIFT_AMOUNTS[round]) | (sum >>> (32 - SHIFT_AMOUNTS[round]));
      const nextB = (b + rotated) >>> 0;
      a = d;
      d = c;
      c = b;
      b = nextB;
    }

    a = (a + startA) >>> 0;
    b = (b + startB) >>> 0;
    c = (c + startC) >>> 0;
    d = (d + startD) >>> 0;
  }

  const digest = new Uint8Array(16);
  const wordsToWrite = [a, b, c, d];
  for (let word = 0; word < wordsToWrite.length; word += 1) {
    digest[word * 4] = wordsToWrite[word] & 0xff;
    digest[word * 4 + 1] = (wordsToWrite[word] >>> 8) & 0xff;
    digest[word * 4 + 2] = (wordsToWrite[word] >>> 16) & 0xff;
    digest[word * 4 + 3] = (wordsToWrite[word] >>> 24) & 0xff;
  }
  return toHex(digest);
}

/** Hashes the exact uploaded bytes as lowercase hexadecimal MD5. */
export async function md5ArrayBuffer(bytes: ArrayBuffer): Promise<string> {
  try {
    const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.MD5, bytes);
    return toHex(new Uint8Array(digest));
  } catch {
    return md5Bytes(new Uint8Array(bytes));
  }
}
