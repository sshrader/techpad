// Web worker: tries random ed25519 keys until the public key's base58 text starts with the wanted prefix.
// Instead of encoding every key, the prefix is turned into two numeric ranges (43 and 44 character addresses).
import { ed25519 } from '@noble/curves/ed25519';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
let stopped = false;

function ranges(prefix) {
  let p = 0n;
  for (const ch of prefix) p = p * 58n + BigInt(ALPHABET.indexOf(ch));
  return [43, 44].map((len) => { const span = 58n ** BigInt(len - prefix.length); return [p * span, (p + 1n) * span]; });
}
const toBig = (b) => { const v = new DataView(b.buffer, b.byteOffset, 32); return (v.getBigUint64(0) << 192n) | (v.getBigUint64(8) << 128n) | (v.getBigUint64(16) << 64n) | v.getBigUint64(24); };

function run(prefix) {
  const rs = ranges(prefix), seed = new Uint8Array(32);
  let tries = 0;
  (function loop() {
    if (stopped) return;
    const end = performance.now() + 150;
    while (performance.now() < end) {
      crypto.getRandomValues(seed);
      const n = toBig(ed25519.getPublicKey(seed));
      tries++;
      if ((n >= rs[0][0] && n < rs[0][1]) || (n >= rs[1][0] && n < rs[1][1])) { postMessage({ seed: Array.from(seed), tries }); return; }
    }
    postMessage({ tries }); tries = 0;
    setTimeout(loop, 0);
  })();
}
self.onmessage = (e) => {
  if (e.data && e.data.stop) { stopped = true; return; }
  const prefix = String(e.data && e.data.prefix || '');
  if (!prefix || [...prefix].some((c) => ALPHABET.indexOf(c) < 0)) return;
  stopped = false; run(prefix);
};
