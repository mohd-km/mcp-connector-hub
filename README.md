# MCP Connector Hub

An agent-agnostic, harness-agnostic lean hub-and-spoke Model Context Protocol (MCP) gateway that exposes any number of spoke connectors through three on-demand tools (`hub_connectors`, `hub_tools`, `hub_call`).

Instead of registering dozens of MCP servers inside every coding agent and burning thousands of context tokens on unused tool schemas, each harness connects to one lean gateway. Credentials and spoke definitions stay in one central config so Claude Code, Codex, Antigravity, and VS Code all share the same connectors automatically.

This standalone MIT-licensed edition is adapted from the private MCP gateway behind my [Digital Brain](https://brain.mohammed-km.in) setup, with private account keys and personal integrations removed so anyone can run it locally with zero package dependencies.

[Try the demo](https://mcp.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

![MCP Connector Hub preview](docs/screenshot-desktop.png)

## How it works

```mermaid
flowchart LR
  H1[Claude Code] --> G[Lean MCP Hub: 3 tools]
  H2[Codex] --> G
  H3[Antigravity] --> G
  H4[VS Code] --> G
  G -->|hub_tools / hub_call| S1[GitHub Spoke]
  G -->|hub_tools / hub_call| S2[PostgreSQL Spoke]
  G -->|hub_tools / hub_call| S3[Calendar / Slack / Custom Spokes]
```

## What is inside

- **3-Tool Lean Gateway (`hub-stdio.mjs`):** Standard JSON-RPC 2.0 MCP stdio server exposing only `hub_connectors`, `hub_tools`, and `hub_call` so agent context stays light regardless of how many spokes you add.
- **Cross-Harness Config Sync (`sync-harnesses.mjs`):** Generates the single-entry lean MCP config for Claude Code, Codex, Antigravity, and VS Code so you wire each harness once.
- **Interactive Inspector UI (`server.mjs` + `public/`):** Toggle harnesses and spoke servers, compare direct MCP vs. hub-and-spoke token usage, test live JSON-RPC discovery calls, and copy ready-to-paste harness configs.

## Run locally in 30 seconds

Zero build step and zero npm dependencies (Node 18+):

```bash
git clone https://github.com/mohd-km/mcp-connector-hub.git
cd mcp-connector-hub
npm run demo
```

Then open `http://127.0.0.1:4175` in your browser.

To generate `hub.config.json` and print the lean config snippets for your coding agents:

```bash
npm run setup
npm run sync
```

## License

MIT
