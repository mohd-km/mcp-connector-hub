import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

test('cached discovery, lazy startup, reuse, parked state and idle unload over stdio', { timeout: 8000 }, async t => {
  const dir = await mkdtemp(resolve('.hub-test-'));
  const config = resolve(dir, 'hub.json');
  await writeFile(config, JSON.stringify({ idleMs: 400, spokes: [
    { id: 'sample', transport: 'stdio', command: process.execPath, args: [resolve('sample-spoke.mjs')], tools: ['echo'] },
    { id: 'parked', parked: true, transport: 'stdio', command: process.execPath }
  ] }));
  const child = spawn(process.execPath, ['hub-stdio.mjs'], { env: { ...process.env, HUB_CONFIG: config } });
  t.after(async () => { child.stdin.end(); await once(child, 'close'); await rm(dir, { recursive: true, force: true }); });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function rpc(method, params) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    const reply = JSON.parse((await lines.next()).value);
    assert.equal(reply.id, id);
    return reply.result;
  }
  const call = (name, args) => rpc('tools/call', { name, arguments: args });
  const decode = result => JSON.parse(result.content[0].text);
  const echo = connector => call('hub_call', { connector, tool: 'echo', arguments: { text: 'hello' } });
  assert.ok((await rpc('initialize')).capabilities.tools);
  assert.deepEqual(decode(await call('hub_tools', { connector: 'sample' })).tools, ['echo']);
  assert.deepEqual(decode(await call('hub_connectors')).map(row => row.status), ['idle', 'parked']);
  assert.equal((await echo('parked')).isError, true);
  assert.deepEqual(decode(await echo('sample')), { text: 'hello', calls: 1 });
  assert.equal(decode(await echo('sample')).calls, 2);
  assert.equal(decode(await call('hub_tools', { connector: 'sample' })).tools[0].name, 'echo');
  await delay(550);
  assert.equal(decode(await call('hub_connectors'))[0].status, 'idle');
  assert.equal(decode(await echo('sample')).calls, 1);
});
