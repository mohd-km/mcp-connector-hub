import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';

export function connectSpoke(spoke, base, timeoutMs) {
  const child = spawn(spoke.command, spoke.args ?? [], {
    cwd: resolve(base, spoke.cwd ?? '.'),
    env: { ...Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP',
      ...(spoke.envNames ?? [])].filter(name => process.env[name] !== undefined)
      .map(name => [name, process.env[name]])), ...spoke.env },
    stdio: ['pipe', 'pipe', 'inherit'], shell: false
  });
  const pending = new Map();
  let nextId = 0;
  let closed = false;
  function close(error = new Error('Spoke disconnected')) {
    if (closed) return;
    closed = true;
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
    child.stdin.destroy();
    child.kill('SIGKILL');
  }
  child.on('error', close);
  child.stdin.on('error', close);
  child.on('exit', () => close());
  createInterface({ input: child.stdout }).on('line', line => {
    let reply;
    try { reply = JSON.parse(line); } catch { return; }
    if (reply?.method && reply.id !== undefined) {
      const result = reply.method === 'ping' ? { result: {} } : {
        error: { code: -32601, message: 'Client method not supported' }
      };
      send({ id: reply.id, ...result });
      return;
    }
    const waiter = pending.get(reply?.id);
    if (!waiter) return;
    pending.delete(reply.id);
    if (reply.error) waiter.reject(new Error(reply.error.message));
    else waiter.resolve(reply.result);
  });
  function send(message) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }
  function request(method, params) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(new Error('Spoke disconnected'));
      const id = ++nextId;
      const timer = setTimeout(() => close(new Error('Spoke request timed out')), timeoutMs);
      pending.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value); },
        reject: error => { clearTimeout(timer); reject(error); }
      });
      send({ id, method, params });
    });
  }
  const ready = request('initialize', {
    protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'mcp-connector-hub', version: '1.0.0' }
  }).then(() => send({ method: 'notifications/initialized' }));
  return { request, ready, close, get closed() { return closed; } };
}
