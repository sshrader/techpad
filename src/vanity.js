// ...tech coin addresses. A coin's address is a fresh keypair made in the browser, so a few web workers search for one whose
// address ends in "tech" (any capitalisation: about 700 thousand tries; exactly lowercase: about 11 million). The search starts
// when the Launch tab opens, so one is usually ready by the time the launch is built. If none is ready in time the launch
// uses an ordinary address. The end of an address is used rather than the front because the front is badly skewed (see the worker).
import { Keypair } from '@solana/web3.js';
import { phase } from './common.js';

export const SUFFIX = 'tech';
const WAIT_MS = 45000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pool = { workers: [], tries: 0, started: 0, exact: [], loose: [] };

export function vanityAvailable() { return typeof Worker !== 'undefined'; }
export function vanityStatus() { return { running: pool.workers.length > 0, tries: pool.tries, ready: pool.exact.length + pool.loose.length, exact: pool.exact.length > 0, seconds: pool.started ? (Date.now() - pool.started) / 1000 : 0 }; }

export function stopVanity() { pool.workers.forEach((w) => { try { w.postMessage({ stop: true }); w.terminate(); } catch (e) { /* already gone */ } }); pool.workers = []; }

export function startVanity() {
  if (!vanityAvailable() || pool.workers.length || pool.exact.length) return;
  const mobile = typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent || '');
  const n = mobile ? 2 : Math.max(1, Math.min(8, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 1));
  pool.tries = 0; pool.started = Date.now();
  for (let i = 0; i < n; i++) {
    let w;
    try { w = new Worker('/vanity-worker.js'); } catch (e) { stopVanity(); return; }
    w.onmessage = (e) => {
      pool.tries += e.data.tries || 0;
      if (!e.data.seed) return;
      // Trust nothing from the worker: the address must really end with the suffix.
      const kp = Keypair.fromSeed(Uint8Array.from(e.data.seed));
      const text = kp.publicKey.toBase58();
      if (text.endsWith(SUFFIX)) { pool.exact.push(kp); stopVanity(); }
      else if (text.toLowerCase().endsWith(SUFFIX) && pool.loose.length < 3) pool.loose.push(kp);
    };
    w.onerror = () => { /* a worker that fails just stops contributing */ };
    w.postMessage({ suffix: SUFFIX });
    pool.workers.push(w);
  }
}

// The coin's keypair: a lowercase ...tech address if there is one, else the same letters in another capitalisation (these turn up
// about 16 times faster), else an ordinary address if nothing is found in time.
export async function pickMint(want, step) {
  if (!want || !vanityAvailable()) return Keypair.generate();
  return phase(step, '...' + SUFFIX + ' address', async (done) => {
    startVanity();
    const t0 = Date.now();
    while (!pool.exact.length && !pool.loose.length && pool.workers.length && Date.now() - t0 < WAIT_MS) await sleep(400);
    const kp = pool.exact.shift() || pool.loose.shift();
    if (kp) { stopVanity(); done('ok', kp.publicKey.toBase58()); return kp; }
    stopVanity();
    done('warn', 'Not ready in time, using a regular address');
    return Keypair.generate();
  });
}
