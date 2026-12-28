# MCP Connector Hub

A local stdio MCP gateway with three tools for discovering and calling registered stdio connectors. Discovery uses offline catalog entries. The first call starts a spoke, and subsequent calls share its session until idle unload.

[Try the inspector demo](https://mcp.mohammed-km.in)

![MCP Connector Hub preview](docs/screenshot-desktop.png)

## Run locally

Requires Node.js 22. The sample needs no keys or npm dependencies.

```sh
git clone https://github.com/mohd-km/mcp-connector-hub.git
cd mcp-connector-hub
npm test
node hub-stdio.mjs
```

Set your MCP client's server command to `node` with the path to `hub-stdio.mjs` as its argument. Connect, then call `hub_connectors({})`, `hub_tools({connector: "sample"})` and `hub_call({connector: "sample", tool: "echo", arguments: {text: "hello"}})`. The example echoes the text and counts calls to demonstrate session reuse. The test executes the full sequence over stdio.

## Configure spokes

Copy `hub.config.example.json` to `hub.config.json`, or set `HUB_CONFIG` to a config path. Set `id`, `transport: "stdio"`, `command`, `args` and optionally `cwd` relative to the config. `tools` seeds the offline catalog. The hub refreshes schemas during spoke startup and keeps them after the session unloads. Set `"cacheFile": "data/discovery.json"` at the top level to keep discoveries across hub restarts.

Set `"parked": true` to advertise a connector and its cached metadata while refusing execution. Set top-level `idleMs` or `timeoutMs` to override the 60-second idle and 15-second request limits. Spokes receive basic process variables and any explicitly named `envNames` or configured `env` values. Keep your config private if it contains credentials and only register commands you trust.

## Connecting with sibling tools

- An [Agent Intent Router](https://github.com/mohd-km/agent-intent-router) host can map work packet `route.tools[].id` values to local connector IDs. Call `hub_tools({connector})`, then call `hub_call({connector, tool, arguments})` with the authorized arguments.
- For [Agent Browser Bridge](https://github.com/mohd-km/agent-browser-bridge), add a spoke with `command: "node"`, `args: ["src/cli.js", "mcp"]`, `cwd: "../agent-browser-bridge"` and `env: { "BROWSER_MCP_ORIGINS": "https://example.org" }`. With connector ID `browser`, call `hub_call({connector: "browser", tool: "browser_read", arguments: {url: "https://example.org/"}})`.
- [Live Voice Assistant](https://github.com/mohd-km/live-voice-assistant) takes a host-managed `sessionEndpoint` in `new LiveVoiceSession({ sessionEndpoint: "/api/voice-session" })`. Register the hub as a stdio server in that host's voice tool backend. Route a permitted voice tool to `hub_call` on the server and return the tool result to the voice provider. Keep the spoke process and credentials server-side.
- Start the hub in the MCP-capable coding CLI that [Agent Engine](https://github.com/mohd-km/agent-engine) runs. Use `npm run sync` to see the generated MCP configurations, or manually set the client command to `node` and its argument to the path of `hub-stdio.mjs`. Launch work through `agent-mesh run "<request>"` with your configured CLI.

## Public showcase

The production showcase lives in `showcase/`. Serve that directory with any static server for local preview. The embedded simulation lives at `showcase/app/`. The standalone local inspector served by `npm run demo` still uses `public/`.

Run `npm test` and `npm run build:showcase` to prepare the static Vercel Build Output for the existing `mcp-showcase` project. The build copies only the showcase directory into the upload.

## License

MIT
