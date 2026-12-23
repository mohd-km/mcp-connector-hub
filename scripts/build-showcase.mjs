import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const source = new URL('../showcase/', import.meta.url);
const output = new URL('../.vercel/output/', import.meta.url);

const staticFiles = new URL('static/', output);

await mkdir(output, { recursive: true });
await rm(staticFiles, { recursive: true, force: true });
await cp(source, staticFiles, { recursive: true });
await writeFile(new URL('config.json', output), JSON.stringify({
  version: 3,
  routes: [
    { src: '/app/?$', dest: '/app/index.html' },
    { handle: 'filesystem' }
  ]
}, null, 2) + '\n');
