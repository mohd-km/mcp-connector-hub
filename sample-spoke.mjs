import { createInterface } from 'node:readline';

let calls = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  let result;
  if (method === 'initialize') {
    result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'sample-echo', version: '1.0.0' } };
  } else if (method === 'tools/list') {
    result = { tools: [{ name: 'echo', description: 'Echo a string with the session call count',
      inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } }] };
  } else if (method === 'tools/call' && params.name === 'echo' && typeof params.arguments?.text === 'string') {
    result = { content: [{ type: 'text', text: JSON.stringify({ text: params.arguments.text, calls: ++calls }) }] };
  }
  const reply = result ? { result } : { error: { code: -32602, message: 'Unsupported method or arguments' } };
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...reply }) + '\n');
}
