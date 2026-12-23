const HARNESSES = [
  { id: 'claude', name: 'Claude Code', on: true },
  { id: 'codex', name: 'Codex', on: true },
  { id: 'antigravity', name: 'Antigravity', on: true },
  { id: 'vscode', name: 'VS Code', on: false }
];

const SPOKES = [
  { id: 'github', name: 'GitHub', tools: ['list_repos', 'create_issue', 'get_pr', 'search_code', 'get_diff', 'list_commits', 'merge_pr', 'list_runs'], desc: 'Repos, PRs, issues, CI runs', on: true, state: 'cached', calls: 0 },
  { id: 'postgres', name: 'PostgreSQL', tools: ['query_readonly', 'list_tables', 'describe_table', 'explain_plan'], desc: 'SQL reads and schema inspection', on: true, state: 'cached', calls: 0 },
  { id: 'calendar', name: 'Calendar', tools: ['list_events', 'create_event', 'find_free_slots', 'update_event', 'delete_event'], desc: 'Schedule lookup and booking', on: true, state: 'cached', calls: 0 },
  { id: 'notion', name: 'Notion', tools: ['search_pages', 'read_page', 'append_block', 'query_database', 'update_row', 'create_page'], desc: 'Project trackers and docs', on: true, state: 'cached', calls: 0 },
  { id: 'browser', name: 'Browser Bridge', tools: ['open_tab', 'extract_text', 'fill_form', 'close_tab'], desc: 'Optional browser connector for Agent Browser Bridge', on: true, state: 'cached', calls: 0 },
  { id: 'linear', name: 'Linear', tools: ['list_issues', 'create_issue', 'update_status', 'list_cycles', 'add_comment'], desc: 'Sprint issues (parked connector)', on: false, state: 'parked', calls: 0 }
];

const TOKENS_PER_SCHEMA = 240;
const GATEWAY_TOKENS = 680;

const el = id => document.getElementById(id);

function spokeStateLabel(s) {
  if (!s.on) return 'parked';
  if (s.state === 'warm') return 'warm stdio';
  if (s.state === 'idle-stopped') return 'idle stopped';
  return 'cached (0 procs)';
}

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
      <div class="spoke-top"><span>${s.name}</span><span class="spoke-tag">${s.tools.length} tools · ${spokeStateLabel(s)}</span></div>
      <div class="spoke-desc">${s.desc}</div>
    </button>
  `).join('');
  el('spoke-grid').querySelectorAll('[data-sid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = SPOKES.find(x => x.id === btn.dataset.sid);
      if (s) {
        s.on = !s.on;
        s.state = s.on ? 'cached' : 'parked';
        s.calls = 0;
        renderTopology();
        renderSpokeSelect();
      }
    });
  });
}

function renderSpokeSelect() {
  const sel = el('rpc-spoke');
  const prev = sel.value;
  sel.innerHTML = SPOKES.map(s => `<option value="${s.id}">${s.name} (${s.on ? spokeStateLabel(s) : 'parked'})</option>`).join('');
  if (prev && SPOKES.some(s => s.id === prev)) sel.value = prev;
}

function runRpc(mode) {
  const sid = el('rpc-spoke').value;
  const spoke = SPOKES.find(s => s.id === sid) || SPOKES[0];
  const runningCount = SPOKES.filter(s => s.on && s.state === 'warm').length;

  if (mode === 'connectors') {
    el('rpc-meta').textContent = 'Simulated call: hub_connectors -> offline cached discovery (0 spoke processes started)';
    el('rpc-pre').textContent = JSON.stringify({
      simulated: true,
      jsonrpc: '2.0',
      lifecycleStage: 'offline_cached_discovery',
      runningStdioSpokes: runningCount,
      result: {
        connectors: SPOKES.map(s => ({
          id: s.id,
          name: s.name,
          tools: s.tools.length,
          state: spokeStateLabel(s)
        }))
      }
    }, null, 2);
  } else if (mode === 'tools') {
    el('rpc-meta').textContent = `Simulated call: hub_tools({ connector: "${spoke.id}" }) -> served from local schema cache (0 stdio spawn)`;
    el('rpc-pre').textContent = JSON.stringify({
      simulated: true,
      jsonrpc: '2.0',
      lifecycleStage: spoke.on ? 'offline_cached_schema_read' : 'parked_connector',
      stdioSpawned: false,
      result: {
        connector: spoke.id,
        state: spokeStateLabel(spoke),
        tools: spoke.on ? spoke.tools : [],
        note: spoke.on ? 'Schema served from cache; stdio child stays stopped until first real hub_call.' : 'Connector is parked in hub.config.json; enable it in Hub & Spokes to activate.'
      }
    }, null, 2);
  } else if (mode === 'idle') {
    const stopped = [];
    SPOKES.forEach(s => {
      if (s.on && s.state === 'warm') {
        s.state = 'idle-stopped';
        stopped.push(s.id);
      }
    });
    renderTopology();
    renderSpokeSelect();
    el('rpc-meta').textContent = stopped.length
      ? `Simulated idle reaper: stopped ${stopped.length} idle stdio spoke(s) cleanly after TTL`
      : 'Simulated idle reaper: 0 warm stdio spokes running (all spokes already cached or parked)';
    el('rpc-pre').textContent = JSON.stringify({
      simulated: true,
      jsonrpc: '2.0',
      lifecycleStage: 'idle_stop',
      stoppedSpokes: stopped,
      runningStdioSpokes: 0,
      note: 'Next real hub_call will lazily restart the needed stdio spoke on demand.'
    }, null, 2);
  } else {
    if (!spoke.on) {
      el('rpc-meta').textContent = `Simulated call: hub_call({ connector: "${spoke.id}" }) -> blocked cleanly (connector parked)`;
      el('rpc-pre').textContent = JSON.stringify({
        simulated: true,
        jsonrpc: '2.0',
        lifecycleStage: 'parked_connector_state',
        ok: false,
        spoke: spoke.id,
        error: 'Connector is parked in hub.config.json. Toggle it on in Hub & Spokes to test lazy stdio startup.'
      }, null, 2);
      return;
    }
    const wasWarm = spoke.state === 'warm';
    spoke.state = 'warm';
    spoke.calls += 1;
    renderTopology();
    renderSpokeSelect();
    const stage = wasWarm ? 'session_reuse' : 'lazy_spoke_startup';
    const latency = wasWarm ? 28 : 190;
    el('rpc-meta').textContent = wasWarm
      ? `Simulated call: hub_call -> reused warm stdio session for ${spoke.id} (${latency} ms)`
      : `Simulated call: hub_call -> lazy-started stdio child process for ${spoke.id} on first call (${latency} ms)`;
    el('rpc-pre').textContent = JSON.stringify({
      simulated: true,
      jsonrpc: '2.0',
      lifecycleStage: stage,
      result: {
        ok: true,
        routedVia: 'mcp-connector-hub',
        spoke: spoke.id,
        tool: spoke.tools[0],
        stdioSession: wasWarm ? 'reused_warm_child' : 'spawned_on_first_call',
        callsInSession: spoke.calls,
        latencyMs: latency,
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
el('btn-idle').addEventListener('click', () => runRpc('idle'));
el('cfg-harness').addEventListener('change', renderConfig);
el('cfg-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(el('cfg-pre').textContent); el('cfg-copy').textContent = 'Copied'; setTimeout(() => { el('cfg-copy').textContent = 'Copy config'; }, 1500); } catch {}
});

renderTopology();
renderSpokeSelect();
renderConfig();
