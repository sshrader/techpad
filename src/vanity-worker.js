// Web worker: tries random ed25519 keys until the public key's base58 text starts with the wanted prefix.
// Instead of encoding every key, the prefix is turned into two numeric ranges (43 and 44 character addresses).
import { ed25519 } from '@noble/curves/ed25519';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
let stopped = false;

// Every way of capitalising the prefix (TECH, Tech, tECH ...), each as numeric ranges for 43 and 44 character addresses.
// The exact spelling is flagged, so the page can prefer it and settle for another capitalisation only if that is all it has.
function ranges(prefix) {
  const out = [];
  const variants = [''];
  const grow = (list, ch) => { const next = []; for (const v of list) for (const c of new Set([ch.toUpperCase(), ch.toLowerCase()])) next.push(v + c); return next; };
  let list = ['']; for (const ch of prefix) list = grow(list, ch);
  for (const v of list) {
    if ([...v].some((c) => ALPHABET.indexOf(c) < 0)) continue;
    let p = 0n; for (const ch of v) p = p * 58n + BigInt(ALPHABET.indexOf(ch));
    for (const len of [43, 44]) { const span = 58n ** BigInt(len - v.length); out.push([p * span, (p + 1n) * span, v === prefix]); }
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); // sorted, so a key can be looked up by binary search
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
      // The ranges are disjoint and sorted: find the last one starting at or below n.
      let lo = 0, hi = rs.length - 1, at = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (rs[mid][0] <= n) { at = mid; lo = mid + 1; } else hi = mid - 1; }
      if (at >= 0 && n < rs[at][1]) {
        if (rs[at][2]) { postMessage({ seed: Array.from(seed), tries, exact: true }); return; }
        postMessage({ seed: Array.from(seed), tries, exact: false }); tries = 0; // another capitalisation: keep looking for the exact one
      }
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
