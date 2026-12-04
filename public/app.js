const HARNESSES = [
  { id: 'claude', name: 'Claude Code', on: true },
  { id: 'codex', name: 'Codex', on: true },
  { id: 'antigravity', name: 'Antigravity', on: true },
  { id: 'vscode', name: 'VS Code', on: false }
];

const SPOKES = [
  { id: 'github', name: 'GitHub', tools: ['list_repos', 'create_issue', 'get_pr', 'search_code', 'get_diff', 'list_commits', 'merge_pr', 'list_runs'], desc: 'Repos, PRs, issues, CI runs', on: true },
  { id: 'postgres', name: 'PostgreSQL', tools: ['query_readonly', 'list_tables', 'describe_table', 'explain_plan'], desc: 'SQL reads and schema inspection', on: true },
  { id: 'calendar', name: 'Calendar', tools: ['list_events', 'create_event', 'find_free_slots', 'update_event', 'delete_event'], desc: 'Schedule lookup and booking', on: true },
  { id: 'notion', name: 'Notion', tools: ['search_pages', 'read_page', 'append_block', 'query_database', 'update_row', 'create_page'], desc: 'Project trackers and docs', on: true },
  { id: 'slack', name: 'Slack', tools: ['list_channels', 'read_thread', 'post_message', 'search_messages', 'add_reaction'], desc: 'Channel reads and updates', on: true },
  { id: 'linear', name: 'Linear', tools: ['list_issues', 'create_issue', 'update_status', 'list_cycles', 'add_comment'], desc: 'Sprint issues and cycles', on: false }
];

const TOKENS_PER_SCHEMA = 240;
const GATEWAY_TOKENS = 680;

const el = id => document.getElementById(id);

function renderTopology() {
  const activeSpokes = SPOKES.filter(s => s.on);
  const totalTools = activeSpokes.reduce((acc, s) => acc + s.tools.length, 0);
  const directTokens = Math.max(GATEWAY_TOKENS, totalTools * TOKENS_PER_SCHEMA);
  const savedPct = Math.max(0, Math.round(((directTokens - GATEWAY_TOKENS) / directTokens) * 100));

  el('direct-tokens').textContent = directTokens.toLocaleString() + ' tok';
  el('direct-tools').textContent = totalTools + ' schemas loaded every turn';
  el('savings-pill').textContent = savedPct + '% context saved';
  el('bar-fill').style.width = savedPct + '%';

  el('harness-row').innerHTML = HARNESSES.map(h =>
    `<button type="button" class="hchip ${h.on ? 'is-on' : ''}" data-hid="${h.id}">${h.name} · 1 gateway</button>`
  ).join('');
  el('harness-row').querySelectorAll('[data-hid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const h = HARNESSES.find(x => x.id === btn.dataset.hid);
      if (h) { h.on = !h.on; renderTopology(); }
    });
  });

  el('spoke-grid').innerHTML = SPOKES.map(s => `
    <button type="button" class="spoke-card ${s.on ? 'is-on' : ''}" data-sid="${s.id}">
      <div class="spoke-top"><span>${s.name}</span><span class="spoke-tag">${s.tools.length} tools</span></div>
      <div class="spoke-desc">${s.desc}</div>
    </button>
  `).join('');
  el('spoke-grid').querySelectorAll('[data-sid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = SPOKES.find(x => x.id === btn.dataset.sid);
      if (s) { s.on = !s.on; renderTopology(); renderSpokeSelect(); }
    });
  });
}

function renderSpokeSelect() {
  const sel = el('rpc-spoke');
  const active = SPOKES.filter(s => s.on);
  sel.innerHTML = (active.length ? active : SPOKES).map(s => `<option value="${s.id}">${s.name} (${s.tools.length} tools)</option>`).join('');
}

function runRpc(mode) {
  const sid = el('rpc-spoke').value;
  const spoke = SPOKES.find(s => s.id === sid) || SPOKES[0];
  if (mode === 'connectors') {
    el('rpc-meta').textContent = 'POST tools/call -> hub_connectors (loads metadata only, 0 spoke schemas)';
    el('rpc-pre').textContent = JSON.stringify({
      jsonrpc: '2.0',
      result: {
        connectors: SPOKES.filter(s => s.on).map(s => ({ id: s.id, name: s.name, tools: s.tools.length, status: 'ready' }))
      }
    }, null, 2);
  } else if (mode === 'tools') {
    el('rpc-meta').textContent = `POST tools/call -> hub_tools({ connector: "${spoke.id}" }) (on-demand schema fetch)`;
    el('rpc-pre').textContent = JSON.stringify({
      jsonrpc: '2.0',
      result: { connector: spoke.id, loadedOnDemand: true, tools: spoke.tools }
    }, null, 2);
  } else {
    el('rpc-meta').textContent = `POST tools/call -> hub_call({ connector: "${spoke.id}", tool: "${spoke.tools[0]}" })`;
    el('rpc-pre').textContent = JSON.stringify({
      jsonrpc: '2.0',
      result: {
        ok: true,
        routedVia: 'mcp-connector-hub',
        spoke: spoke.id,
        tool: spoke.tools[0],
        latencyMs: 42,
        credentialScope: 'central-hub-env-only'
      }
    }, null, 2);
  }
}

function renderConfig() {
  const h = el('cfg-harness').value;
  if (h === 'codex') {
    el('cfg-pre').textContent = `# One lean gateway replaces all direct MCP servers\n[mcp_servers.mcp_hub]\ncommand = "node"\nargs = ["/path/to/mcp-connector-hub/hub-stdio.mjs"]`;
  } else {
    el('cfg-pre').textContent = JSON.stringify({
      mcpServers: {
        'mcp-hub': {
          command: 'node',
          args: ['/path/to/mcp-connector-hub/hub-stdio.mjs']
        }
      }
    }, null, 2);
  }
}

document.querySelectorAll('.htab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.htab').forEach(b => b.classList.toggle('is-on', b === btn));
    for (const id of ['topology', 'console', 'config']) {
      el('tab-' + id).hidden = btn.dataset.tab !== id;
    }
  });
});

el('btn-connectors').addEventListener('click', () => runRpc('connectors'));
el('btn-tools').addEventListener('click', () => runRpc('tools'));
el('btn-call').addEventListener('click', () => runRpc('call'));
el('cfg-harness').addEventListener('change', renderConfig);
el('cfg-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(el('cfg-pre').textContent); el('cfg-copy').textContent = 'Copied'; setTimeout(() => { el('cfg-copy').textContent = 'Copy config'; }, 1500); } catch {}
});

renderTopology();
renderSpokeSelect();
renderConfig();
