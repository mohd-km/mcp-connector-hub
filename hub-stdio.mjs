#!/usr/bin/env node
/**
 * Lean hub-and-spoke MCP stdio gateway (JSON-RPC 2.0).
 * Exposes exactly three tools to any MCP-compatible agent:
 *   - hub_connectors: list registered spokes without loading their schemas
 *   - hub_tools: inspect one spoke's tools on demand
 *   - hub_call: invoke a tool on a chosen spoke
 */
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import { connectSpoke } from './stdio-spoke.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(
    'Usage: node hub-stdio.mjs\n\n'
    + 'Lean hub-and-spoke MCP stdio gateway (JSON-RPC 2.0 over stdin/stdout).\n'
    + 'Exposes three tools: hub_connectors, hub_tools, hub_call.\n\n'
    + 'Environment:\n'
    + '  HUB_CONFIG  Path to hub config JSON (defaults to hub.config.json or hub.config.example.json)'
  );
  process.exit(0);
}

const root = path.dirname(fileURLToPath(import.meta.url));
const cfgPath = process.env.HUB_CONFIG
  ? path.resolve(process.env.HUB_CONFIG)
  : fs.existsSync(path.join(root, 'hub.config.json'))
    ? path.join(root, 'hub.config.json')
    : path.join(root, 'hub.config.example.json');

const config = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const spokes = new Map(config.spokes.map(spoke => [spoke.id, spoke]));
const sessions = new Map();
const catalog = new Map(config.spokes.map(spoke => [spoke.id, spoke.tools ?? []]));
const cachePath = config.cacheFile ? path.resolve(path.dirname(cfgPath), config.cacheFile) : null;
if (cachePath) {
  try {
    const saved = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    for (const [id, tools] of Object.entries(saved)) {
      if (catalog.has(id) && Array.isArray(tools)) catalog.set(id, tools);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read MCP discovery cache:', error.message);
  }
}
function persistCatalog() {
  if (!cachePath) return;
  const temporary = cachePath + '.' + randomUUID();
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(temporary, JSON.stringify(Object.fromEntries(catalog)), { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, cachePath);
  } catch (error) { console.error('Could not save MCP discovery cache:', error.message); }
  finally { if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true }); }
}
const idleMs = config.idleMs ?? 60_000;
const timeoutMs = config.timeoutMs ?? 15_000;
for (const limit of [idleMs, timeoutMs]) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2_147_483_647) throw new Error('Invalid timeout');
}

async function callSpoke(spoke, args) {
  if (spoke.parked) throw new Error('Connector is parked');
  if (spoke.transport !== 'stdio' || !spoke.command) throw new Error('Configure a local stdio command');
  let session = sessions.get(spoke.id);
  if (!session || session.client.closed) {
    clearTimeout(session?.timer);
    const client = connectSpoke(spoke, path.dirname(cfgPath), timeoutMs);
    session = { client, calls: 0 };
    sessions.set(spoke.id, session);
    session.ready = client.ready.then(async () => {
      const tools = [];
      const cursors = new Set();
      let cursor;
      do {
        const page = await client.request('tools/list', cursor ? { cursor } : {});
        tools.push(...page.tools);
        cursor = page.nextCursor;
        if (cursors.has(cursor)) throw new Error('Repeated tool-list cursor');
        cursors.add(cursor);
      } while (cursor);
      catalog.set(spoke.id, tools);
      persistCatalog();
    }).catch(error => { client.close(); throw error; });
  }
  clearTimeout(session.timer);
  session.calls++;
  try {
    await session.ready;
    return await session.client.request('tools/call', { name: args.tool, arguments: args.arguments ?? {} });
  } finally {
    if (--session.calls === 0 && sessions.get(spoke.id) === session) {
      session.timer = setTimeout(() => {
        session.client.close();
        sessions.delete(spoke.id);
      }, idleMs);
      session.timer.unref();
    }
  }
}

const GATEWAY_TOOLS = [
  {
    name: 'hub_connectors',
    description: 'List all configured MCP spoke connectors with their status and tool counts.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'hub_tools',
    description: 'Return the available tools for one named spoke connector on demand.',
    inputSchema: {
      type: 'object',
      properties: { connector: { type: 'string', description: 'Spoke ID from hub_connectors' } },
      required: ['connector']
    }
  },
  {
    name: 'hub_call',
    description: 'Call a specific tool on a spoke connector with JSON arguments.',
    inputSchema: {
      type: 'object',
      properties: {
        connector: { type: 'string' },
        tool: { type: 'string' },
        arguments: { type: 'object' }
      },
      required: ['connector', 'tool']
    }
  }
];

function respond(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}

function respondError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('close', () => {
  for (const session of sessions.values()) session.client.close();
});
rl.on('line', async line => {
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch { return respondError(null, -32700, 'Invalid JSON'); }
  if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') return respondError(req?.id ?? null, -32600, 'Invalid request');
  const { id, method, params = {} } = req;

  if (id === undefined) return;
  if (method === 'ping') return respond(id, {});
  if (method === 'initialize') {
    return respond(id, {
      protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(params?.protocolVersion) ? params.protocolVersion : '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'mcp-connector-hub', version: '1.0.0' }
    });
  }
  if (method === 'tools/list') {
    return respond(id, { tools: GATEWAY_TOOLS });
  }
  if (method === 'tools/call') {
    const { name, arguments: args = {} } = params ?? {};
    if (!args || typeof args !== 'object') return respondError(id, -32602, 'Expected tool arguments');
    if (name === 'hub_connectors') {
      return respond(id, asText([...spokes.values()].map(spoke => ({
        id: spoke.id, name: spoke.name, description: spoke.description, transport: spoke.transport,
        status: spoke.parked ? 'parked' : sessions.has(spoke.id) && !sessions.get(spoke.id).client.closed ? 'loaded' : 'idle',
        toolCount: catalog.get(spoke.id).length
      }))));
    }
    if (!['hub_tools', 'hub_call'].includes(name)) return respondError(id, -32601, 'Unknown hub tool');
    const spoke = spokes.get(args.connector);
    if (!spoke) return respondError(id, -32602, 'Unknown connector');
    if (name === 'hub_tools') return respond(id, asText({ connector: spoke.id, tools: catalog.get(spoke.id) }));
    if (typeof args.tool !== 'string' || (args.arguments != null && (Array.isArray(args.arguments) || typeof args.arguments !== 'object'))) {
      return respondError(id, -32602, 'Expected a tool name and an argument object');
    }
    try { return respond(id, await callSpoke(spoke, args)); }
    catch (error) { return respond(id, { ...asText({ error: error.message }), isError: true }); }
  }
  respondError(id, -32601, 'Method not found');
});

function asText(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}
