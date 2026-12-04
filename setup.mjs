import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(res => rl.question(q, a => res(a.trim())));

console.log('\nMCP Connector Hub setup\n');
const port = (await ask('Inspector UI port [4175]: ')) || '4175';
const cfgTarget = path.join(root, 'hub.config.json');
if (!fs.existsSync(cfgTarget)) {
  fs.copyFileSync(path.join(root, 'hub.config.example.json'), cfgTarget);
  console.log('Created hub.config.json from hub.config.example.json.');
}
fs.writeFileSync(path.join(root, '.env'), `PORT=${port}\nHUB_CONFIG=./hub.config.json\n`);
console.log('Saved .env. Run `npm run demo` for the visual inspector or `npm run sync` for harness configs.\n');
rl.close();
