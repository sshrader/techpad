import { build } from 'esbuild';
const shared = { bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true, define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' }, logLevel: 'info' };
await build({ ...shared, entryPoints: ['src/launch.js'], outfile: 'dist/launch.js', globalName: 'TechPadLaunch', inject: ['src/shim.js'] });
// The vanity address search runs in its own web worker, so it never freezes the page.
await build({ ...shared, entryPoints: ['src/vanity-worker.js'], outfile: 'dist/vanity-worker.js', target: 'es2020' });
