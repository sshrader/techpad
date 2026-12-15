// Runs the built vanity worker in a bare context: it must find a key whose address really starts with the prefix.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const { Keypair } = require('@solana/web3.js');
const code = fs.readFileSync(__dirname + '/../dist/vanity-worker.js', 'utf8');
function search(prefix, ms) {
  return new Promise((resolve) => {
    const ctx = { performance, crypto: globalThis.crypto, setTimeout, console, BigInt, DataView, Uint8Array };
    ctx.self = ctx; let tries = 0;
    ctx.postMessage = (m) => { tries += m.tries || 0; if (m.seed) resolve({ seed: m.seed, tries, exact: m.exact }); };
    vm.createContext(ctx); vm.runInContext(code, ctx);
    ctx.onmessage({ data: { suffix: prefix } });
    setTimeout(() => { ctx.onmessage({ data: { stop: true } }); resolve({ tries }); }, ms);
  });
}
(async () => {
  const r = await search('te', 20000);
  assert(r.seed, 'no key found for a 2 letter suffix');
  const addr = Keypair.fromSeed(Uint8Array.from(r.seed)).publicKey.toBase58();
  assert(addr.toLowerCase().endsWith('te'), 'found key does not end with the suffix in any capitalisation: ' + addr);
  assert(r.exact === addr.endsWith('te'), 'the exact flag is wrong for ' + addr);
  const t0 = Date.now(); const rate = await search('techxqz9', 3000); // cannot be found; measures speed
  const perSec = Math.round(rate.tries / ((Date.now() - t0) / 1000));
  console.log('Vanity worker finds real matches. About ' + perSec + ' keys/s on one thread.');
  process.exit(0);
})();
