import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(root, 'hub-stdio.mjs');

const claudeOrAntigravity = {
  mcpServers: {
    'mcp-hub': { command: 'node', args: [entry] }
  }
};

const codexToml = `[mcp_servers.mcp_hub]\ncommand = "node"\nargs = ["${entry.replace(/\\/g, '/')}"]`;

console.log('\n=== Claude Code / Antigravity / VS Code (mcpServers JSON) ===\n');
console.log(JSON.stringify(claudeOrAntigravity, null, 2));
console.log('\n=== Codex (~/.codex/config.toml) ===\n');
console.log(codexToml + '\n');
