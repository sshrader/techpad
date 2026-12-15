// Web worker: tries random ed25519 keys until the public key's base58 text ENDS with the wanted suffix, in any capitalisation.
// The last four base58 characters of an address are just (key as a number) mod 58^4, so no encoding is needed per key.
// (The front of an address is a poor place for a vanity word: an address that is 44 characters long cannot begin with any
// letter after J, so a word starting with T or t can only appear on the 6% of addresses that are 43 characters.)
import { ed25519 } from '@noble/curves/ed25519';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
let stopped = false;

// Every capitalisation of the suffix as a number mod 58^len, mapped to whether it is the exact spelling.
function targets(suffix) {
  let list = ['']; for (const ch of suffix) { const next = []; for (const v of list) for (const c of new Set([ch.toLowerCase(), ch.toUpperCase()])) next.push(v + c); list = next; }
  const map = new Map();
  for (const v of list) {
    if ([...v].some((c) => ALPHABET.indexOf(c) < 0)) continue;
    let p = 0n; for (const ch of v) p = p * 58n + BigInt(ALPHABET.indexOf(ch));
    map.set(p, v === suffix);
  }
  return map;
}
const toBig = (b) => { const v = new DataView(b.buffer, b.byteOffset, 32); return (v.getBigUint64(0) << 192n) | (v.getBigUint64(8) << 128n) | (v.getBigUint64(16) << 64n) | v.getBigUint64(24); };

function run(suffix) {
  const want = targets(suffix), mod = 58n ** BigInt(suffix.length), seed = new Uint8Array(32);
  let tries = 0;
  (function loop() {
    if (stopped) return;
    const end = performance.now() + 150;
    while (performance.now() < end) {
      crypto.getRandomValues(seed);
      const exact = want.get(toBig(ed25519.getPublicKey(seed)) % mod);
      tries++;
      if (exact === undefined) continue;
      if (exact) { postMessage({ seed: Array.from(seed), tries, exact: true }); return; }
      postMessage({ seed: Array.from(seed), tries, exact: false }); tries = 0; // another capitalisation: keep looking for the exact one
    }
    postMessage({ tries }); tries = 0;
    setTimeout(loop, 0);
  })();
}
self.onmessage = (e) => {
  if (e.data && e.data.stop) { stopped = true; return; }
  const suffix = String(e.data && e.data.suffix || '');
  if (!suffix || [...suffix].some((c) => ALPHABET.indexOf(c) < 0)) return;
  stopped = false; run(suffix);
};
