// TECH... coin addresses. A coin's address is a fresh keypair made in the browser, so a few web workers search for one whose
// address starts with TECH (about 11 million tries, minutes of background work). It starts when the Launch tab opens, so one
// is usually ready by the time the launch is built. If none is ready in time the launch uses an ordinary address.
import { Keypair } from '@solana/web3.js';
import { phase } from './common.js';

export const PREFIX = 'TECH';
const WAIT_MS = 45000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pool = { workers: [], tries: 0, started: 0, found: [] };

export function vanityAvailable() { return typeof Worker !== 'undefined'; }
export function vanityStatus() { return { running: pool.workers.length > 0, tries: pool.tries, ready: pool.found.length, seconds: pool.started ? (Date.now() - pool.started) / 1000 : 0 }; }

export function stopVanity() { pool.workers.forEach((w) => { try { w.postMessage({ stop: true }); w.terminate(); } catch (e) { /* already gone */ } }); pool.workers = []; }

export function startVanity() {
  if (!vanityAvailable() || pool.workers.length || pool.found.length) return;
  const mobile = typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent || '');
  const n = mobile ? 2 : Math.max(1, Math.min(8, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 1));
  pool.tries = 0; pool.started = Date.now();
  for (let i = 0; i < n; i++) {
    let w;
    try { w = new Worker('/vanity-worker.js'); } catch (e) { stopVanity(); return; }
    w.onmessage = (e) => {
      pool.tries += e.data.tries || 0;
      if (!e.data.seed) return;
      // Trust nothing from the worker: the address must really start with the prefix.
      const kp = Keypair.fromSeed(Uint8Array.from(e.data.seed));
      if (kp.publicKey.toBase58().startsWith(PREFIX)) { pool.found.push(kp); stopVanity(); }
    };
    w.onerror = () => { /* a worker that fails just stops contributing */ };
    w.postMessage({ prefix: PREFIX });
    pool.workers.push(w);
  }
}

// The coin's keypair: a TECH address if one can be had in time, otherwise an ordinary one.
export async function pickMint(want, step) {
  if (!want || !vanityAvailable()) return Keypair.generate();
  return phase(step, PREFIX + ' address', async (done) => {
    startVanity();
    const t0 = Date.now();
    while (!pool.found.length && pool.workers.length && Date.now() - t0 < WAIT_MS) await sleep(400);
    const kp = pool.found.shift();
    if (kp) { done('ok', kp.publicKey.toBase58()); return kp; }
    stopVanity();
    done('warn', 'Not ready in time, using a regular address');
    return Keypair.generate();
  });
}
