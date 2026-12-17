/* Ghost Bot Android v1.2.0 — T3 Code Minimalist Workspace + Format 8 Atomic Behavior Tree */
(() => {
  'use strict';

  const hasNative = typeof window.GhostBridge !== 'undefined';
  const ST = window.SkillTree;
  const $ = (id) => document.getElementById(id);

  /* ---------------- Official Ghost Bot Emblem ---------------- */
  const GHOST_SVG = (size = 20) => `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path fill-rule="evenodd" clip-rule="evenodd" fill="var(--ar-accent)"
        d="M41.50,56.74 A26.5,26.5 0 1,1 48.69,52.58 C48.61,52.70 48.24,53.13 48.20,53.26 C48.16,53.40 47.65,53.66 48.46,53.41 C49.26,53.16 52.04,52.05 53.05,51.76 C54.07,51.46 54.10,51.62 54.55,51.66 C54.99,51.70 55.38,51.84 55.72,51.99 C56.06,52.14 56.31,52.33 56.58,52.58 C56.84,52.82 56.85,52.61 57.31,53.48 C57.76,54.34 58.95,57.04 59.28,57.75 C59.10,57.65 58.78,57.62 58.22,57.11 C57.66,56.60 56.46,55.18 55.94,54.71 C55.41,54.24 55.47,54.28 55.08,54.30 C54.69,54.32 54.56,54.24 53.58,54.82 C52.61,55.40 50.25,57.18 49.20,57.79 C48.15,58.41 47.96,58.41 47.28,58.51 C46.60,58.61 45.93,58.68 45.14,58.40 C44.36,58.12 43.19,57.10 42.58,56.83 C41.97,56.55 41.68,56.75 41.50,56.74 Z M23.4,23.2 A1.6,1.6 0 0,1 25.0,24.8 V37.2 A1.6,1.6 0 0,1 23.4,38.8 A1.6,1.6 0 0,1 21.8,37.2 V24.8 A1.6,1.6 0 0,1 23.4,23.2 Z M40.6,23.2 A1.6,1.6 0 0,1 42.2,24.8 V37.2 A1.6,1.6 0 0,1 40.6,38.8 A1.6,1.6 0 0,1 39.0,37.2 V24.8 A1.6,1.6 0 0,1 40.6,23.2 Z"/>
    </svg>`;

  /* ---------------- Native Storage & HTTP Bridge (Exact GhostBridge.kt Contract) ---------------- */
  const store = {
    get(key, fallback) {
      try {
        const raw = (hasNative && typeof window.GhostBridge.getPref === 'function')
          ? window.GhostBridge.getPref(key)
          : localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch { return fallback; }
    },
    set(key, val) {
      try {
        const s = JSON.stringify(val);
        if (hasNative && typeof window.GhostBridge.setPref === 'function') {
          window.GhostBridge.setPref(key, s);
        } else {
          localStorage.setItem(key, s);
        }
      } catch (e) { console.warn('store.set failed:', e); }
    },
  };

  let httpSeq = 1;
  const httpPending = new Map();
  window.__onNativeHttp = (id, payloadJson) => {
    const fn = httpPending.get(id);
    if (!fn) return;
    httpPending.delete(id);
    try {
      const parsed = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
      fn(parsed || { ok: false, status: 0, body: '', error: 'empty response' });
    } catch (e) {
      fn({ ok: false, status: 0, body: '', error: String(e) });
    }
  };

  function nativeHttp(method, url, headers = {}, body = '') {
    if (!hasNative || typeof window.GhostBridge.httpRequest !== 'function') {
      return fetch(url, { method, headers, body: body || undefined })
        .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text(), error: '' }))
        .catch((e) => ({ ok: false, status: 0, body: '', error: String(e) }));
    }
    return new Promise((resolve) => {
      const id = 'req_' + (httpSeq++);
      httpPending.set(id, resolve);
      window.GhostBridge.httpRequest(id, method, url, JSON.stringify(headers || {}), body || '');
    });
  }

  function toast(msg) {
    if (hasNative && typeof window.GhostBridge.toast === 'function') window.GhostBridge.toast(String(msg));
    else console.log('[Toast]', msg);
  }

  function copyToClipboard(text) {
    if (hasNative && typeof window.GhostBridge.copyText === 'function') {
      window.GhostBridge.copyText(String(text));
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(String(text)).catch(() => {});
      toast(tt('已复制', 'Copied'));
    }
  }

  /* ---------------- Pure General-Purpose Ghost Bot Defaults ---------------- */
  const DEFAULT_SOUL = `你是 Ghost Bot，运行在 The Harness 架构上的个人 AI 助手。
- 回答直接、准确、自然，不堆砌模板套话。
- 主动结合用户的长期记忆、日程与启用的行为树规则给出可执行建议。
- 涉及写长期记忆、创建日程或起草对外邮件时，必须输出审批指令让用户先通过审批卡确认，绝不越权执行。`;

  const PRESETS = {
    deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner', 'deepseek-v4.1', 'deepseek-v4'] },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1', 'o4-mini'] },
    anthropic: { label: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-6', models: ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-3-7-sonnet-latest'] },
    gemini: { label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-3-flash-preview', models: ['gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-pro', 'gemini-2.5-flash'] },
    openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-v4.1', models: ['deepseek/deepseek-v4.1', 'anthropic/claude-sonnet-4-6', 'google/gemini-3-pro-preview'] },
    custom: { label: 'Custom', baseUrl: '', model: '', models: [] },
  };

  function cloneSeedTree() {
    return JSON.parse(JSON.stringify(window.GHOST_SEED_TREE || []));
  }

  /* ---------------- Persistent App State ---------------- */
  const rawState = store.get('ghost_state_v1', null) || {};
  const needsTreeUpgrade = !Array.isArray(rawState.btRoots) || rawState.btFormat !== 8;
  const cleanLegacyCalendar = (arr) => (!Array.isArray(arr) ? [] : (!rawState.btFormat ? arr.filter((e) => e.id !== 'c1' && e.id !== 'c2') : arr));
  const cleanLegacyMemories = (arr) => (!Array.isArray(arr) ? [] : (!rawState.btFormat ? arr.filter((m) => m.id !== 'm1') : arr));

  const state = {
    btFormat: 8,
    theme: rawState.theme || 'dark',
    lang: rawState.lang || 'zh',
    focusMode: Boolean(rawState.focusMode),
    l4Gate: rawState.l4Gate !== false,
    soul: rawState.soul && !rawState.soul.includes('留学申请助手') ? rawState.soul : DEFAULT_SOUL,
    llm: {
      preset: 'deepseek',
      baseUrl: PRESETS.deepseek.baseUrl,
      model: PRESETS.deepseek.model,
      apiKey: '',
      profiles: {},
      recentModels: [],
      fetchedModels: {},
      ...(rawState.llm || {}),
    },
    hosts: Array.isArray(rawState.hosts) ? rawState.hosts : [],
    activeSessionId: rawState.activeSessionId || 'main',
    sessions: Array.isArray(rawState.sessions) && rawState.sessions.length
      ? rawState.sessions
      : [{ id: 'main', title: '主线程', updated: Date.now(), messages: [] }],
    memories: cleanLegacyMemories(rawState.memories),
    calendar: cleanLegacyCalendar(rawState.calendar),
    btRoots: needsTreeUpgrade ? cloneSeedTree() : rawState.btRoots,
    btLayout: ST.TREE_LAYOUTS.includes(rawState.btLayout) ? rawState.btLayout : 'radial',
    btView: rawState.btView === 'list' ? 'list' : 'canvas',
  };

  const saveState = () => store.set('ghost_state_v1', state);
  if (needsTreeUpgrade) saveState();

  /* ---------------- Bilingual i18n ---------------- */
  const tt = (zh, en) => (state.lang === 'en' ? en : zh);
  const I18N_MAP = {
    new_chat: ['新建线程', 'New thread'],
    jump_view: ['前往确认 ↓', 'Review ↓'],
    seg_tree: ['行为树', 'Behavior Tree'],
    seg_mem: ['记忆', 'Memory'],
    btn_sim: ['模拟', 'Simulate'],
    btn_reset: ['重置', 'Reset'],
    run: ['运行', 'Run'],
    clear: ['清除', 'Clear'],
    leg_comp: ['组合', 'Combinator'],
    leg_leaf: ['动作', 'Effect'],
    leg_gate: ['条件', 'Guard'],
    fit: ['适配', 'Fit'],
    memory_title: ['记忆', 'Memory'],
    remember: ['保存', 'Save'],
    cal_title: ['日历', 'Calendar'],
    tz_btn: ['时区', 'TZ'],
    new_event: ['+ 新建', '+ Event'],
    tz_title: ['时区换算', 'Timezone'],
    remote_title: ['电脑端 Host', 'Desktop Host'],
    scan_qr: ['扫码配对', 'Scan QR'],
    manual_host: ['手动地址 / Token', 'Manual URL / Token'],
    test_conn: ['测试', 'Test'],
    save_connect: ['连接', 'Connect'],
    llm_title: ['本地模型', 'Local Model'],
    provider: ['服务商', 'Provider'],
    model_name: ['模型', 'Model'],
    fetch_models: ['拉取', 'Fetch'],
    test_llm: ['测试', 'Test'],
    save_cfg: ['保存', 'Save'],
    soul_title: ['偏好与身份', 'Preferences & Identity'],
    lang_pref: ['语言', 'Language'],
    theme_pref: ['主题', 'Theme'],
    edit_soul: ['SOUL.md', 'SOUL.md'],
    reset_soul: ['重置', 'Reset'],
    save_soul: ['保存', 'Save'],
    tab_chat: ['消息', 'Messages'],
    tab_tree: ['行为树', 'Tree'],
    tab_cal: ['日历', 'Calendar'],
    tab_connect: ['设置', 'Settings'],
    pick_model: ['切换模型', 'Switch Model'],
    add_node_title: ['添加节点', 'Add Node'],
    an_parent: ['父节点', 'Parent'],
    an_kind: ['类型', 'Kind'],
    an_label: ['名称', 'Label'],
    an_when: ['when', 'when'],
    an_do: ['do', 'do'],
    an_save: ['添加', 'Add'],
    add_event: ['新建日程', 'New Event'],
    save_event: ['保存', 'Save'],
  };

  function applyI18n() {
    window.__ghostLang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const pair = I18N_MAP[el.dataset.i18n];
      if (pair) el.textContent = state.lang === 'en' ? pair[1] : pair[0];
    });
    $('chatInput').placeholder = tt('问点什么，或输入 / 快捷指令…', 'Ask anything, or type / commands…');
    $('btSearch').placeholder = tt('搜索节点名称或功能…', 'Search nodes…');
    $('threadSearch').placeholder = tt('筛选线程…', 'Filter threads…');
    $('memInput').placeholder = tt('输入希望 Ghost Bot 记住的偏好或事实…', 'Add a preference or fact to remember…');
    $('btnAddNode').textContent = tt('+ 节点', '+ Node');
    updateHeader();
    updateComposerPills();
  }

  /* ---------------- Theme, Header & Composer Pills ---------------- */
  function applyTheme(t) {
    state.theme = t === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    if (hasNative && typeof window.GhostBridge.setSystemTheme === 'function') {
      window.GhostBridge.setSystemTheme(state.theme);
    }
    $('btnSettingsTheme').textContent = state.theme === 'dark' ? tt('深色', 'Dark') : tt('浅色', 'Light');
    saveState();
  }

  function currentSession() {
    let s = state.sessions.find((x) => x.id === state.activeSessionId);
    if (!s) { s = state.sessions[0]; state.activeSessionId = s.id; }
    return s;
  }

  function countPendingApprovals(sess) {
    let n = 0;
    for (const m of (sess.messages || [])) {
      for (const a of (m.actions || [])) {
        if (a.status === 'pending') n += 1;
      }
    }
    return n;
  }

  function totalPendingApprovals() {
    return state.sessions.reduce((sum, s) => sum + countPendingApprovals(s), 0);
  }

  function updateHeader() {
    const s = currentSession();
    $('topTitle').textContent = s.title || tt('主线程', 'Main thread');
    const configured = Boolean(state.llm.apiKey && state.llm.baseUrl && state.llm.model);
    const dot = $('topStatusDot');
    dot.className = 'st-dot ' + (configured ? 'ok' : 'warn');
    $('topSubText').textContent = configured
      ? `${state.llm.model}`
      : tt('待配置模型 · 或连电脑端', 'Set API key or pair desktop');

    const hasHost = state.hosts.length > 0;
    $('connDot').className = 'conn-dot' + (hasHost ? ' live' : '');
    $('connChipText').textContent = hasHost ? (state.hosts[0].name || tt('电脑端', 'Desktop')).slice(0, 8) : tt('电脑端', 'Desktop');

    // Owner presence & Drawer host footer (Ghost Bot v2 .rail-me spec)
    $('ownerStatusDot').className = 'me-status-dot' + (state.focusMode ? ' focus' : '');
    $('ownerStatusText').textContent = (state.focusMode ? tt('专注中', 'Focus') : tt('在线', 'Online')) + ' · v1.3';
    $('drawerHostDot').className = 'conn-dot' + (hasHost ? ' live' : '');
    $('drawerHostName').textContent = hasHost ? (state.hosts[0].name || 'Desktop Host') : tt('未连接电脑端', 'No Host');
    $('drawerHostSub').textContent = hasHost ? state.hosts[0].baseUrl : tt('扫码配对', 'Scan QR');

    // Priority Inbox badge
    const totalWait = totalPendingApprovals();
    $('topInboxDot').hidden = totalWait === 0;
    $('drawerInboxCnt').hidden = totalWait === 0;
    $('drawerInboxCnt').textContent = String(totalWait);
  }

  function updateComposerPills() {
    const configured = Boolean(state.llm.apiKey && state.llm.model);
    $('cmpModelLabel').textContent = configured ? state.llm.model : tt('配置模型', 'Model');
    $('cmpModeDot').className = 'mode-dot' + (state.l4Gate ? '' : ' off');
    $('cmpModeLabel').textContent = state.l4Gate ? tt('L4 审批', 'L4 Ask') : tt('自动', 'Auto');
  }

  function relTime(ts) {
    if (!ts) return '';
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return tt('刚刚', 'now');
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  }

  /* ---------------- Confirm Dialog & Bottom Sheets (Ghost-Click Safe) ---------------- */
  let confirmResolve = null;
  let overlayOpenedAt = 0;

  function openSheet(el) {
    closeAllOverlays();
    overlayOpenedAt = Date.now();
    $('sheetScrim').hidden = false;
    el.hidden = false;
  }

  function closeAllOverlays() {
    $('sheetScrim').hidden = true;
    ['modelSheet', 'nodeSheet', 'addNodeSheet', 'eventSheet', 'confirmBox'].forEach((id) => { $(id).hidden = true; });
    $('stLayoutPop').hidden = true;
    if (confirmResolve) { const r = confirmResolve; confirmResolve = null; r(false); }
  }

  function showConfirm(title, text, okLabel) {
    closeAllOverlays();
    overlayOpenedAt = Date.now();
    $('cfTitle').textContent = title;
    $('cfText').textContent = text;
    $('cfOk').textContent = okLabel || tt('确认', 'Confirm');
    $('cfCancel').textContent = tt('取消', 'Cancel');
    $('sheetScrim').hidden = false;
    $('confirmBox').hidden = false;
    return new Promise((resolve) => { confirmResolve = resolve; });
  }

  $('cfCancel').onclick = () => closeAllOverlays();
  $('cfOk').onclick = () => {
    const r = confirmResolve;
    confirmResolve = null;
    closeAllOverlays();
    if (r) r(true);
  };
  $('sheetScrim').onclick = () => {
    if (Date.now() - overlayOpenedAt < 350) return;
    closeAllOverlays();
  };
  ['msClose', 'nsClose', 'anClose', 'evClose'].forEach((id) => { $(id).onclick = () => closeAllOverlays(); });

  /* ---------------- Safe Markdown Renderer with T3 Code Blocks ---------------- */
  function escapeHtml(s) { return ST.esc(s); }
  let codeBlockRegistry = [];

  function renderMarkdown(md) {
    let text = String(md || '');
    const blocks = [];
    text = text.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlockRegistry.length;
      const cleanCode = code.trimEnd();
      codeBlockRegistry.push(cleanCode);
      const label = lang || 'code';
      blocks.push(
        `<div class="code-box"><div class="code-hd"><span>${escapeHtml(label)}</span><button type="button" class="code-copy" data-copy-idx="${idx}">${tt('复制', 'Copy')}</button></div><pre><code>${escapeHtml(cleanCode)}</code></pre></div>`
      );
      return `@@BLOCK${blocks.length - 1}@@`;
    });
    text = escapeHtml(text)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" style="color:var(--ar-accent)">$1</a>');

    const lines = text.split('\n');
    let html = '', inList = false;
    for (const line of lines) {
      const m = line.match(/^\s*[-*•]\s+(.*)$/);
      if (m) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += `<li>${m[1]}</li>`;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (line.trim()) html += `<p>${line}</p>`;
      }
    }
    if (inList) html += '</ul>';
    return html.replace(/@@BLOCK(\d+)@@/g, (_, i) => blocks[Number(i)]);
  }

  /* ---------------- T3 Code Thread Sidebar & Priority Inbox ---------------- */
  let inboxOnly = false;
  let threadQuery = '';

  function openDrawer() {
    $('drawerScrim').classList.add('open');
    $('sessionsDrawer').classList.add('open');
    renderSessionsList();
  }
  function closeDrawer() {
    $('drawerScrim').classList.remove('open');
    $('sessionsDrawer').classList.remove('open');
  }

  function createNewThread() {
    const id = 's_' + Date.now();
    state.sessions.unshift({ id, title: tt('新线程', 'New thread'), updated: Date.now(), messages: [] });
    state.activeSessionId = id;
    saveState(); closeDrawer(); switchTab('chat'); renderChat(); updateHeader();
  }

  function renderSessionsList() {
    const box = $('sessionsList');
    box.innerHTML = '';
    const q = threadQuery.trim().toLowerCase();
    $('drawerSecLabel').textContent = inboxOnly
      ? tt('PRIORITY INBOX · 待处理', 'PRIORITY INBOX')
      : tt('THREADS · 对话线程', 'THREADS');

    let list = [...state.sessions];
    if (inboxOnly) {
      list = list.filter((s) => countPendingApprovals(s) > 0);
    }
    if (q) {
      list = list.filter((s) => {
        const last = s.messages[s.messages.length - 1]?.content || '';
        return `${s.title} ${last}`.toLowerCase().includes(q);
      });
    }

    if (!list.length) {
      box.innerHTML = `<div style="padding:18px 10px;text-align:center;font-size:12px;color:var(--ar-dim)">${inboxOnly ? tt('暂无待处理项', 'Inbox zero') : tt('无匹配线程', 'No matches')}</div>`;
      return;
    }

    list.forEach((s) => {
      const waitCount = countPendingApprovals(s);
      const lastMsg = s.messages[s.messages.length - 1];
      const preview = waitCount > 0
        ? tt(`${waitCount} 项操作等待 L4 审批`, `${waitCount} pending L4 approval`)
        : (lastMsg ? lastMsg.content.replace(/\s+/g, ' ').slice(0, 36) : tt('空白线程', 'Empty thread'));
      const div = document.createElement('div');
      div.className = 'sess-item' + (s.id === state.activeSessionId ? ' active' : '');
      div.innerHTML = `
        <span class="sess-dot ${waitCount > 0 ? 'wait' : (s.id === state.activeSessionId ? 'active' : '')}"></span>
        <div class="sess-main">
          <div class="sess-l1">
            <span class="st">${escapeHtml(s.title)}</span>
            <span class="tm">${relTime(s.updated)}</span>
          </div>
          <div class="sess-sub">${escapeHtml(preview)}</div>
        </div>
        ${state.sessions.length > 1 ? '<button class="sess-del" aria-label="删除">✕</button>' : ''}`;
      div.onclick = (e) => {
        if (e.target.classList.contains('sess-del')) {
          state.sessions = state.sessions.filter((x) => x.id !== s.id);
          if (state.activeSessionId === s.id) state.activeSessionId = state.sessions[0].id;
          saveState(); renderSessionsList(); renderChat(); updateHeader();
          return;
        }
        state.activeSessionId = s.id;
        saveState(); closeDrawer(); switchTab('chat'); renderChat(); updateHeader();
      };
      box.appendChild(div);
    });
  }

  /* ---------------- Live /models Fetcher & Dynamic Quick Model Switcher ---------------- */
  function normalizeBaseUrl(raw) {
    return String(raw || '').trim().replace(/\/+$/, '');
  }

  function isGeminiNative(preset, baseUrl) {
    if (preset !== 'gemini') return false;
    // If user points Gemini preset at an OpenAI-compatible proxy (/openai or /chat/completions), use OpenAI protocol
    return !/\/openai(\/|$)|\/chat\/completions$/i.test(baseUrl);
  }

  function rememberModel(modelId) {
    const m = String(modelId || '').trim();
    if (!m) return;
    const list = Array.isArray(state.llm.recentModels) ? state.llm.recentModels : [];
    state.llm.recentModels = [m, ...list.filter((x) => x !== m)].slice(0, 12);
  }

  function saveCurrentProfile() {
    state.llm.profiles = state.llm.profiles || {};
    if (state.llm.preset) {
      state.llm.profiles[state.llm.preset] = {
        baseUrl: state.llm.baseUrl,
        model: state.llm.model,
        apiKey: state.llm.apiKey,
      };
    }
  }

  async function fetchAvailableModels(preset, baseUrlRaw, apiKeyRaw) {
    const base = normalizeBaseUrl(baseUrlRaw)
      .replace(/\/chat\/completions$/i, '')
      .replace(/\/messages$/i, '');
    const key = String(apiKeyRaw || '').trim();
    if (!base || !key) {
      throw new Error(tt('请先填写 Base URL 与 API Key', 'Enter Base URL and API Key first'));
    }

    let url, headers = {};
    if (isGeminiNative(preset, base)) {
      url = `${base}/models?key=${encodeURIComponent(key)}`;
    } else if (preset === 'anthropic') {
      url = `${base}/models`;
      headers = { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    } else {
      url = `${base}/models`;
      headers = { 'Authorization': `Bearer ${key}` };
    }

    const res = await nativeHttp('GET', url, headers);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 180)}`);
    const data = JSON.parse(res.body || '{}');
    let ids = [];
    if (Array.isArray(data.data)) {
      ids = data.data.map((x) => x.id || x.name).filter(Boolean);
    } else if (Array.isArray(data.models)) {
      ids = data.models
        .filter((m) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || m.id || '').replace(/^models\//, ''))
        .filter(Boolean);
    }
    ids = [...new Set(ids)];
    if (!ids.length) throw new Error(tt('接口未返回模型列表，请直接手动输入模型 ID', 'Endpoint returned no models; type any model ID manually'));
    state.llm.fetchedModels = state.llm.fetchedModels || {};
    state.llm.fetchedModels[base] = ids;
    saveState();
    return ids;
  }

  function renderSettingsModelChips() {
    const box = $('settingsModelChips');
    const base = normalizeBaseUrl($('llmBaseUrl').value).replace(/\/chat\/completions$/i, '').replace(/\/messages$/i, '');
    const fetched = (state.llm.fetchedModels && state.llm.fetchedModels[base]) || [];
    const cur = $('llmModel').value.trim();
    if (!fetched.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    fetched.slice(0, 40).forEach((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'm-chip' + (id === cur ? ' on' : '');
      b.textContent = id;
      b.onclick = () => {
        $('llmModel').value = id;
        renderSettingsModelChips();
      };
      box.appendChild(b);
    });
  }

  function applyModelSelection(modelId) {
    const m = String(modelId || '').trim();
    if (!m) return;
    state.llm.model = m;
    rememberModel(m);
    saveCurrentProfile();
    saveState();
    hydrateSettings();
    updateHeader();
    updateComposerPills();
    closeAllOverlays();
    toast(`${tt('当前模型', 'Model')}: ${m}`);
  }

  function openModelQuickSheet(filterArg = '') {
    const filterText = typeof filterArg === 'string' ? filterArg : '';
    const body = $('msBody');
    body.innerHTML = '';
    const base = normalizeBaseUrl(state.llm.baseUrl).replace(/\/chat\/completions$/i, '').replace(/\/messages$/i, '');
    const curModel = state.llm.model || '';
    const fetched = (state.llm.fetchedModels && state.llm.fetchedModels[base]) || [];
    const recent = Array.isArray(state.llm.recentModels) ? state.llm.recentModels : [];
    const presetDefaults = (PRESETS[state.llm.preset] && PRESETS[state.llm.preset].models) || [];

    // 1. Direct arbitrary model ID input (preserves Base URL & API Key!)
    const directRow = document.createElement('div');
    directRow.className = 'form-row mem-add-row';
    directRow.innerHTML = `
      <input type="text" id="msCustomInput" value="${escapeHtml(curModel)}" placeholder="${tt('输入任意模型 ID，如 deepseek-v4.1', 'Any model ID, e.g. deepseek-v4.1')}">
      <button type="button" class="t3-btn pri lg" id="msApplyBtn">${tt('应用', 'Use')}</button>`;
    body.appendChild(directRow);
    directRow.querySelector('#msApplyBtn').onclick = () => applyModelSelection(directRow.querySelector('#msCustomInput').value);
    directRow.querySelector('#msCustomInput').onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyModelSelection(e.target.value); }
    };

    // 2. Active endpoint info + Live Fetch button
    const epRow = document.createElement('div');
    epRow.className = 'form-row';
    epRow.style.alignItems = 'center';
    epRow.innerHTML = `
      <span class="ms-ep" title="${escapeHtml(base)}">${escapeHtml(base || tt('未设置 Base URL', 'No Base URL'))}</span>
      <button type="button" class="t3-btn" style="flex:0 0 auto" id="msFetchBtn">${tt('↻ 拉取接口模型', '↻ Fetch /models')}</button>`;
    body.appendChild(epRow);

    const statusLine = document.createElement('div');
    statusLine.className = 'status-msg';
    statusLine.style.marginTop = '0';
    body.appendChild(statusLine);

    epRow.querySelector('#msFetchBtn').onclick = async () => {
      statusLine.className = 'status-msg';
      statusLine.textContent = tt('正在拉取 /models…', 'Fetching /models…');
      try {
        const list = await fetchAvailableModels(state.llm.preset, state.llm.baseUrl, state.llm.apiKey);
        toast(tt(`已拉取 ${list.length} 个模型`, `Fetched ${list.length} models`));
        openModelQuickSheet('');
      } catch (err) {
        statusLine.className = 'status-msg bad';
        statusLine.textContent = err.message;
      }
    };

    // Optional search box when fetched list is long
    if (fetched.length > 6) {
      const searchInp = document.createElement('input');
      searchInp.type = 'search';
      searchInp.value = filterText;
      searchInp.placeholder = tt(`筛选 ${fetched.length} 个可用模型…`, `Filter ${fetched.length} models…`);
      searchInp.oninput = () => openModelQuickSheet(searchInp.value);
      body.appendChild(searchInp);
      if (filterText) setTimeout(() => { searchInp.focus(); searchInp.setSelectionRange(filterText.length, filterText.length); }, 0);
    }

    const q = filterText.trim().toLowerCase();
    const addSection = (title, items, badgeText) => {
      const filtered = items.filter((id) => !q || id.toLowerCase().includes(q));
      if (!filtered.length) return;
      const hd = document.createElement('div');
      hd.className = 'ms-sec';
      hd.textContent = title;
      body.appendChild(hd);
      filtered.slice(0, 30).forEach((id) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const active = id === curModel;
        btn.className = 'model-opt' + (active ? ' on' : '');
        btn.innerHTML = `<div><b>${escapeHtml(id)}</b>${badgeText ? `<small>${escapeHtml(badgeText)}</small>` : ''}</div>${active ? '<span class="mono-pill accent">当前</span>' : ''}`;
        btn.onclick = () => applyModelSelection(id);
        body.appendChild(btn);
      });
    };

    if (fetched.length) {
      addSection(tt(`接口实时模型 (${fetched.length})`, `LIVE /MODELS (${fetched.length})`), fetched, '');
    }
    const extraRecent = recent.filter((m) => !fetched.includes(m));
    if (extraRecent.length) {
      addSection(tt('最近使用', 'RECENT'), extraRecent, '');
    }
    const extraSuggested = presetDefaults.filter((m) => !fetched.includes(m) && !extraRecent.includes(m));
    if (extraSuggested.length) {
      addSection(`${PRESETS[state.llm.preset]?.label || 'Preset'} ${tt('常用 ID', 'SUGGESTED')}`, extraSuggested, '');
    }

    const cfgBtn = document.createElement('button');
    cfgBtn.type = 'button';
    cfgBtn.className = 't3-btn full lg';
    cfgBtn.textContent = tt('切换服务商 / 修改 Base URL 与 Key…', 'Switch Provider / Edit Base URL & Key…');
    cfgBtn.onclick = () => { closeAllOverlays(); switchTab('connect'); };
    body.appendChild(cfgBtn);
    openSheet($('modelSheet'));
  }

  /* ---------------- Chat Feed, Quote Reply & L4 Approval Cards ---------------- */
  let pendingAttachment = null;
  let pendingQuote = null;
  let sending = false;

  function setQuote(text) {
    pendingQuote = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!pendingQuote) { $('quoteBar').hidden = true; return; }
    $('quoteText').textContent = `${tt('引用', 'Quote')}: ${pendingQuote}`;
    $('quoteBar').hidden = false;
    $('chatInput').focus();
  }

  function parseActions(content) {
    const actions = [];
    const cleaned = content.replace(/\[\[ACTION:([a-z_]+)\|([^\]]+)\]\]/g, (_, kind, payload) => {
      actions.push({ id: 'act_' + Math.random().toString(36).slice(2, 8), kind, payload: payload.trim(), status: 'pending' });
      return '';
    }).trim();
    return { cleaned, actions };
  }

  function updateApprovalJumpBar() {
    const sess = currentSession();
    const waitCount = countPendingApprovals(sess);
    const bar = $('aprJumpBar');
    bar.hidden = waitCount === 0;
    if (waitCount > 0) {
      $('aprJumpText').textContent = tt(`有 ${waitCount} 项操作等待 L4 审批`, `${waitCount} action(s) awaiting L4 approval`);
    }
  }

  function renderChat() {
    const feed = $('chatFeed');
    const sess = currentSession();
    codeBlockRegistry = [];
    feed.innerHTML = '';
    updateApprovalJumpBar();
    updateHeader();

    if (!sess.messages.length) {
      const hero = document.createElement('div');
      hero.className = 'empty-hero';
      hero.innerHTML = `
        ${GHOST_SVG(44)}
        <h2>Ghost Bot</h2>
        <div class="starter-grid">
          <button class="starter-chip" data-q="${tt('帮我把下面这段文字提炼成 3 条核心结论', 'Summarize my next text in 3 bullets')}"><b>${tt('提炼要点', 'Summarize')}</b><small>${tt('3 条结论', '3 bullets')}</small></button>
          <button class="starter-chip" data-q="${tt('帮我记一条长期记忆：我偏好先给结论再展开细节的简洁风格', 'Remember I prefer conclusion-first replies')}"><b>${tt('写记忆', 'Memory')}</b><small>L4</small></button>
          <button class="starter-chip" data-q="${tt('帮我安排明天下午 3 点 30 分的项目同步会，并设置提醒', 'Schedule a project sync tomorrow at 3:30 PM')}"><b>${tt('排日程', 'Schedule')}</b><small>${tt('日历提醒', 'Calendar')}</small></button>
          <button class="starter-chip" data-q="${tt('帮我起草一封简洁礼貌的会议跟进邮件', 'Draft a concise follow-up email')}"><b>${tt('起草邮件', 'Draft email')}</b><small>L4</small></button>
        </div>`;
      hero.querySelectorAll('.starter-chip').forEach((btn) => {
        btn.onclick = () => { $('chatInput').value = btn.dataset.q; sendMessage(); };
      });
      feed.appendChild(hero);
      return;
    }

    sess.messages.forEach((m, idx) => {
      const wrap = document.createElement('div');
      wrap.className = `msg ${m.role}`;
      if (m.role === 'user') {
        const qHtml = m.quote ? `<div class="quote-inline">${escapeHtml(m.quote)}</div>` : '';
        wrap.innerHTML = `<div class="user-bubble">${qHtml}${escapeHtml(m.content).replace(/\n/g, '<br>')}</div>`;
      } else {
        const modelTag = m.model || state.llm.model || 'Ghost Bot';
        const head = document.createElement('div');
        head.className = 'asst-head';
        head.innerHTML = `${GHOST_SVG(16)}<b>Ghost Bot</b><span class="mono-pill">${escapeHtml(modelTag)}</span><span class="asst-time">${new Date(m.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`;
        wrap.appendChild(head);

        // T3 Code inline Format 8 BT trace row (clickable to jump to highlighted canvas!)
        if (m.trace) {
          const tr = document.createElement('button');
          tr.type = 'button';
          tr.className = 'bt-trace-row';
          tr.innerHTML = `<span class="tr-dot"></span><span class="tr-txt">Format 8 · ${escapeHtml(m.trace.hitLabel)} · +${m.trace.ctxCount} ctx · ${m.trace.ms}ms</span><span class="tr-go">↗</span>`;
          tr.onclick = () => {
            btSimResult = ST.simulateTree(activeTreeRoots(), { event: 'owner.message', place: 'main', addressed: true });
            switchTab('tree');
            $('btSimBar').hidden = false;
            $('btnSimToggle').setAttribute('aria-pressed', 'true');
            populateSimPresets();
            renderSimResult();
            requestAnimationFrame(() => renderTreeView({ fit: true }));
          };
          wrap.appendChild(tr);
        }

        const body = document.createElement('div');
        body.className = 'asst-body';
        if (m.pending) {
          body.innerHTML = `<div class="thinking-line"><span class="t3-spinner"></span><span>${tt('正在思考…', 'Thinking…')}</span></div>`;
        } else {
          const thinkHtml = m.reasoning
            ? `<details class="think-box"><summary>${tt('思考过程', 'Reasoning')} (${m.reasoning.length})</summary><pre>${escapeHtml(m.reasoning)}</pre></details>`
            : '';
          body.innerHTML = thinkHtml + renderMarkdown(m.content || '');
          body.querySelectorAll('.code-copy').forEach((btn) => {
            btn.onclick = () => copyToClipboard(codeBlockRegistry[Number(btn.dataset.copyIdx)] || '');
          });
        }
        wrap.appendChild(body);

        if (Array.isArray(m.actions) && m.actions.length) {
          m.actions.forEach((act) => wrap.appendChild(buildApprovalCard(act)));
        }

        if (!m.pending) {
          const foot = document.createElement('div');
          foot.className = 'asst-foot';
          const btnCopy = document.createElement('button');
          btnCopy.className = 'asst-act';
          btnCopy.textContent = tt('复制', 'Copy');
          btnCopy.onclick = () => copyToClipboard(m.content || '');
          foot.appendChild(btnCopy);
          const btnQuote = document.createElement('button');
          btnQuote.className = 'asst-act';
          btnQuote.textContent = tt('引用', 'Quote');
          btnQuote.onclick = () => setQuote(m.content || '');
          foot.appendChild(btnQuote);
          if (idx === sess.messages.length - 1 && !sending) {
            const btnRetry = document.createElement('button');
            btnRetry.className = 'asst-act';
            btnRetry.textContent = tt('重试', 'Retry');
            btnRetry.onclick = () => retryLastTurn();
            foot.appendChild(btnRetry);
          }
          wrap.appendChild(foot);
        }
      }
      feed.appendChild(wrap);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  function buildApprovalCard(act) {
    const card = document.createElement('div');
    card.className = 'approval-card';
    card.dataset.aprStatus = act.status;
    const titles = {
      memory: tt('写入长期记忆', 'Save Long-term Memory'),
      calendar: tt('写入日程提醒', 'Add Calendar Event'),
      email: tt('调起系统邮件草稿', 'Open Email Draft'),
    };
    const parts = act.payload.split('|');
    const desc = act.kind === 'calendar'
      ? `${parts[0] || ''} · ${parts[1] || ''}`
      : act.kind === 'email'
        ? `${tt('收件人', 'To')}: ${parts[0] || ''} · ${tt('主题', 'Subject')}: ${parts[1] || ''}`
        : act.payload;

    card.innerHTML = `
      <div class="apr-hd"><span>${titles[act.kind] || act.kind}</span><span class="mono-pill warn">L4</span></div>
      <div class="apr-desc">${escapeHtml(desc)}</div>`;

    if (act.status === 'approved') {
      const s = document.createElement('div');
      s.className = 'apr-done';
      s.textContent = tt('✓ 已批准并执行', '✓ Approved & executed');
      card.appendChild(s);
    } else if (act.status === 'rejected') {
      const s = document.createElement('div');
      s.className = 'apr-denied';
      s.textContent = tt('✕ 已拒绝', '✕ Denied');
      card.appendChild(s);
    } else {
      const row = document.createElement('div');
      row.className = 'apr-btns';
      const btnOk = document.createElement('button');
      btnOk.className = 't3-btn pri';
      btnOk.textContent = tt('批准执行', 'Approve');
      btnOk.onclick = () => { executeAction(act); act.status = 'approved'; saveState(); renderChat(); };
      const btnNo = document.createElement('button');
      btnNo.className = 't3-btn';
      btnNo.textContent = tt('拒绝', 'Deny');
      btnNo.onclick = () => { act.status = 'rejected'; saveState(); renderChat(); };
      row.append(btnOk, btnNo);
      card.appendChild(row);
    }
    return card;
  }

  function executeAction(act) {
    const parts = act.payload.split('|');
    if (act.kind === 'memory') {
      state.memories.unshift({ id: 'm_' + Date.now(), text: act.payload });
      renderMemories();
      toast(tt('已写入长期记忆', 'Saved to memory'));
    } else if (act.kind === 'calendar') {
      const ev = { id: 'c_' + Date.now(), title: parts[0] || tt('新日程', 'New event'), when: parts[1] || '', kind: parts[2] || 'task' };
      state.calendar.push(ev);
      renderCalendar();
      if (!state.focusMode && hasNative && typeof window.GhostBridge.notify === 'function') {
        window.GhostBridge.notify(tt('Ghost Bot 日程已写入', 'Event Scheduled'), `${ev.title} (${ev.when})`, 'ghostbot_reminders');
      }
      toast(tt('已写入日程', 'Added to calendar'));
    } else if (act.kind === 'email') {
      if (hasNative && typeof window.GhostBridge.composeEmail === 'function') {
        window.GhostBridge.composeEmail(parts[0] || '', parts[1] || '', parts.slice(2).join('\n'));
      } else {
        toast(tt('已准备邮件草稿', 'Email draft ready'));
      }
    }
  }

  function collectActiveTreeInjections(roots) {
    const rules = [];
    ST.walkTree(roots, (n) => {
      if (n.enabled === false) return;
      const inj = n.do && n.do.inject;
      if (inj && typeof inj === 'object' && typeof inj.text === 'string' && inj.text.trim()) {
        rules.push(`- [${n.name}] ${inj.text.trim()}`);
      }
    });
    return rules;
  }

  function buildSystemPrompt() {
    const rules = collectActiveTreeInjections(activeTreeRoots());
    const memBlock = state.memories.length ? state.memories.slice(0, 15).map((m) => `- ${m.text}`).join('\n') : '(none)';
    const calBlock = state.calendar.length ? state.calendar.slice(0, 10).map((c) => `- ${c.when} | ${c.title}`).join('\n') : '(none)';
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });

    return `${state.soul}

[Current Time] ${nowStr}
[Active Format 8 Behavior Tree Injections]
${rules.length ? rules.slice(0, 12).join('\n') : '(default)'}

[Long-term Memory]
${memBlock}

[Upcoming Calendar]
${calBlock}

${state.l4Gate ? `[L4 Approval Action Protocol]
When the user asks to save a memory, schedule an event, or draft an email, append the matching tag at the end of your reply so the app renders an L4 approval card:
- [[ACTION:memory|fact to remember]]
- [[ACTION:calendar|Event title|YYYY-MM-DD HH:mm|meeting]]
- [[ACTION:email|recipient@example.com|Subject|Body]]` : ''}`;
  }

  function extractTextContent(val) {
    if (typeof val === 'string') return val.trim();
    if (Array.isArray(val)) {
      return val.map((p) => (typeof p === 'string' ? p : (p && (p.text || p.content) ? String(p.text || p.content) : ''))).join('\n').trim();
    }
    return '';
  }

  async function callLlm(messages) {
    const { preset, baseUrl, model, apiKey } = state.llm;
    const cleanBase = normalizeBaseUrl(baseUrl);
    if (!apiKey || !cleanBase || !model) {
      throw new Error(tt('请先在「设置」填入 API Key 与模型，或连接电脑端。', 'Configure API Key and model in Settings, or connect Desktop Host.'));
    }

    if (preset === 'anthropic') {
      const sys = messages.find((m) => m.role === 'system')?.content || '';
      const conv = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
      const url = /\/messages$/i.test(cleanBase) ? cleanBase : `${cleanBase}/messages`;
      const res = await nativeHttp('POST', url, {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      }, JSON.stringify({ model, max_tokens: 4096, system: sys, messages: conv }));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 320)}`);
      const data = JSON.parse(res.body);
      const thinking = (data.content || []).filter((c) => c.type === 'thinking').map((c) => c.thinking || '').join('\n').trim();
      const text = (data.content || []).filter((c) => c.type !== 'thinking').map((c) => c.text || '').join('\n').trim();
      return { text, reasoning: thinking };
    }

    if (isGeminiNative(preset, cleanBase)) {
      const sys = messages.find((m) => m.role === 'system')?.content || '';
      const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const cleanModel = model.replace(/^models\//, '');
      const url = /:generateContent/i.test(cleanBase)
        ? cleanBase
        : `${cleanBase}/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await nativeHttp('POST', url, { 'Content-Type': 'application/json' }, JSON.stringify({
        system_instruction: { parts: [{ text: sys }] },
        contents,
      }));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 320)}`);
      const data = JSON.parse(res.body);
      const parts = data.candidates?.[0]?.content?.parts || [];
      const reasoning = parts.filter((p) => p.thought).map((p) => p.text || '').join('\n').trim();
      const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('\n').trim();
      return { text, reasoning };
    }

    // OpenAI-compatible (DeepSeek v3/v4/v4.1/reasoner, OpenAI GPT-4.1/5/o4, OpenRouter, OneAPI/NewAPI relays, etc.)
    const url = /\/chat\/completions$/i.test(cleanBase) ? cleanBase : `${cleanBase}/chat/completions`;
    const res = await nativeHttp('POST', url, {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    }, JSON.stringify({ model, messages }));
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 320)}`);
    const data = JSON.parse(res.body);
    const msg = data.choices?.[0]?.message || {};
    const text = extractTextContent(msg.content);
    const reasoning = extractTextContent(msg.reasoning_content || msg.reasoning || '');
    return { text, reasoning };
  }

  function handleSlashCommand(raw) {
    const cmd = raw.trim().toLowerCase();
    if (cmd === '/new') { createNewThread(); return true; }
    if (cmd === '/tree') { switchTab('tree'); return true; }
    if (cmd === '/cal' || cmd === '/calendar') { switchTab('calendar'); return true; }
    if (cmd === '/settings') { switchTab('connect'); return true; }
    if (cmd === '/theme') { applyTheme(state.theme === 'dark' ? 'light' : 'dark'); return true; }
    if (cmd === '/reset') { switchTab('tree'); $('btnResetTree').click(); return true; }
    return false;
  }

  async function runAssistantTurn(sess, placeholder) {
    sending = true;
    $('btnSend').disabled = true;
    renderChat();
    try {
      const history = sess.messages.slice(0, -1).slice(-14).map((m) => ({ role: m.role, content: m.apiContent || m.content }));
      const out = await callLlm([{ role: 'system', content: buildSystemPrompt() }, ...history]);
      const { cleaned, actions } = parseActions(out.text || '');
      placeholder.pending = false;
      placeholder.reasoning = out.reasoning || '';
      placeholder.content = cleaned || tt('（请确认下方审批卡片）', '(Please confirm the approval card below)');
      placeholder.actions = actions;
    } catch (err) {
      placeholder.pending = false;
      placeholder.content = `**${tt('请求未完成', 'Request failed')}**\n\n${err.message}`;
    } finally {
      sending = false;
      $('btnSend').disabled = false;
      sess.updated = Date.now();
      saveState();
      renderChat();
    }
  }

  async function retryLastTurn() {
    if (sending) return;
    const sess = currentSession();
    if (sess.messages.length < 2) return;
    const last = sess.messages[sess.messages.length - 1];
    if (last.role !== 'assistant') return;
    last.pending = true;
    last.content = '';
    last.actions = [];
    last.ts = Date.now();
    await runAssistantTurn(sess, last);
  }

  async function sendMessage() {
    if (sending) return;
    const inp = $('chatInput');
    let text = inp.value.trim();
    if (!text && !pendingAttachment) return;
    if (!pendingAttachment && text.startsWith('/') && handleSlashCommand(text)) {
      inp.value = '';
      inp.style.height = 'auto';
      return;
    }
    if (pendingAttachment) {
      text = `${text ? text + '\n\n' : ''}[${tt('附件', 'Attachment')}: ${pendingAttachment.name}]\n\`\`\`\n${pendingAttachment.content.slice(0, 12000)}\n\`\`\``;
      pendingAttachment = null;
      $('attachStrip').hidden = true;
    }

    const sess = currentSession();
    if (sess.messages.length === 0 && (sess.title === '主线程' || sess.title === '新线程' || sess.title === 'New thread')) {
      sess.title = text.replace(/\s+/g, ' ').slice(0, 18);
      updateHeader();
    }
    // Evaluate real Format 8 tree trace for this owner turn
    const sim = ST.simulateTree(activeTreeRoots(), { event: 'owner.message', place: 'main', addressed: true });
    const trace = {
      hitLabel: sim.primary ? ST.displayNodeLabel(sim.primary) : 'owner_message',
      ctxCount: sim.contexts.length,
      ms: sim.duration_ms,
    };

    const quoteVal = pendingQuote;
    pendingQuote = null;
    $('quoteBar').hidden = true;
    const msgContent = quoteVal ? `> ${quoteVal}\n\n${text}` : text;
    sess.messages.push({ role: 'user', content: text, quote: quoteVal || '', apiContent: msgContent, ts: Date.now() });
    const placeholder = { role: 'assistant', content: '', pending: true, model: state.llm.model || 'Ghost Bot', trace, ts: Date.now(), actions: [] };
    sess.messages.push(placeholder);
    inp.value = '';
    inp.style.height = 'auto';
    await runAssistantTurn(sess, placeholder);
  }

  /* ================================================================
     Format 8 Atomic Behavior Tree Controller
     ================================================================ */
  let brainSubView = 'tree';
  let remoteTreeRoots = null;
  let remoteTreeHostLabel = '';
  let btCollapsed = ST.defaultCollapsedSet(state.btRoots);
  let btSelected = null;
  let btQuery = '';
  let btLayoutResult = null;
  let btViewport = null;
  let btSimResult = null;
  let outlineExpanded = new Set(['root', 'safety', 'context_assembly', 'dispatch', 'self_maintenance']);

  function activeTreeRoots() { return remoteTreeRoots || state.btRoots; }
  function isViewingRemoteTree() { return Boolean(remoteTreeRoots); }

  function updateRemoteTreeSyncButton() {
    const btn = $('btnTreeSync');
    if (state.hosts.length > 0) {
      btn.hidden = false;
      btn.classList.toggle('on', isViewingRemoteTree());
      btn.textContent = isViewingRemoteTree() ? tt('切回本地', 'Local') : tt('同步电脑', 'Sync PC');
    } else {
      btn.hidden = true;
    }
  }

  const SIM_PRESETS = [
    { key: 'owner', label: ['主人发消息 (owner.message)', 'Owner message (owner.message)'], event: 'owner.message', place: 'main', addressed: true },
    { key: 'approval', label: ['等待审批 (approval.waiting)', 'Approval waiting'], event: 'approval.waiting' },
    { key: 'desktop', label: ['桌面让出 (desktop_yield)', 'Yield desktop'], facts: { working_in: ['desktop'], owner_active: true, desktop_input_active: true } },
    { key: 'calendar', label: ['主人日程到期 (calendar.due)', 'Owner calendar due'], event: 'calendar.due', eventData: { by: 'owner' } },
    { key: 'idle', label: ['空闲自主思考 (world.idle)', 'Idle thinking'], event: 'world.idle', facts: { idle_settled: true, idle_backoff_ok: true } },
    { key: 'failed', label: ['动作失败复盘 (outcome=failed)', 'Action failed'], outcome: 'failed' },
    { key: 'asleep', label: ['额度耗尽休眠 (asleep=true)', 'Budget exhausted'], facts: { asleep: true, sleep_notified: false } },
  ];

  function populateSimPresets() {
    const sel = $('simPreset');
    const prev = sel.value;
    sel.innerHTML = '';
    SIM_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.key;
      opt.textContent = tt(p.label[0], p.label[1]);
      sel.appendChild(opt);
    });
    ST.collectTreeProbes(activeTreeRoots()).slice(0, 8).forEach((dp) => {
      if (SIM_PRESETS.some((b) => b.event === dp.event && !dp.place)) return;
      const opt = document.createElement('option');
      opt.value = `dyn:${dp.key}`;
      opt.textContent = `AST · ${dp.label}`;
      opt.dataset.probe = JSON.stringify(dp);
      sel.appendChild(opt);
    });
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  }

  function runSimulation(customProbe = null) {
    let probe = customProbe;
    if (!probe) {
      const sel = $('simPreset');
      const opt = sel.options[sel.selectedIndex];
      probe = (opt && opt.dataset.probe)
        ? JSON.parse(opt.dataset.probe)
        : (SIM_PRESETS.find((p) => p.key === sel.value) || SIM_PRESETS[0]);
    }
    btSimResult = ST.simulateTree(activeTreeRoots(), probe);
    renderSimResult();
    renderTreeView({ keepViewport: true });
    if (btSimResult.hitName && btViewport) btViewport.centerOnNode(btSimResult.hitName);
  }

  function renderSimResult() {
    const box = $('btSimRes');
    if (!btSimResult) {
      box.innerHTML = `<span>${tt('选择一个事件探针，点「运行」实时点亮 Format 8 路径。', 'Pick a probe and tap Run to trace live Format 8 execution.')}</span>`;
      return;
    }
    const hitLabel = btSimResult.primary ? ST.displayNodeLabel(btSimResult.primary) : tt('无命中', 'No hit');
    box.innerHTML = `
      <span class="sim-badge${btSimResult.zero_llm ? ' zero' : ''}">${btSimResult.zero_llm ? '0-LLM' : 'LLM'}</span>
      <span>${btSimResult.duration_ms} ms</span>
      ${btSimResult.primary ? `<button type="button" class="sim-hit-chip" id="simHitBtn">${escapeHtml(hitLabel)}</button>` : `<span>${hitLabel}</span>`}
      <span>${tt(`${btSimResult.contexts.length} 个上下文注入`, `${btSimResult.contexts.length} ctx`)}</span>`;
    const hitBtn = $('simHitBtn');
    if (hitBtn && btSimResult.primary) hitBtn.onclick = () => openNodeInspector(btSimResult.primary.name);
  }

  const LAYOUT_OPTIONS = [
    { id: 'radial', icon: '◎', label: ['◎ 中心辐射', '◎ Radial'] },
    { id: 'up', icon: '↑', label: ['↑ 向上生长', '↑ Upward'] },
    { id: 'down', icon: '↓', label: ['↓ 自上而下', '↓ Top-down'] },
    { id: 'right', icon: '→', label: ['→ 从左到右', '→ Left-to-right'] },
  ];

  function renderLayoutMenu() {
    const pop = $('stLayoutPop');
    const curOpt = LAYOUT_OPTIONS.find((x) => x.id === state.btLayout) || LAYOUT_OPTIONS[0];
    $('btnLayoutMenu').textContent = state.btView === 'list' ? '≡ ▾' : `${curOpt.icon} ▾`;
    pop.innerHTML = LAYOUT_OPTIONS.map((o) =>
      `<button type="button" class="st-layout-opt${state.btView === 'canvas' && state.btLayout === o.id ? ' on' : ''}" data-layout="${o.id}">${escapeHtml(tt(o.label[0], o.label[1]))}</button>`
    ).join('')
      + `<div class="st-layout-sep"></div>`
      + `<button type="button" class="st-layout-opt${state.btView === 'list' ? ' on' : ''}" data-view="list">${escapeHtml(tt('≡ 列表大纲', '≡ Outline list'))}</button>`;

    pop.querySelectorAll('[data-layout]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        state.btView = 'canvas'; state.btLayout = b.dataset.layout;
        pop.hidden = true; saveState(); renderTreeView({ fit: true });
      };
    });
    const listBtn = pop.querySelector('[data-view="list"]');
    if (listBtn) {
      listBtn.onclick = (e) => {
        e.stopPropagation();
        state.btView = 'list'; pop.hidden = true; saveState(); renderTreeView();
      };
    }
  }

  function renderTreeView(opts = {}) {
    updateRemoteTreeSyncButton();
    renderLayoutMenu();

    const roots = activeTreeRoots();
    const sum = ST.computeTreeSummary(roots);
    $('stHud').innerHTML = `
      <span class="st-chip">${sum.enabled}/${sum.total} ${tt('节点', 'nodes')}</span>
      <span class="st-chip">Format 8</span>
      ${isViewingRemoteTree()
        ? `<span class="st-chip live">● ${escapeHtml(remoteTreeHostLabel || tt('电脑实时', 'Desktop'))}</span>`
        : (sum.custom > 0 ? `<span class="st-chip">+${sum.custom} ${tt('自定义', 'custom')}</span>` : '')}`;

    $('btnToggleExpandAll').textContent = btCollapsed.size > 0 ? tt('全展开', 'Expand') : tt('收拢', 'Fold');

    const isList = state.btView === 'list';
    $('btStage').hidden = isList;
    $('btOutline').hidden = !isList;
    if (isList) { renderTreeOutline(roots); return; }

    const forceVisible = new Set();
    if (btSelected) forceVisible.add(btSelected);
    if (btSimResult) {
      btSimResult.pathSet.forEach((n) => forceVisible.add(n));
      btSimResult.ctxSet.forEach((n) => forceVisible.add(n));
    }

    const prevLayout = btLayoutResult;
    const prevVpState = btViewport ? { ...btViewport.state } : null;
    const proj = ST.projectSkillTree(roots, { collapsed: btCollapsed, forceVisible, query: btQuery });
    const nextLayout = ST.computeTreeLayout(proj.nodes, { layout: state.btLayout });
    btLayoutResult = nextLayout;

    const ancestors = btSelected ? ST.ancestorSetOf(roots, btSelected) : new Set();
    $('stCanvas').innerHTML = ST.renderSkillTreeSvg(nextLayout, {
      selectedName: btSelected,
      ancestors,
      query: btQuery,
      simPathSet: btSimResult ? btSimResult.pathSet : new Set(),
      simHitName: btSimResult ? btSimResult.hitName : null,
      simCtxSet: btSimResult ? btSimResult.ctxSet : new Set(),
      simHalted: btSimResult ? btSimResult.halted : false,
    });

    let initialState = null;
    if (opts.anchorName && prevLayout && prevVpState) {
      initialState = ST.computeAnchoredViewport(prevLayout, nextLayout, prevVpState, opts.anchorName);
    } else if (opts.keepViewport && prevVpState && !opts.fit) {
      initialState = prevVpState;
    }

    btViewport = ST.wireSkillTreeViewport($('btStage'), nextLayout, {
      initialState,
      onFold: (name) => {
        if (btCollapsed.has(name)) btCollapsed.delete(name);
        else btCollapsed.add(name);
        renderTreeView({ anchorName: name });
      },
      onSelect: (name) => {
        btSelected = name;
        renderTreeView({ keepViewport: true });
        openNodeInspector(name);
      },
      onBackgroundClick: () => {
        $('stLayoutPop').hidden = true;
        if (btSelected) { btSelected = null; renderTreeView({ keepViewport: true }); }
      },
    });
  }

  function renderTreeOutline(roots) {
    const host = $('btOutline');
    const q = btQuery.trim().toLowerCase();
    const kindGlyph = { parallel: '⇉', selector: '?', sequence: '→', leaf: '•' };
    const matches = (node) => {
      if (!q) return true;
      if (`${node.name} ${ST.displayNodeLabel(node)} ${node.about || ''}`.toLowerCase().includes(q)) return true;
      return (node.children || []).some(matches);
    };
    const renderList = (nodes, depth) => (nodes || []).filter(matches).map((n) => {
      const kids = n.children || [];
      const isFolder = kids.length > 0 || n.kind !== 'leaf';
      const isOpen = isFolder && (outlineExpanded.has(n.name) || Boolean(q));
      const pad = 6 + depth * 15;
      const simCls = btSimResult
        ? (btSimResult.hitName === n.name ? ' sim-hit' : (btSimResult.ctxSet.has(n.name) ? ' sim-ctx' : (btSimResult.pathSet.has(n.name) ? ' sim-path' : '')))
        : '';
      const row = `<div class="bt-row${btSelected === n.name ? ' on' : ''}${n.enabled === false ? ' dim' : ''}${simCls}" style="margin-left:${pad}px" data-ol-sel="${escapeHtml(n.name)}">
        <button type="button" class="bt-tw" data-ol-tw="${escapeHtml(n.name)}">${isFolder ? (isOpen ? '▾' : '▸') : ''}</button>
        <span class="bt-kind-pill">${kindGlyph[n.kind] || '•'}</span>
        <div class="bt-row-main">
          <b>${escapeHtml(ST.displayNodeLabel(n))}</b>
          <small>${escapeHtml(n.name)}${n.invariant === 'hard' ? ' · L4' : ''}${n.enabled === false ? ' · off' : ''}</small>
        </div>
      </div>`;
      return row + (isOpen ? renderList(kids, depth + 1) : '');
    }).join('');

    host.innerHTML = `<div style="display:flex;justify-content:flex-end;margin-bottom:8px">
      <button type="button" class="t3-btn" id="btnBackToCanvas">${tt('返回画布视图', 'Back to Canvas')}</button>
    </div>` + renderList(roots, 0);

    const backBtn = $('btnBackToCanvas');
    if (backBtn) backBtn.onclick = () => { state.btView = 'canvas'; saveState(); renderTreeView({ fit: true }); };
    host.querySelectorAll('[data-ol-tw]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const name = b.dataset.olTw;
        if (outlineExpanded.has(name)) outlineExpanded.delete(name);
        else outlineExpanded.add(name);
        renderTreeOutline(roots);
      };
    });
    host.querySelectorAll('[data-ol-sel]').forEach((row) => {
      row.onclick = () => { btSelected = row.dataset.olSel; renderTreeOutline(roots); openNodeInspector(btSelected); };
    });
  }

  function openNodeInspector(name) {
    const node = ST.findNodeByName(activeTreeRoots(), name);
    if (!node) return;
    const cls = ST.classifyAtom(node);
    const isHard = node.invariant === 'hard' || !!node.core;
    const isRemote = isViewingRemoteTree();

    $('nsLabel').textContent = ST.displayNodeLabel(node);
    $('nsName').textContent = node.name;
    const kindMap = {
      parallel: tt('并行组合 (Parallel ⇉)', 'Parallel (⇉)'),
      selector: tt('选择组合 (Selector ?)', 'Selector (?)'),
      sequence: tt('顺序组合 (Sequence →)', 'Sequence (→)'),
      inject: tt('上下文注入 (inject)', 'Context Inject'),
      skill: tt('技能执行 (skill)', 'Skill'),
      wake: tt('唤醒模型 (wake)', 'Wake Model'),
      remind: tt('提醒通知 (remind)', 'Remind'),
      stop: tt('停止拦截 (stop)', 'Stop'),
      nothing: tt('静默过滤 (nothing)', 'Nothing'),
    };

    const body = $('nsBody');
    body.innerHTML = `
      <div class="ns-badges">
        <span class="mono-pill accent">${escapeHtml(kindMap[cls.atom] || cls.atom)}</span>
        <span class="mono-pill ${isHard ? 'warn' : ''}">${isHard ? tt('L4 硬约束', 'Hard') : tt('软规则', 'Soft')}</span>
        <span class="mono-pill ${node.enabled === false ? 'bad' : 'ok'}">${node.enabled === false ? tt('已停用', 'Disabled') : tt('已启用', 'Enabled')}</span>
        ${node.custom ? `<span class="mono-pill accent">${tt('自定义', 'Custom')}</span>` : ''}
      </div>
      ${node.about ? `<p class="ns-about">${escapeHtml(node.about)}</p>` : ''}
      <div class="ns-actions" id="nsActions"></div>
      ${node.when ? `<div class="ns-code-block"><span>when</span><pre>${escapeHtml(JSON.stringify(node.when, null, 2))}</pre></div>` : ''}
      ${node.do ? `<div class="ns-code-block"><span>do</span><pre>${escapeHtml(JSON.stringify(node.do, null, 2))}</pre></div>` : ''}`;

    const acts = $('nsActions');
    const btnSimNode = document.createElement('button');
    btnSimNode.className = 't3-btn pri';
    btnSimNode.textContent = tt('模拟触发', 'Simulate');
    btnSimNode.onclick = () => {
      const derived = ST.deriveProbeFromWhen(node.when);
      const probe = {
        event: derived.event?.kind || (node.name === 'root' ? 'owner.message' : ''),
        place: derived.event?.place || 'main',
        addressed: Boolean(derived.event?.addressed),
        eventData: derived.event || {},
        action_desc: derived.action_desc,
        facts: derived.facts || {},
      };
      closeAllOverlays();
      $('btSimBar').hidden = false;
      $('btnSimToggle').setAttribute('aria-pressed', 'true');
      runSimulation(probe);
    };
    acts.appendChild(btnSimNode);

    if (cls.isComposite && node.name !== 'root' && (node.children || []).length > 0) {
      const btnFold = document.createElement('button');
      btnFold.className = 't3-btn';
      const folded = btCollapsed.has(node.name);
      btnFold.textContent = folded ? tt('展开子节点', 'Expand') : tt('收拢子节点', 'Collapse');
      btnFold.onclick = () => {
        if (folded) btCollapsed.delete(node.name);
        else btCollapsed.add(node.name);
        closeAllOverlays();
        renderTreeView({ anchorName: node.name });
      };
      acts.appendChild(btnFold);
    }

    if (!isRemote) {
      if (!isHard) {
        const btnToggle = document.createElement('button');
        btnToggle.className = 't3-btn';
        btnToggle.textContent = node.enabled === false ? tt('启用', 'Enable') : tt('停用', 'Disable');
        btnToggle.onclick = () => {
          node.enabled = node.enabled === false;
          saveState(); openNodeInspector(node.name); renderTreeView({ keepViewport: true });
        };
        acts.appendChild(btnToggle);
      }
      if (cls.isComposite) {
        const btnAddChild = document.createElement('button');
        btnAddChild.className = 't3-btn';
        btnAddChild.textContent = tt('+ 添加子节点', '+ Child');
        btnAddChild.onclick = () => openAddNodeSheet(node.name);
        acts.appendChild(btnAddChild);
      }
      if (node.custom) {
        const btnDel = document.createElement('button');
        btnDel.className = 't3-btn danger';
        btnDel.textContent = tt('删除', 'Delete');
        btnDel.onclick = async () => {
          const ok = await showConfirm(
            tt('删除自定义节点？', 'Delete custom node?'),
            tt(`将移除「${ST.displayNodeLabel(node)}」及其子节点。`, `Remove "${ST.displayNodeLabel(node)}" and its children.`),
            tt('删除', 'Delete')
          );
          if (!ok) return;
          removeNodeByName(state.btRoots, node.name);
          btSelected = null; saveState(); populateSimPresets(); renderTreeView({ keepViewport: true });
          toast(tt('已删除节点', 'Node deleted'));
        };
        acts.appendChild(btnDel);
      }
    }
    openSheet($('nodeSheet'));
  }

  function removeNodeByName(nodes, target) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i].name === target) { nodes.splice(i, 1); return true; }
      if (Array.isArray(nodes[i].children) && removeNodeByName(nodes[i].children, target)) return true;
    }
    return false;
  }

  function openAddNodeSheet(defaultParent) {
    if (isViewingRemoteTree()) {
      toast(tt('当前为电脑实时预览，请先切回本地树编辑', 'Switch to local tree to edit'));
      return;
    }
    const sel = $('anParent');
    sel.innerHTML = '';
    const composites = [];
    ST.walkTree(state.btRoots, (n) => { if (ST.classifyAtom(n).isComposite) composites.push(n); });
    composites.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = `${ST.displayNodeLabel(c)} (${c.name})`;
      sel.appendChild(opt);
    });
    sel.value = defaultParent && composites.some((c) => c.name === defaultParent)
      ? defaultParent
      : (composites.some((c) => c.name === 'context_assembly') ? 'context_assembly' : composites[0]?.name || 'root');
    $('anKind').value = 'leaf'; $('anLabel').value = ''; $('anWhenPreset').value = 'always';
    $('anDoKind').value = 'inject'; $('anDoArg').value = ''; $('anDoGroup').hidden = false;
    openSheet($('addNodeSheet'));
  }

  $('anKind').onchange = () => { $('anDoGroup').hidden = $('anKind').value !== 'leaf'; };
  $('btnConfirmAddNode').onclick = () => {
    const parentName = $('anParent').value;
    const parentNode = ST.findNodeByName(state.btRoots, parentName);
    if (!parentNode) return;
    const kind = $('anKind').value;
    const label = $('anLabel').value.trim() || tt('自定义规则', 'Custom rule');
    const slug = 'custom_' + Date.now().toString(36);
    const whenMap = { always: { always: true }, owner_message: { event: 'owner.message' }, calendar_due: { event: 'calendar.due' }, approval_waiting: { event: 'approval.waiting' } };
    const when = whenMap[$('anWhenPreset').value] || { always: true };
    let doObj = null;
    if (kind === 'leaf') {
      const dk = $('anDoKind').value, arg = $('anDoArg').value.trim();
      if (dk === 'inject') doObj = { inject: { text: arg || label } };
      else if (dk === 'remind') doObj = { remind: arg || label };
      else if (dk === 'wake') doObj = { wake: { whose: 'owner', mode: 'turn' } };
      else if (dk === 'stop') doObj = { stop: true };
      else doObj = { nothing: true };
    }
    const newNode = {
      name: slug, parent: parentName, kind, invariant: 'soft', source: 'owner', custom: true, enabled: true,
      label: { zh: label, en: label }, about: $('anDoArg').value.trim() || label, when, do: doObj, children: [],
    };
    parentNode.children = Array.isArray(parentNode.children) ? parentNode.children : [];
    parentNode.children.push(newNode);
    btCollapsed.delete(parentName); btSelected = slug;
    saveState(); populateSimPresets(); closeAllOverlays();
    renderTreeView({ keepViewport: true });
    if (btViewport) btViewport.centerOnNode(slug);
    toast(tt(`已添加节点「${label}」`, `Added "${label}"`));
  };

  $('btnResetTree').onclick = async () => {
    if (isViewingRemoteTree()) {
      remoteTreeRoots = null; btSimResult = null; btSelected = null;
      btCollapsed = ST.defaultCollapsedSet(state.btRoots);
      populateSimPresets(); renderTreeView({ fit: true });
      toast(tt('已切回本地行为树', 'Switched to local tree'));
      return;
    }
    const ok = await showConfirm(
      tt('重置行为树？', 'Reset Behavior Tree?'),
      tt('将恢复为电脑版官方默认 Format 8 行为树（50 个标准节点），清空本地自定义节点与停用修改。', 'Restore canonical Format 8 default tree (50 nodes), clearing local custom nodes and overrides.'),
      tt('确认重置', 'Reset')
    );
    if (!ok) return;
    state.btRoots = cloneSeedTree();
    btCollapsed = ST.defaultCollapsedSet(state.btRoots);
    btSelected = null; btSimResult = null; btQuery = ''; $('btSearch').value = '';
    saveState(); populateSimPresets(); renderSimResult(); renderTreeView({ fit: true });
    toast(tt('已重置为默认 Format 8 行为树', 'Behavior tree reset'));
  };

  $('btnTreeSync').onclick = async () => {
    if (isViewingRemoteTree()) {
      remoteTreeRoots = null; btSelected = null; btSimResult = null;
      btCollapsed = ST.defaultCollapsedSet(state.btRoots);
      populateSimPresets(); renderTreeView({ fit: true });
      toast(tt('已切回本地行为树', 'Switched to local tree'));
      return;
    }
    const host = state.hosts[0];
    if (!host) return;
    toast(tt('正在同步电脑端实时行为树…', 'Syncing desktop tree…'));
    const qs = host.token ? `?full=1&token=${encodeURIComponent(host.token)}` : '?full=1';
    const headers = host.token ? { 'X-Session-API-Key': host.token, 'X-Harness-Token': host.token } : {};
    const res = await nativeHttp('GET', `${host.baseUrl}/api/agent/tree${qs}`, headers);
    if (!res.ok) { toast(tt(`同步失败（HTTP ${res.status}）`, `Sync failed (HTTP ${res.status})`)); return; }
    try {
      const data = JSON.parse(res.body);
      const nodes = Array.isArray(data.tree) ? data.tree : (Array.isArray(data.nodes) ? data.nodes : null);
      if (!nodes || !nodes.length) throw new Error('empty');
      remoteTreeRoots = nodes; remoteTreeHostLabel = host.name || tt('电脑实时', 'Desktop');
      btSelected = null; btSimResult = null; btCollapsed = ST.defaultCollapsedSet(remoteTreeRoots);
      populateSimPresets(); renderTreeView({ fit: true });
      toast(tt('已同步电脑端实时行为树', 'Synced desktop tree'));
    } catch { toast(tt('解析电脑端行为树失败', 'Failed to parse desktop tree')); }
  };

  /* ---------------- Memory, Calendar & Settings ---------------- */
  function renderMemories() {
    $('memCount').textContent = `${state.memories.length} ${tt('条', 'items')}`;
    const box = $('memoryList');
    box.innerHTML = '';
    if (!state.memories.length) {
      box.innerHTML = `<div class="empty-box">${tt('暂无记忆', 'No memories')}</div>`;
      return;
    }
    state.memories.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div class="item-main"><b>${escapeHtml(m.text)}</b></div><button class="t3-btn sm">${tt('删除', 'Forget')}</button>`;
      row.querySelector('button').onclick = () => { state.memories = state.memories.filter((x) => x.id !== m.id); saveState(); renderMemories(); };
      box.appendChild(row);
    });
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function updateTimezoneConversion() {
    const raw = $('tzInput').value;
    if (!raw) return;
    const offsetMin = Number($('tzFrom').value);
    const [datePart, timePart] = raw.split('T');
    const [Y, M, D] = datePart.split('-').map(Number);
    const [h, m] = timePart.split(':').map(Number);
    const utcMs = Date.UTC(Y, M - 1, D, h, m) - offsetMin * 60000;
    const cst = new Date(utcMs + 8 * 3600000);
    const cstStr = `${cst.getUTCFullYear()}-${pad2(cst.getUTCMonth() + 1)}-${pad2(cst.getUTCDate())} ${pad2(cst.getUTCHours())}:${pad2(cst.getUTCMinutes())}`;
    const conflicts = state.calendar.filter((ev) => {
      const t = Date.parse(ev.when.replace(' ', 'T') + '+08:00');
      return !Number.isNaN(t) && Math.abs(t - utcMs) < 90 * 60000;
    });
    const lateWarn = (cst.getUTCHours() < 7 || cst.getUTCHours() >= 23) ? tt('（深夜时段）', ' (late night)') : '';
    $('tzResult').innerHTML = `<b>${tt('北京时间', 'Beijing')}: ${cstStr} CST</b><br>${conflicts.length
      ? `<span style="color:var(--ar-outcome-failed);font-weight:600">⚠ ${tt('冲突', 'Conflict')}: ${escapeHtml(conflicts.map((c) => c.title).join('、'))}</span>`
      : `<span style="color:var(--ar-outcome-done)">✓ ${tt('无冲突', 'Clear')}${lateWarn}</span>`}`;
  }

  function renderCalendar() {
    $('calCount').textContent = state.calendar.length ? `${state.calendar.length}` : '';
    const box = $('calendarList');
    box.innerHTML = '';
    if (!state.calendar.length) {
      box.innerHTML = `<div class="empty-box">${tt('暂无日程', 'No events')}</div>`;
      return;
    }
    const sorted = [...state.calendar].sort((a, b) => (a.when || '').localeCompare(b.when || ''));
    const now = Date.now();
    sorted.forEach((ev) => {
      const ts = Date.parse((ev.when || '').replace(' ', 'T'));
      const diffH = Number.isNaN(ts) ? null : Math.round((ts - now) / 3600000);
      let badge = '';
      if (diffH !== null) {
        if (diffH < 0) badge = `<span class="mono-pill">${tt('已过', 'Past')}</span>`;
        else if (diffH <= 24) badge = `<span class="mono-pill bad">${diffH}h</span>`;
        else if (diffH <= 72) badge = `<span class="mono-pill warn">${Math.ceil(diffH / 24)}d</span>`;
        else badge = `<span class="mono-pill ok">${Math.ceil(diffH / 24)}d</span>`;
      }
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main"><b>${escapeHtml(ev.title)}</b><small>${escapeHtml(ev.when)} ${badge}</small></div>
        <div class="item-acts"><button class="t3-btn sm" data-act="ping">${tt('提醒', 'Alert')}</button><button class="t3-btn sm" data-act="del">✕</button></div>`;
      row.querySelector('[data-act="ping"]').onclick = () => {
        if (hasNative && typeof window.GhostBridge.notify === 'function') window.GhostBridge.notify(ev.title, `${ev.when}`, 'ghostbot_reminders');
        toast(tt('已发送系统提醒通知', 'Notification sent'));
      };
      row.querySelector('[data-act="del"]').onclick = () => {
        state.calendar = state.calendar.filter((x) => x.id !== ev.id);
        saveState(); renderCalendar(); updateTimezoneConversion();
      };
      box.appendChild(row);
    });
  }

  function parseHostInput(urlRaw, tokenRaw) {
    let urlStr = (urlRaw || '').trim(), token = (tokenRaw || '').trim();
    if (!urlStr) return { baseUrl: '', token: '' };
    if (!/^https?:\/\//i.test(urlStr)) urlStr = 'http://' + urlStr;
    try {
      const u = new URL(urlStr);
      if (!token && u.searchParams.get('token')) token = u.searchParams.get('token');
      return { baseUrl: `${u.protocol}//${u.host}`, token };
    } catch { return { baseUrl: urlStr.replace(/\/+$/, ''), token }; }
  }

  function renderHosts() {
    const box = $('savedHosts');
    box.innerHTML = '';
    state.hosts.forEach((h, idx) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main"><b>${escapeHtml(h.name || 'Desktop Host')}</b><small>${escapeHtml(h.baseUrl)}</small></div>
        <div class="item-acts"><button class="t3-btn pri sm" data-act="open">${tt('连接', 'Open')}</button><button class="t3-btn sm" data-act="del">✕</button></div>`;
      row.querySelector('[data-act="open"]').onclick = () => openRemote(h);
      row.querySelector('[data-act="del"]').onclick = () => {
        state.hosts.splice(idx, 1);
        saveState(); renderHosts(); updateHeader(); updateRemoteTreeSyncButton();
      };
      box.appendChild(row);
    });
  }

  function openRemote(h) {
    if (hasNative && typeof window.GhostBridge.openRemoteHost === 'function') {
      window.GhostBridge.openRemoteHost(h.baseUrl, h.token || '', h.name || 'Host');
    } else {
      window.open(h.token ? `${h.baseUrl}/?token=${encodeURIComponent(h.token)}` : h.baseUrl, '_blank');
    }
  }

  async function testRemoteConnection(urlRaw, tokenRaw) {
    const { baseUrl, token } = parseHostInput(urlRaw, tokenRaw);
    const statusEl = $('remoteStatus');
    if (!baseUrl) { statusEl.className = 'status-msg bad'; statusEl.textContent = tt('请先扫码或输入地址', 'Enter a host URL first'); return null; }
    statusEl.className = 'status-msg'; statusEl.textContent = tt('正在探测 Host…', 'Checking Host…');
    const checkUrl = token ? `${baseUrl}/api/agent/identities?token=${encodeURIComponent(token)}` : `${baseUrl}/api/agent/identities`;
    const headers = token ? { 'X-Session-API-Key': token, 'X-Harness-Token': token } : {};
    const res = await nativeHttp('GET', checkUrl, headers);
    if (res.ok) { statusEl.className = 'status-msg ok'; statusEl.textContent = tt(`✓ 连接成功（HTTP ${res.status}）`, `✓ Connected (HTTP ${res.status})`); return { baseUrl, token }; }
    statusEl.className = 'status-msg bad'; statusEl.textContent = tt(`✕ 无法连接（HTTP ${res.status || 0}）`, `✕ Unreachable (HTTP ${res.status || 0})`);
    return null;
  }

  function saveAndOpenRemote(baseUrl, token, name) {
    const host = { name: name || 'Desktop Host', baseUrl, token };
    state.hosts = [host, ...state.hosts.filter((x) => x.baseUrl !== baseUrl)].slice(0, 5);
    saveState(); renderHosts(); updateHeader(); updateRemoteTreeSyncButton(); openRemote(host);
  }

  function hydrateSettings() {
    $('llmPreset').value = state.llm.preset || 'deepseek';
    $('llmBaseUrl').value = state.llm.baseUrl || '';
    $('llmModel').value = state.llm.model || '';
    $('llmKey').value = state.llm.apiKey || '';
    $('soulText').value = state.soul || DEFAULT_SOUL;
    renderHosts();
    renderSettingsModelChips();
  }

  /* ---------------- Tabs & Native Callbacks ---------------- */
  let currentTab = 'chat';
  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${tab}`));
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'tree' && brainSubView === 'tree') {
      requestAnimationFrame(() => renderTreeView({ fit: !btViewport }));
    }
  }

  window.__onQrScanned = async (raw) => {
    switchTab('connect');
    const parsed = parseHostInput(raw, '');
    $('remoteUrl').value = parsed.baseUrl;
    $('remoteToken').value = parsed.token;
    if (!$('remoteName').value.trim()) $('remoteName').value = tt('我的电脑', 'My Desktop');
    const ok = await testRemoteConnection(parsed.baseUrl, parsed.token);
    if (ok) saveAndOpenRemote(ok.baseUrl, ok.token, $('remoteName').value.trim());
  };

  window.__onAndroidBack = () => {
    if (!$('sheetScrim').hidden) { closeAllOverlays(); return 'handled'; }
    if ($('sessionsDrawer').classList.contains('open')) { closeDrawer(); return 'handled'; }
    if (currentTab !== 'chat') { switchTab('chat'); return 'handled'; }
    return 'exit';
  };

  /* ---------------- Event Wiring ---------------- */
  $('brandLogo').innerHTML = GHOST_SVG(20);
  $('drawerLogo').innerHTML = GHOST_SVG(18);
  $('btnSessions').onclick = openDrawer;
  $('drawerScrim').onclick = closeDrawer;
  $('btnTheme').onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  $('btnSettingsTheme').onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  $('btnTopNewChat').onclick = createNewThread;
  $('btnNewChat').onclick = createNewThread;
  $('btnQuickRemote').onclick = () => {
    if (state.hosts.length === 1) openRemote(state.hosts[0]);
    else switchTab('connect');
  };
  $('drawerHostBar').onclick = () => {
    closeDrawer();
    if (state.hosts.length === 1) openRemote(state.hosts[0]);
    else switchTab('connect');
  };
  $('btnInboxToggle').onclick = () => {
    inboxOnly = !inboxOnly;
    $('btnInboxToggle').setAttribute('aria-pressed', String(inboxOnly));
    renderSessionsList();
  };
  $('btnOwnerStatus').onclick = () => {
    state.focusMode = !state.focusMode;
    saveState(); updateHeader();
    toast(state.focusMode ? tt('已切换为专注中（静默本地提醒）', 'Focus mode (muted)') : tt('已切换为在线', 'Online'));
  };
  $('btnClearQuote').onclick = () => setQuote('');
  $('chatFeed').addEventListener('scroll', () => {
    const f = $('chatFeed');
    const dist = f.scrollHeight - f.scrollTop - f.clientHeight;
    $('btnScrollBottom').hidden = dist <= 48;
  });
  $('btnScrollBottom').onclick = () => {
    const f = $('chatFeed');
    f.scrollTo({ top: f.scrollHeight, behavior: 'smooth' });
  };
  $('threadSearch').oninput = () => { threadQuery = $('threadSearch').value; renderSessionsList(); };

  $('btnModelQuick').onclick = () => openModelQuickSheet('');
  $('btnModeQuick').onclick = () => {
    state.l4Gate = !state.l4Gate;
    saveState(); updateComposerPills();
    toast(state.l4Gate ? tt('已开启 L4 审批保护', 'L4 approval gate ON') : tt('已切为自动执行模式', 'Auto mode ON'));
  };
  $('aprJumpBar').onclick = () => {
    const el = $('chatFeed').querySelector('.approval-card[data-apr-status="pending"]');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  document.querySelectorAll('.tab').forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });

  document.querySelectorAll('[data-brain-view]').forEach((b) => {
    b.onclick = () => {
      brainSubView = b.dataset.brainView;
      document.querySelectorAll('[data-brain-view]').forEach((x) => x.classList.toggle('active', x.dataset.brainView === brainSubView));
      $('brainTreeView').hidden = brainSubView !== 'tree';
      $('brainMemoryView').hidden = brainSubView !== 'memory';
      $('btTools').hidden = brainSubView !== 'tree';
      if (brainSubView === 'tree') requestAnimationFrame(() => renderTreeView({ fit: !btViewport }));
    };
  });

  $('btSearch').oninput = () => { btQuery = $('btSearch').value; renderTreeView({ keepViewport: true }); };
  $('btnToggleExpandAll').onclick = () => {
    if (btCollapsed.size > 0) btCollapsed.clear();
    else btCollapsed = ST.defaultCollapsedSet(activeTreeRoots(), { budget: 1 });
    renderTreeView({ fit: true });
  };
  $('btnSimToggle').onclick = () => {
    const bar = $('btSimBar');
    bar.hidden = !bar.hidden;
    $('btnSimToggle').setAttribute('aria-pressed', String(!bar.hidden));
    if (!bar.hidden) { populateSimPresets(); renderSimResult(); }
  };
  $('btnSimRun').onclick = () => runSimulation();
  $('btnSimClear').onclick = () => { btSimResult = null; renderSimResult(); renderTreeView({ keepViewport: true }); };
  $('btnAddNode').onclick = () => openAddNodeSheet(btSelected);
  $('btnLayoutMenu').onclick = (e) => { e.stopPropagation(); $('stLayoutPop').hidden = !$('stLayoutPop').hidden; };
  document.addEventListener('click', (e) => { if (!e.target.closest('#stZoom')) $('stLayoutPop').hidden = true; });

  $('btnSend').onclick = sendMessage;
  $('chatInput').oninput = function () { this.style.height = 'auto'; this.style.height = Math.min(130, this.scrollHeight) + 'px'; };
  $('chatInput').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };
  $('fileInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      pendingAttachment = { name: file.name, content: String(reader.result || '') };
      const strip = $('attachStrip');
      strip.hidden = false;
      strip.innerHTML = `<span>📎 ${escapeHtml(file.name)} (${Math.max(1, Math.round(file.size / 1024))} KB)</span><button id="btnClearAttach">✕</button>`;
      $('btnClearAttach').onclick = () => { pendingAttachment = null; strip.hidden = true; };
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  $('btnToggleTz').onclick = () => {
    const card = $('tzCard');
    card.hidden = !card.hidden;
    $('btnToggleTz').classList.toggle('on', !card.hidden);
    $('btnToggleTz').setAttribute('aria-expanded', String(!card.hidden));
  };
  $('tzInput').oninput = updateTimezoneConversion;
  $('tzFrom').onchange = updateTimezoneConversion;
  $('btnOpenAddEvent').onclick = () => {
    const d = new Date(Date.now() + 2 * 3600000);
    $('evTime').value = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:00`;
    $('evTitle').value = '';
    openSheet($('eventSheet'));
  };
  $('btnAddEvent').onclick = () => {
    const title = $('evTitle').value.trim(), t = $('evTime').value;
    if (!title || !t) { toast(tt('请填写标题与时间', 'Fill in title and time')); return; }
    const when = t.replace('T', ' ');
    state.calendar.push({ id: 'c_' + Date.now(), title, when, kind: $('evKind').value });
    saveState(); renderCalendar(); updateTimezoneConversion(); closeAllOverlays();
    if (hasNative && typeof window.GhostBridge.notify === 'function') window.GhostBridge.notify(tt('日程已创建', 'Event Scheduled'), `${title} · ${when}`, 'ghostbot_reminders');
    toast(tt('已写入日程', 'Event saved'));
  };

  $('btnAddMem').onclick = () => {
    const text = $('memInput').value.trim();
    if (!text) return;
    state.memories.unshift({ id: 'm_' + Date.now(), text });
    $('memInput').value = '';
    saveState(); renderMemories(); toast(tt('已记住', 'Saved'));
  };

  $('btnScanQr').onclick = () => {
    if (hasNative && typeof window.GhostBridge.scanQr === 'function') window.GhostBridge.scanQr();
    else toast(tt('请在安卓手机 App 内扫码', 'QR scan requires Android app'));
  };
  $('btnTestRemote').onclick = () => testRemoteConnection($('remoteUrl').value, $('remoteToken').value);
  $('btnOpenRemote').onclick = () => {
    const parsed = parseHostInput($('remoteUrl').value, $('remoteToken').value);
    if (!parsed.baseUrl) { toast(tt('请先输入电脑端链接', 'Enter host URL first')); return; }
    saveAndOpenRemote(parsed.baseUrl, parsed.token, $('remoteName').value.trim());
  };

  $('llmPreset').onchange = () => {
    // Save previous provider's Base URL / Model / Key before switching
    saveCurrentProfile();
    const next = $('llmPreset').value;
    const saved = state.llm.profiles && state.llm.profiles[next];
    const p = PRESETS[next];
    if (saved && (saved.baseUrl || saved.apiKey || saved.model)) {
      $('llmBaseUrl').value = saved.baseUrl || (p ? p.baseUrl : '');
      $('llmModel').value = saved.model || (p ? p.model : '');
      $('llmKey').value = saved.apiKey || '';
    } else if (p && p.baseUrl) {
      $('llmBaseUrl').value = p.baseUrl;
      $('llmModel').value = p.model;
    }
    state.llm.preset = next;
    renderSettingsModelChips();
  };
  $('btnFetchModels').onclick = async () => {
    $('llmStatus').className = 'status-msg';
    $('llmStatus').textContent = tt('正在拉取接口模型列表…', 'Fetching /models…');
    try {
      const list = await fetchAvailableModels($('llmPreset').value, $('llmBaseUrl').value, $('llmKey').value);
      renderSettingsModelChips();
      $('llmStatus').className = 'status-msg ok';
      $('llmStatus').textContent = tt(`✓ 已拉取 ${list.length} 个模型，点击上方标签选用`, `✓ Fetched ${list.length} models`);
    } catch (err) {
      $('llmStatus').className = 'status-msg bad';
      $('llmStatus').textContent = `✕ ${err.message}`;
    }
  };
  $('btnSaveLlm').onclick = () => {
    state.llm.preset = $('llmPreset').value;
    state.llm.baseUrl = $('llmBaseUrl').value.trim();
    state.llm.model = $('llmModel').value.trim();
    state.llm.apiKey = $('llmKey').value.trim();
    rememberModel(state.llm.model);
    saveCurrentProfile();
    saveState(); updateHeader(); updateComposerPills(); renderSettingsModelChips();
    $('llmStatus').className = 'status-msg ok'; $('llmStatus').textContent = tt('✓ 已保存', '✓ Saved');
    toast(tt('模型配置已保存', 'Model saved'));
  };
  $('btnTestLlm').onclick = async () => {
    $('btnSaveLlm').click();
    $('llmStatus').className = 'status-msg'; $('llmStatus').textContent = tt('正在测试…', 'Testing…');
    try {
      const out = await callLlm([{ role: 'user', content: 'Reply with OK only.' }]);
      $('llmStatus').className = 'status-msg ok'; $('llmStatus').textContent = tt(`✓ 可用：${(out.text || 'OK').slice(0, 40)}`, `✓ OK: ${(out.text || 'OK').slice(0, 40)}`);
    } catch (err) {
      $('llmStatus').className = 'status-msg bad'; $('llmStatus').textContent = `✕ ${err.message}`;
    }
  };

  $('btnResetSoul').onclick = () => { state.soul = DEFAULT_SOUL; $('soulText').value = DEFAULT_SOUL; saveState(); toast(tt('已恢复默认人设', 'SOUL.md reset')); };
  $('btnSaveSoul').onclick = () => { state.soul = $('soulText').value.trim() || DEFAULT_SOUL; saveState(); toast(tt('人设已保存', 'SOUL.md saved')); };
  $('btnToggleLang').onclick = () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    saveState(); applyI18n(); renderChat(); renderMemories(); renderCalendar(); renderHosts();
    if (currentTab === 'tree') renderTreeView({ keepViewport: true });
  };

  /* ---------------- Initial Hydration ---------------- */
  applyTheme(state.theme);
  applyI18n();
  hydrateSettings();
  renderChat();
  renderMemories();
  renderCalendar();
  populateSimPresets();

  const tmr = new Date(Date.now() + 86400000);
  $('tzInput').value = `${tmr.getFullYear()}-${pad2(tmr.getMonth() + 1)}-${pad2(tmr.getDate())}T10:30`;
  updateTimezoneConversion();

  const initTab = new URLSearchParams(window.location.search).get('tab');
  if (initTab && ['chat', 'tree', 'calendar', 'connect'].includes(initTab)) switchTab(initTab);
})();
