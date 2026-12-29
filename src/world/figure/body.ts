// The body as a file: written by tools/figure.mjs, read here.

export interface Body {
  position: Float32Array; // metres
  normal: Int8Array; // 4 each. The last is 127 for cloth and 0 for feet
  bones: Uint8Array; // 4 each
  weights: Uint8Array; // 4 each, adding up to 255
  index: Uint16Array;
}

const FINE = 16000; // steps in a metre

export function writeBody({ position, normal, bones, weights, index }: Body): Uint8Array {
  const parts = [
    Uint32Array.of(position.length / 3, index.length),
    Int16Array.from(position, (v) => Math.round(v * FINE)),
    new Int16Array((position.length / 3) % 2), // keeps what follows lined up
    normal, bones, weights, index,
  ];
  const file = new Uint8Array(parts.reduce((n, part) => n + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    file.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), at);
    at += part.byteLength;
  }
  return file;
}

export function readBody(file: ArrayBuffer): Body {
  const [points, corners] = new Uint32Array(file, 0, 2);
  let at = 8;
  const position = Float32Array.from(new Int16Array(file, at, points * 3), (v) => v / FINE);
  at += (points * 3 + (points % 2)) * 2;
  const normal = new Int8Array(file, at, points * 4);
  const bones = new Uint8Array(file, (at += points * 4), points * 4);
  const weights = new Uint8Array(file, (at += points * 4), points * 4);
  const index = new Uint16Array(file, (at += points * 4), corners);
  return { position, normal, bones, weights, index };
}
