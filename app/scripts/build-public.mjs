import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });

process.env.VITE_GEOCLICK_PUBLIC = '1';
run('scripts/prepare-assets.mjs');
const { build } = await import('vite');
await build();
rmSync('build-public/_redirects', { force: true });
run('scripts/check-build-assets.mjs', 'build-public');
run('scripts/copy-maplibre-worker.mjs', 'build-public');
