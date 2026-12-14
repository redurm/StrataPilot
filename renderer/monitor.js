'use strict';

/*
 * The Monitor panel (#12, step 7): the server list, the health dot, and the metric
 * cards that stream from it.

 * The card tables (MON_CARDS, MON_STATES) stay in app.js on purpose: they are built
 * with i18nKey() while app.js loads, and a moved script that calls into app.js at
 * load time is a dead window (step 2). The cards here read them at call time.

 * Loaded before app.js; nothing here runs at load time.
 */

function renderMonitorServers() {
  if (!els.monServers) return;
  const urls = monitorServerUrls();
  const signature = `${urls.join('|')}#${monitor.baseUrl || ''}`;
  if (signature === monitor.serversSignature) return;
  monitor.serversSignature = signature;
  els.monServers.textContent = '';

  const follow = el('button', `mon-server${monitor.baseUrl ? '' : ' active'}`, tr('active tab'));
  follow.title = tr("follow the active tab's server ({url})", { url: strataBaseUrl() });
  follow.dataset.url = '';
  follow.addEventListener('click', () => {
    monitor.baseUrl = '';
    monitor.serversSignature = null;
    renderMonitorServers();
    pollMonitor();
  });
  els.monServers.appendChild(follow);

  for (const url of urls) {
    const pill = el('button', `mon-server${monitor.baseUrl && serverKey(monitor.baseUrl) === serverKey(url) ? ' active' : ''}`, serverLabel(url));
    pill.title = url;
    pill.dataset.url = url;
    const dot = el('span', 'mon-dot unknown');
    dot.title = tr('health unknown');
    pill.appendChild(dot);
    pill.addEventListener('click', () => {
      monitor.baseUrl = url;
      monitor.serversSignature = null;
      renderMonitorServers();
      pollMonitor();
    });
    if (serverKey(url) !== serverKey(strataBaseUrl())) {
      const remove = el('span', 'mon-server-x', '×');
      remove.title = tr('stop watching {url} (removes it from Settings)', { url });
      remove.addEventListener('click', async (event) => {
        event.stopPropagation();
        const kept = (Array.isArray(state.settings.strataUrls) ? state.settings.strataUrls : []).filter((entry) => serverKey(entry) !== serverKey(url));
        const merged = await api.settingsSet({ strataUrls: kept });
        state.settings = merged || { ...state.settings, strataUrls: kept };
        if (monitor.baseUrl && serverKey(monitor.baseUrl) === serverKey(url)) monitor.baseUrl = '';
        monitor.serversSignature = null;
        renderMonitorServers();
        pollMonitor();
      });
      pill.appendChild(remove);
    }
    els.monServers.appendChild(pill);
    applyHealthDot(pill, url);
  }

  const add = el('button', 'mon-server mon-server-add', tr('+ add server'));
  add.title = tr('watch another Strata address (saved in Settings)');
  add.addEventListener('click', async () => {
    const answer = await openModal({ kind: 'input', title: tr('Add a Strata server'), message: tr('Base address, e.g. http://127.0.0.1:8082/v1'), placeholder: 'http://127.0.0.1:8082/v1', okLabel: tr('Watch it') });
    if (!answer || answer.cancelled || !String(answer.value || '').trim()) return;
    const url = String(answer.value).trim();
    const current = Array.isArray(state.settings.strataUrls) ? state.settings.strataUrls : [];
    const merged = await api.settingsSet({ strataUrls: [...new Set([...current, url])] });
    state.settings = merged || { ...state.settings, strataUrls: [...current, url] };
    monitor.baseUrl = url;
    monitor.serversSignature = null;
    renderMonitorServers();
    pollMonitor();
    toast(tr('watching {url}', { url }), 'info', 3000);
  });
  els.monServers.appendChild(add);
}

function applyHealthDot(pill, url) {
  const dot = pill.querySelector('.mon-dot');
  if (!dot) return;
  const health = monitor.health.get(serverKey(url));
  if (!health) {
    dot.className = 'mon-dot unknown';
    dot.title = tr('health not checked yet');
    return;
  }
  if (health.ok) {
    dot.className = 'mon-dot ok';
    dot.title = tr('reachable in {ms}ms', { ms: health.ms });
  } else {
    dot.className = 'mon-dot bad';
    dot.title = health.error ? tr(health.error) : tr('not reachable');
  }
}

function renderMonitor(data) {
  const live = data.live || {};
  const hw = data.hardware || {};
  const st = data.hardware_static || {};
  const eng = data.engine || {};
  const history = data.history || {};
  const requests = data.requests || [];
  const last = requests[0];

  // model state
  const on = live.queued > 0 ? 'queued' : live.state;
  for (const badge of els.monBadges.children) {
    badge.classList.toggle('on', badge.dataset.s === on || badge.dataset.s === live.state);
  }
  let label = tr('Waiting for a request');
  let detail = '';
  let pct = 0;
  if (live.state === 'reading') {
    label = tr('Reading prompt');
    if (live.prompt_total) {
      pct = (100 * live.prompt_read) / live.prompt_total;
      detail = tr('{read} / {total} tokens · {pct}%', { read: nfmt(live.prompt_read), total: nfmt(live.prompt_total), pct: nfmt(pct) });
    } else {
      detail = tr('{n} tokens', { n: nfmt(live.prompt_tokens) });
    }
  } else if (live.state === 'generating') {
    label = live.phase ? tr(live.phase[0].toUpperCase() + live.phase.slice(1)) : tr('Generating');
    pct = live.max_tokens ? Math.min(100, (100 * live.generated) / live.max_tokens) : 0;
    detail = tr('{n} tokens · {rate} tok/s', { n: nfmt(live.generated), rate: nfmt(live.tok_s, 1) });
  } else if (last) {
    detail = tr('last: {n} tokens{at}', { n: nfmt(last.output_tokens), at: last.decode_tok_s ? tr(' at {rate} tok/s', { rate: nfmt(last.decode_tok_s, 1) }) : '' });
  }
  els.monStateLabel.textContent = live.queued > 0 ? tr('{label} · {n} queued', { label, n: live.queued }) : label;
  els.monStateDetail.textContent = detail;
  els.monStateBar.style.width = `${pct}%`;
  els.monStateBar.classList.toggle('info', live.state === 'reading');

  // metric cards
  const speed = live.state === 'generating' ? live.tok_s : last ? last.decode_tok_s : null;
  setMetric('speed', speed == null ? null : nfmt(speed, 1), 't/s', live.state === 'generating' ? tr('Decode now') : last ? tr('Decode last request') : tr('Decode'));
  const prefill =
    live.state !== 'idle' ? live.prefill_tok_s_mean : last && last.prompt_ms > 0 ? Math.max(0, last.prompt_tokens - (last.reused || 0)) / (last.prompt_ms / 1000) : null;
  setMetric('prefill', prefill == null ? null : nfmt(prefill), 't/s', live.state === 'reading' ? tr('Prefill now') : live.state === 'generating' ? tr('Prefill this request') : last ? tr('Prefill last request') : tr('Prefill'));
  drawSpark('sp-speed', history.tok_s);
  drawSpark('sp-prefill', history.prefill_tok_s_mean);

  const gpus = hw.gpus || [];
  const multi = gpus.length > 1;
  const perGpu = (fn) => gpus.map((g) => `${tr('GPU')} ${g.index} ${fn(g)}`).join(' · ');
  setMetric('gpu', hw.gpu_util == null ? null : nfmt(hw.gpu_util), '%', multi ? perGpu((g) => (g.util == null ? '–' : `${nfmt(g.util)}%`)) : st.gpu_name || (st.gpu_note ? tr('not available') : ''));
  drawSpark('sp-gpu', history.gpu_util, 100);
  setMetric(
    'vram',
    hw.gpu_mem_used == null ? null : gb(hw.gpu_mem_used),
    hw.gpu_mem_total ? `/ ${gb(hw.gpu_mem_total, 0)} GB` : 'GB',
    multi ? perGpu((g) => (g.mem_used == null ? '–' : `${gb(g.mem_used)} GB`)) : eng.expert_slots ? tr('{n} experts cached', { n: nfmt(eng.expert_slots) }) : st.gpu_note ? tr('not available on Windows AMD yet') : '',
  );
  drawSpark('sp-vram', history.gpu_mem_used, hw.gpu_mem_total);
  setMetric('temp', hw.gpu_temp == null ? null : nfmt(hw.gpu_temp), '°C', multi ? perGpu((g) => (g.temp == null ? '–' : `${nfmt(g.temp)}°`)) : '');
  drawSpark('sp-temp', history.gpu_temp, 90);
  setMetric('power', hw.gpu_power == null ? null : nfmt(hw.gpu_power), 'W', hw.gpu_power_limit ? tr('of {n} W limit', { n: nfmt(hw.gpu_power_limit) }) : '');
  drawSpark('sp-power', history.gpu_power, hw.gpu_power_limit);
  const gen = hw.gpu_pcie_gen_max || hw.gpu_pcie_gen;
  setMetric(
    'pcie',
    gen ? `Gen${gen}` : null,
    hw.gpu_pcie_width ? `x${hw.gpu_pcie_width}` : '',
    hw.gpu_pcie_rx_mb == null
      ? ''
      : `${tr('to GPU')} ${nfmt(hw.gpu_pcie_rx_mb, hw.gpu_pcie_rx_mb < 10 ? 1 : 0)} MB/s` + (hw.gpu_pcie_gen && gen && hw.gpu_pcie_gen < gen ? ` · ${tr('idle')} Gen${hw.gpu_pcie_gen}` : ''),
  );
  drawSpark('sp-pcie', history.gpu_pcie_rx_mb);
  setMetric('cpu', hw.cpu == null ? null : nfmt(hw.cpu), '%', st.threads ? `${st.cores ? `${st.cores} ${tr('cores')} · ` : ''}${st.threads} ${tr('threads')}` : '');
  drawSpark('sp-cpu', history.cpu, 100);
  if (hw.disk_read_mb == null) {
    setMetric('disk', null, '', st.psutil ? '' : tr('needs psutil'));
  } else {
    const big = hw.disk_read_mb >= 1000;
    setMetric(
      'disk',
      big ? nfmt(hw.disk_read_mb / 1024, 2) : nfmt(hw.disk_read_mb, hw.disk_read_mb < 10 ? 1 : 0),
      big ? 'GB/s' : 'MB/s',
      hw.disk_write_mb == null ? '' : `${tr('write')} ${nfmt(hw.disk_write_mb, 1)} MB/s`,
    );
  }
  drawSpark('sp-disk', history.disk_read_mb);

  // context fill: three arcs on the ring, and the same three in words underneath
  renderContext(live, eng, last, on);

  const cacheBytes = (eng.expert_cache_mib || 0) * 1048576;
  els.monSlotsText.textContent = eng.expert_slots ? `${nfmt(eng.expert_slots)} · ${gb(cacheBytes)} GB` : '–';
  els.monSlotsBar.style.width = hw.gpu_mem_total ? `${Math.min(100, (100 * cacheBytes) / hw.gpu_mem_total)}%` : '0%';
  els.monRamText.textContent = hw.ram_total ? `${gb(hw.ram_used)} / ${gb(hw.ram_total, 0)} GB` : '–';
  els.monRamBar.style.width = hw.ram_total ? `${Math.min(100, (100 * hw.ram_used) / hw.ram_total)}%` : '0%';
  els.monTempText.textContent = hw.gpu_temp == null ? '–' : `${nfmt(hw.gpu_temp)} °C`;
  els.monTempBar.style.width = hw.gpu_temp == null ? '0%' : `${Math.min(100, hw.gpu_temp)}%`;
  els.monEngineText.textContent = `${eng.model || '?'} · ctx ${ctxfmt(eng.max_context)} · kv ${eng.kv || '?'}${eng.version ? ` · ${eng.version}` : ''}`;

  // recent requests
  if (!requests.length) {
    els.monReqBody.innerHTML = `<tr><td colspan="9" class="muted">${tr('No requests yet')}</td></tr>`;
  } else {
    const badge = {
      stop: ['ok', tr('Done')],
      length: ['warn', tr('Max tokens')],
      cancel: ['warn', tr('Stopped')],
      disconnect: ['warn', tr('Closed')],
      error: ['error', tr('Error')],
    };
    const MON_MAX_ROWS = 150;
    const shown = monitor.showAll ? requests.slice(0, MON_MAX_ROWS) : requests.slice(0, 12);
    els.monReqBody.innerHTML = shown
      .map((r) => {
        const [cls, text] = badge[r.finish] || ['', r.finish || '–'];
        const time = new Date(r.time * 1000).toLocaleTimeString(i18nInfo.lang === 'en' ? [] : i18nInfo.lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const hit =
          r.hit_rate == null
            ? '–'
            : `${(r.hit_rate * 100).toFixed(1)}%` +
              (r.pcie_share
                ? ` <span class="muted" title="${tr('routed experts the GPU read over PCIe (--pcie-frac) or another GPU computed')}">+${(r.pcie_share * 100).toFixed(1)}%P</span>`
                : '');
        const fresh = r.prompt_tokens == null ? null : Math.max(0, r.prompt_tokens - (r.reused || 0));
        const prefillRate = fresh > 0 && r.prompt_ms > 0 ? fresh / (r.prompt_ms / 1000) : null;
        return `<tr><td>${window.escapeHtml(time)}</td><td><span class="req-badge ${cls}">${window.escapeHtml(text)}</span></td><td class="num">${nfmt(r.prompt_tokens)}</td><td class="num">${nfmt(r.reused)}</td><td class="num">${nfmt(r.output_tokens)}</td><td class="num">${nfmt(prefillRate)}</td><td class="num">${nfmt(r.decode_tok_s, 1)}</td><td class="num">${hit}</td><td class="num">${nfmt(r.duration_s, 1)} s</td></tr>`;
      })
      .join('');
    if (monitor.showAll && requests.length > shown.length) {
      els.monReqBody.insertAdjacentHTML(
        'beforeend',
        `<tr><td colspan="9" class="muted">${tr('newest {shown} of {total} shown (the rest are hidden to keep the UI light)', { shown: shown.length, total: requests.length })}</td></tr>`,
      );
    }
  }
  const kept = data.requests_kept == null ? requests.length : data.requests_kept;
  els.monReqAll.hidden = kept <= 12;
  els.monReqAll.textContent = monitor.showAll ? tr('Show fewer') : tr('Show all ({n})', { n: kept });
  els.monReqBody.closest('.req-wrap').classList.toggle('all', monitor.showAll);
  els.monTotals.textContent = monitorTotalsLine(data.totals);
  renderConversationCache(data.conversation_cache);
}

/**
 * The context window split into what the engine already had cached, what is being read now, the
 * answer so far and the room left - the same four parts the Strata web monitor draws.
 *
 * While a request runs the live row wins: `reused` is the prefix the engine resumed from and
 * `prompt_read` counts that reused part as well, so `read` is the rest. Idle, the last request's
 * prompt and answer stand in for the window - but only while that request's engine generation is
 * still the one running, because after a restart the cache is gone and calling it "cached" would be
 * a claim the server cannot back.
 *
 * A request bigger than the window scales the parts down rather than overflowing the ring; `scale`
 * carries that factor so the arcs and the printed numbers stay in step.
 */
function contextParts(live, eng, last, on) {
  const ctx = eng.max_context || 0;
  let cached = 0;
  let read = 0;
  let answer = 0;
  if (live.state === 'reading' || live.state === 'generating') {
    const prompt = live.prompt_tokens || 0;
    cached = Math.min(live.reused || 0, prompt);
    read = live.state === 'generating'
      ? prompt - cached
      : Math.min(Math.max(0, (live.prompt_read || 0) - cached), prompt - cached);
    answer = live.state === 'generating' ? Math.max(0, live.generated || 0) : 0;
  } else if (live.state === 'idle' && last && !(eng.gen != null && last.gen != null && last.gen !== eng.gen)) {
    cached = (last.prompt_tokens || 0) + (last.output_tokens || 0);
  }
  const used = cached + read + answer;
  return {
    ctx,
    cached,
    read,
    answer,
    used,
    free: Math.max(0, ctx - used),
    scale: ctx > 0 && used > ctx ? ctx / used : 1,
    pct: ctx ? Math.round(Math.min(1, used / ctx) * 100) : null,
    now: on === 'reading' ? 'read' : on === 'generating' ? 'answer' : null,
    queued: on === 'queued',
  };
}

function renderContext(live, eng, last, on) {
  const parts = contextParts(live, eng, last, on);
  // three arcs placed end to end on one circle with a negative dash offset. Inline style, NOT
  // setAttribute: `.ring-seg { stroke-dasharray: 0 235.6 }` in the stylesheet is a real declaration
  // and beats a presentation attribute, which is what once left this ring as a single round dot.
  const arcs = [
    ['cached', els.monCtxCached],
    ['read', els.monCtxRead],
    ['answer', els.monCtxAnswer],
  ];
  let at = 0;
  for (const [key, node] of arcs) {
    const len = parts.ctx ? (RING_C * parts[key] * parts.scale) / parts.ctx : 0;
    node.style.strokeDasharray = `${len.toFixed(1)} ${RING_C.toFixed(1)}`;
    node.style.strokeDashoffset = `${(-at).toFixed(1)}`;
    node.style.opacity = len >= 1 ? '1' : '0'; // a hairline of colour is noise, not data
    at += len;
  }
  // the tone sits on the number, not on the arcs: turning all three amber to say "nearly full"
  // would erase the very split the segments exist to show
  els.monCtxPct.textContent = parts.pct == null ? '–' : `${parts.pct}%`;
  els.monCtxPct.classList.toggle('warn', parts.pct != null && parts.pct >= 75 && parts.pct < 90);
  els.monCtxPct.classList.toggle('crit', parts.pct != null && parts.pct >= 90);
  els.monCtxSub.textContent = parts.ctx ? `${kfmt(parts.used)} / ${ctxfmt(parts.ctx)}` : '–';
  const legs = [
    ['cached', els.monCtxLegCached, els.monCtxRowCached],
    ['read', els.monCtxLegRead, els.monCtxRowRead],
    ['answer', els.monCtxLegAnswer, els.monCtxRowAnswer],
    ['free', els.monCtxLegFree, els.monCtxRowFree],
  ];
  for (const [key, value, row] of legs) {
    value.textContent = parts.ctx ? kfmt(parts[key]) : '–';
    row.classList.toggle('is-now', parts.now === key);
  }
  els.monCtxNote.hidden = !parts.queued;
}

/**
 * The conversation cache card. It hides itself when the server does not report one: an older Strata
 * has no `conversation_cache` in /metrics, and an empty card reads as a broken one.
 */
function renderConversationCache(cache) {
  if (!cache) {
    els.monCcCard.hidden = true;
    syncExtraVisibility();
    return;
  }
  els.monCcCard.hidden = false;
  const width = (a, b) => (b ? `${Math.min(100, (100 * a) / b)}%` : '0%');
  els.monCcBars.hidden = !cache.enabled;
  if (cache.enabled) {
    els.monCcSlotsText.textContent = `${nfmt(cache.parked)} / ${nfmt(cache.slots)}`;
    els.monCcSlotsBar.style.width = width(cache.parked, cache.slots);
    const budget = (cache.budget_mib || 0) * 1048576;
    els.monCcMemText.textContent = `${gb(cache.bytes)} / ${gb(budget)} GB`;
    els.monCcMemBar.style.width = width(cache.bytes, budget);
  }
  els.monCcSum.textContent = cache.requests
    ? tr('{reused} of {total} requests reused part of their prompt', { reused: nfmt(cache.requests_reused), total: nfmt(cache.requests) })
    : '';
  const rows = [
    [
      tr('Last request'),
      cache.last_prompt != null
        ? tr('{reused} of {total} prompt tokens reused', { reused: nfmt(cache.last_reused || 0), total: nfmt(cache.last_prompt) })
        : null,
    ],
    [
      tr('Reused since start'),
      cache.requests
        ? tr('{tokens} tokens ({pct}% of all prompt tokens)', {
          tokens: nfmt(cache.reused_tokens),
          pct: nfmt((100 * (cache.reused_tokens || 0)) / (cache.prompt_tokens || 1)),
        })
        : null,
    ],
    [
      tr('Parked / restored'),
      cache.enabled
        ? tr('{parked} parked / {restored} restored', { parked: nfmt(cache.parks), restored: nfmt(cache.restores) }) +
          (cache.evictions ? tr(' · {n} evicted', { n: nfmt(cache.evictions) }) : '')
        : null,
    ],
  ];
  els.monCcFacts.innerHTML = rows
    .filter((row) => row[1])
    .map(([key, value]) => `<dt>${window.escapeHtml(key)}</dt><dd>${window.escapeHtml(value)}</dd>`)
    .join('');
  els.monCcNote.textContent = cache.enabled
    ? tr('A request that continues a parked conversation gets its state back instead of reading it again; when the slots or the memory fill up, the oldest one goes.')
    : tr('The engine still keeps the last conversation, so a follow-up reads only what is new. Parking several conversations needs a conversation-cache memory budget in the Strata run config.');
  syncExtraVisibility();
}

/**
 * The MCP servers Strata can call. `GET /mcp` is a 404 before Strata grew it, and a server with
 * nothing configured is not a card worth the space, so both hide the card. The state labels come from
 * MCP_STATES in app.js, which is why this file only reads them at call time.
 */
function renderMcp(info) {
  const servers = (info && Array.isArray(info.servers) && info.servers) || [];
  if (!servers.length) {
    els.monMcpCard.hidden = true;
    els.monMcpList.textContent = '';
    els.monMcpSum.textContent = '';
    syncExtraVisibility();
    return;
  }
  els.monMcpCard.hidden = false;
  const ready = servers.filter((server) => server.status === 'ready' || server.status === 'stopped');
  els.monMcpSum.textContent = tr('{tools} tools · {ready} of {total} servers connected', {
    tools: nfmt(info.tools || 0),
    ready: nfmt(ready.length),
    total: nfmt(servers.length),
  });
  els.monMcpList.innerHTML = servers
    .map((server) => {
      const state = MCP_STATES[server.status];
      const level = state ? state[0] : '';
      const label = state ? state[1] : server.status ? String(server.status) : tr('Unknown');
      const tools = server.tools || [];
      const meta = [server.transport, tools.length ? tr('{n} tools', { n: nfmt(tools.length) }) : null].filter(Boolean).join(' · ');
      const named = server.info && server.info.name ? ` · ${server.info.name}${server.info.version ? ` ${server.info.version}` : ''}` : '';
      const chips = tools
        .map((tool) => `<span class="mcp-tool" title="${window.escapeHtml(tool.description || '')}">${window.escapeHtml(tool.name || '')}</span>`)
        .join('');
      return `<div class="mcp-server">
  <div class="mcp-server-head">
    <span class="st-badge${level ? ' on' : ''}" data-s="${window.escapeHtml(level)}">${window.escapeHtml(tr(label))}</span>
    <span class="mcp-server-name">${window.escapeHtml(server.name || '?')}</span>
    <span class="mcp-server-meta">${window.escapeHtml(meta + named)}</span>
  </div>
  ${server.error ? `<div class="mcp-error">${window.escapeHtml(server.error)}</div>` : ''}
  ${chips ? `<div class="mcp-tools">${chips}</div>` : ''}
</div>`;
    })
    .join('');
  syncExtraVisibility();
}

/** `.mon-extra` frames two cards that can each be hidden: the frame goes when both are. */
function syncExtraVisibility() {
  els.monExtra.hidden = els.monCcCard.hidden && els.monMcpCard.hidden;
}

/** Servers start and fail rarely, so /mcp is polled far less often than /metrics. */
async function pollMcp() {
  const baseUrl = monitorTargetUrl();
  monitor.mcpUrl = baseUrl;
  const res = await api.strataMcp({ baseUrl });
  if (!monitor.open) return; // the panel was closed while the request was in flight
  renderMcp(res && res.ok ? res.data : null);
}

function applyMonitorWidth() {
  const width = Math.min(900, Math.max(340, Number(state.settings.monitorWidth) || 500));
  document.documentElement.style.setProperty('--mon-w', `${width}px`);
}

function buildMonitorCards() {
  if (monitor.built) return;
  els.monBadges.textContent = '';
  for (const s of MON_STATES) {
    const badge = el('span', 'st-badge', tr(MON_STATE_BADGE_LABELS[s] || s));
    badge.dataset.s = s;
    els.monBadges.appendChild(badge);
  }
  els.monCards.textContent = '';
  for (const card of MON_CARDS) {
    const node = el('div', 'mcard');
    node.appendChild(el('div', 'mcard-head', tr(card.label)));
    node.innerHTML +=
      card.key === 'speed'
        ? `<div class="m-pair">
             <div><span class="m-value" id="mv-speed">&ndash;</span><span class="m-sub" id="ms-speed">${tr('Decode')}</span></div>
             <div><span class="m-value" id="mv-prefill">&ndash;</span><span class="m-sub" id="ms-prefill">${tr('Prefill')}</span></div>
           </div>
           <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none">
             <g id="sp-prefill" class="pair2"><path class="area" fill="currentColor" opacity=".12"/><path class="line" fill="none" stroke="currentColor" stroke-width="1.4"/></g>
             <g id="sp-speed"><path class="area" fill="currentColor" opacity=".12"/><path class="line" fill="none" stroke="currentColor" stroke-width="1.6"/></g>
           </svg>`
        : `<span class="m-value" id="mv-${card.key}">&ndash;</span>
           <span class="m-sub" id="ms-${card.key}"></span>
           <svg class="spark" id="sp-${card.key}" data-tone="${card.tone || ''}" viewBox="0 0 100 32" preserveAspectRatio="none">
             <path class="area" fill="currentColor" opacity=".12"/><path class="line" fill="none" stroke="currentColor" stroke-width="1.6"/>
           </svg>`;
    els.monCards.appendChild(node);
  }
  monitor.built = true;
}
