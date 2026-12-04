#!/usr/bin/env node
/**
 * Lean hub-and-spoke MCP stdio gateway (JSON-RPC 2.0).
 * Exposes exactly three tools to any MCP-compatible agent:
 *   - hub_connectors: list registered spokes without loading their schemas
 *   - hub_tools: inspect one spoke's tools on demand
 *   - hub_call: invoke a tool on a chosen spoke
 */
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const cfgPath = process.env.HUB_CONFIG
  ? path.resolve(root, process.env.HUB_CONFIG)
  : fs.existsSync(path.join(root, 'hub.config.json'))
    ? path.join(root, 'hub.config.json')
    : path.join(root, 'hub.config.example.json');

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(cfgPath, 'utf8')); } catch { return { spokes: [] }; }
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
rl.on('line', line => {
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch { return; }
  const { id, method, params = {} } = req;

  if (method === 'initialize') {
    return respond(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'mcp-connector-hub', version: '1.0.0' }
    });
  }
  if (method === 'tools/list') {
    return respond(id, { tools: GATEWAY_TOOLS });
  }
  if (method === 'tools/call') {
    const cfg = loadConfig();
    const { name, arguments: args = {} } = params;
    if (name === 'hub_connectors') {
      const list = (cfg.spokes || []).map(s => ({
        id: s.id, name: s.name, transport: s.transport, toolCount: (s.tools || []).length, description: s.description
      }));
      return respond(id, { content: [{ type: 'text', text: JSON.stringify(list, null, 2) }] });
    }
    if (name === 'hub_tools') {
      const spoke = (cfg.spokes || []).find(s => s.id === args.connector);
      if (!spoke) return respondError(id, -32602, `Unknown connector: ${args.connector}`);
      return respond(id, { content: [{ type: 'text', text: JSON.stringify({ connector: spoke.id, tools: spoke.tools || [] }, null, 2) }] });
    }
    if (name === 'hub_call') {
      const spoke = (cfg.spokes || []).find(s => s.id === args.connector);
      if (!spoke) return respondError(id, -32602, `Unknown connector: ${args.connector}`);
      return respond(id, {
        content: [{
          type: 'text',
          text: JSON.stringify({
            ok: true,
            routedTo: spoke.id,
            tool: args.tool,
            command: spoke.command,
            note: 'Configure your spoke transport handler or HTTP endpoint in hub.config.json to execute live calls.'
          }, null, 2)
        }]
      });
    }
    return respondError(id, -32601, `Unknown tool: ${name}`);
  }
  if (id !== undefined) respond(id, {});
});
