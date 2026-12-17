/* Ghost Bot Android v1.1.0 — Dual-Mode App Controller (Desktop-aligned Format 8 BT + General Ghost Bot) */
(() => {
  'use strict';

  const hasNative = typeof window.GhostBridge !== 'undefined';
  const ST = window.SkillTree;
  const $ = (id) => document.getElementById(id);

  /* ---------------- Official Ghost Bot Emblem ---------------- */
  const GHOST_SVG = (size = 20) => `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path fill-rule="evenodd" clip-rule="evenodd" fill="var(--accent)"
        d="M41.50,56.74 A26.5,26.5 0 1,1 48.69,52.58 C48.61,52.70 48.24,53.13 48.20,53.26 C48.16,53.40 47.65,53.66 48.46,53.41 C49.26,53.16 52.04,52.05 53.05,51.76 C54.07,51.46 54.10,51.62 54.55,51.66 C54.99,51.70 55.38,51.84 55.72,51.99 C56.06,52.14 56.31,52.33 56.58,52.58 C56.84,52.82 56.85,52.61 57.31,53.48 C57.76,54.34 58.95,57.04 59.28,57.75 C59.10,57.65 58.78,57.62 58.22,57.11 C57.66,56.60 56.46,55.18 55.94,54.71 C55.41,54.24 55.47,54.28 55.08,54.30 C54.69,54.32 54.56,54.24 53.58,54.82 C52.61,55.40 50.25,57.18 49.20,57.79 C48.15,58.41 47.96,58.41 47.28,58.51 C46.60,58.61 45.93,58.68 45.14,58.40 C44.36,58.12 43.19,57.10 42.58,56.83 C41.97,56.55 41.68,56.75 41.50,56.74 Z M23.4,23.2 A1.6,1.6 0 0,1 25.0,24.8 V37.2 A1.6,1.6 0 0,1 23.4,38.8 A1.6,1.6 0 0,1 21.8,37.2 V24.8 A1.6,1.6 0 0,1 23.4,23.2 Z M40.6,23.2 A1.6,1.6 0 0,1 42.2,24.8 V37.2 A1.6,1.6 0 0,1 40.6,38.8 A1.6,1.6 0 0,1 39.0,37.2 V24.8 A1.6,1.6 0 0,1 40.6,23.2 Z"/>
    </svg>`;

  /* ---------------- Native Storage & HTTP Bridge ---------------- */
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
      } catch (e) {
        console.warn('store.set failed:', e);
      }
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
    if (hasNative) window.GhostBridge.toast(String(msg));
    else console.log('[Toast]', msg);
  }

  /* ---------------- Pure General-Purpose Ghost Bot Defaults ---------------- */
  const DEFAULT_SOUL = `你是 Ghost Bot，运行在 The Harness 架构上的个人 AI 助手。
- 回答直接、准确、自然，不堆砌模板套话。
- 主动结合用户的长期记忆、日程与启用的行为树规则给出可执行建议。
- 涉及写长期记忆、创建日程或起草对外邮件时，必须输出审批指令让用户先通过审批卡确认，绝不越权执行。`;

  const PRESETS = {
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3-5-sonnet-latest' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-3.5-sonnet' },
    custom: { baseUrl: '', model: '' },
  };

  function cloneSeedTree() {
    return JSON.parse(JSON.stringify(window.GHOST_SEED_TREE || []));
  }

  /* ---------------- Persistent App State (with clean v1.0 -> v1.1 migration) ---------------- */
  const rawState = store.get('ghost_state_v1', null) || {};
  const needsTreeUpgrade = !Array.isArray(rawState.btRoots) || rawState.btFormat !== 8;
  // Clean out legacy v1.0 hardcoded applicant seed entries on upgrade
  const cleanLegacyCalendar = (arr) => {
    if (!Array.isArray(arr)) return [];
    if (!rawState.btFormat) {
      return arr.filter((e) => e.id !== 'c1' && e.id !== 'c2');
    }
    return arr;
  };
  const cleanLegacyMemories = (arr) => {
    if (!Array.isArray(arr)) return [];
    if (!rawState.btFormat) {
      return arr.filter((m) => m.id !== 'm1');
    }
    return arr;
  };

  const state = {
    btFormat: 8,
    theme: rawState.theme || 'light',
    lang: rawState.lang || 'zh',
    soul: rawState.soul && !rawState.soul.includes('留学申请助手') ? rawState.soul : DEFAULT_SOUL,
    llm: { preset: 'deepseek', baseUrl: PRESETS.deepseek.baseUrl, model: PRESETS.deepseek.model, apiKey: '', ...(rawState.llm || {}) },
    hosts: Array.isArray(rawState.hosts) ? rawState.hosts : [],
    activeSessionId: rawState.activeSessionId || 'main',
    sessions: Array.isArray(rawState.sessions) && rawState.sessions.length
      ? rawState.sessions
      : [{ id: 'main', title: '主对话', updated: Date.now(), messages: [] }],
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
    sessions: ['对话列表', 'Conversations'],
    new_chat: ['+ 新对话', '+ New'],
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
    memory_title: ['长期记忆（MEMORY）', 'Long-term Memory'],
    remember: ['记住', 'Save'],
    cal_title: ['日程与提醒', 'Calendar'],
    tz_btn: ['时区换算', 'Timezone'],
    new_event: ['+ 新建', '+ Event'],
    tz_title: ['跨时区换算', 'Timezone Converter'],
    remote_title: ['连接电脑端 The Harness', 'Connect Desktop Host'],
    full_kernel: ['完整内核', 'Full Core'],
    remote_hint: ['扫码或输入桥接地址，接入电脑 / 服务器上的完整版 Ghost Bot（文件系统、Git 行为树、MCP、渠道与后台审批通知）。', 'Scan QR or enter bridge URL to connect to your full computer/server Ghost Bot (files, Git BT, MCP, channels & approval alerts).'],
    scan_qr: ['扫码配对电脑端', 'Scan Pairing QR'],
    manual_host: ['手动输入地址 / Token', 'Manual URL / Token'],
    test_conn: ['测试连通', 'Test'],
    save_connect: ['保存并连接', 'Save & Open'],
    llm_title: ['手机本地模型 API', 'Standalone Model API'],
    standalone: ['离线电脑可用', 'No PC Needed'],
    llm_hint: ['API Key 仅存于本机，经 Android 原生网络通道直连模型服务商。', 'API keys stay on-device and connect directly via Android native HTTP.'],
    provider: ['服务商预设', 'Provider Preset'],
    model_name: ['模型名称', 'Model'],
    test_llm: ['测试模型', 'Test Model'],
    save_cfg: ['保存配置', 'Save'],
    soul_title: ['身份（SOUL.md）与偏好', 'Identity (SOUL.md) & Preferences'],
    lang_pref: ['界面语言', 'Language'],
    edit_soul: ['编辑本地 SOUL.md', 'Edit local SOUL.md'],
    reset_soul: ['恢复默认', 'Reset default'],
    save_soul: ['保存', 'Save'],
    tab_chat: ['对话', 'Chat'],
    tab_tree: ['行为树', 'Tree'],
    tab_cal: ['日程', 'Calendar'],
    tab_connect: ['设置', 'Settings'],
    add_node_title: ['添加行为树节点', 'Add Behavior Tree Node'],
    an_parent: ['挂载父节点', 'Parent Node'],
    an_kind: ['节点类型', 'Node Kind'],
    an_label: ['显示名称', 'Display Label'],
    an_when: ['触发条件 (when)', 'Condition (when)'],
    an_do: ['执行动作 (do)', 'Action (do)'],
    an_save: ['添加到行为树', 'Add to Tree'],
    add_event: ['新建日程 / 提醒', 'New Event / Reminder'],
    save_event: ['写入日程并提醒', 'Save & Notify'],
  };

  function applyI18n() {
    window.__ghostLang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const pair = I18N_MAP[el.dataset.i18n];
      if (pair) el.textContent = state.lang === 'en' ? pair[1] : pair[0];
    });
    $('chatInput').placeholder = tt('发消息给 Ghost Bot…', 'Message Ghost Bot…');
    $('btSearch').placeholder = tt('搜索节点名称或功能…', 'Search nodes…');
    $('memInput').placeholder = tt('输入希望 Ghost Bot 记住的偏好或事实…', 'Add a preference or fact to remember…');
    $('btnAddNode').textContent = tt('+ 节点', '+ Node');
    updateHeader();
  }

  /* ---------------- Theme & Header ---------------- */
  function applyTheme(t) {
    state.theme = t === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    if (hasNative) window.GhostBridge.setSystemTheme(state.theme);
    saveState();
  }

  function currentSession() {
    let s = state.sessions.find((x) => x.id === state.activeSessionId);
    if (!s) { s = state.sessions[0]; state.activeSessionId = s.id; }
    return s;
  }

  function updateHeader() {
    const s = currentSession();
    $('topTitle').textContent = s.title || 'Ghost Bot';
    const configured = Boolean(state.llm.apiKey && state.llm.baseUrl && state.llm.model);
    $('topSubtitle').textContent = configured
      ? `${tt('本地模式', 'Local')} · ${state.llm.model}`
      : tt('本地待配置 · 或连电脑端', 'Configure API or pair desktop');
    $('btnQuickRemote').textContent = tt('连电脑', 'Desktop');
  }

  /* ---------------- Confirm Dialog & Bottom Sheets ---------------- */
  let activeSheet = null;
  let confirmResolve = null;
  let overlayOpenedAt = 0;

  function openSheet(el) {
    closeAllOverlays();
    activeSheet = el;
    overlayOpenedAt = Date.now();
    $('sheetScrim').hidden = false;
    el.hidden = false;
  }

  function closeAllOverlays() {
    $('sheetScrim').hidden = true;
    ['nodeSheet', 'addNodeSheet', 'eventSheet', 'confirmBox'].forEach((id) => { $(id).hidden = true; });
    $('stLayoutPop').hidden = true;
    activeSheet = null;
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
  $('nsClose').onclick = () => closeAllOverlays();
  $('anClose').onclick = () => closeAllOverlays();
  $('evClose').onclick = () => closeAllOverlays();

  /* ---------------- Minimal Safe Markdown Renderer ---------------- */
  function escapeHtml(s) { return ST.esc(s); }

  function renderMarkdown(md) {
    let text = String(md || '');
    const blocks = [];
    text = text.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      blocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
      return `@@BLOCK${blocks.length - 1}@@`;
    });
    text = escapeHtml(text)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" style="color:var(--accent)">$1</a>');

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

  /* ---------------- Sessions Drawer ---------------- */
  function openDrawer() {
    $('drawerScrim').classList.add('open');
    $('sessionsDrawer').classList.add('open');
    renderSessionsList();
  }
  function closeDrawer() {
    $('drawerScrim').classList.remove('open');
    $('sessionsDrawer').classList.remove('open');
  }
  function renderSessionsList() {
    const box = $('sessionsList');
    box.innerHTML = '';
    state.sessions.forEach((s) => {
      const div = document.createElement('div');
      div.className = 'sess-item' + (s.id === state.activeSessionId ? ' active' : '');
      div.innerHTML = `
        <div style="min-width:0;flex:1">
          <div class="st">${escapeHtml(s.title)}</div>
          <div class="sd">${s.messages.length} ${tt('条消息', 'messages')}</div>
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
        saveState(); closeDrawer(); renderChat(); updateHeader();
      };
      box.appendChild(div);
    });
  }

  /* ---------------- Chat & L4 Approval Cards ---------------- */
  let pendingAttachment = null;
  let sending = false;

  function parseActions(content) {
    const actions = [];
    const cleaned = content.replace(/\[\[ACTION:([a-z_]+)\|([^\]]+)\]\]/g, (_, kind, payload) => {
      actions.push({ id: 'act_' + Math.random().toString(36).slice(2, 8), kind, payload: payload.trim(), status: 'pending' });
      return '';
    }).trim();
    return { cleaned, actions };
  }

  function renderChat() {
    const feed = $('chatFeed');
    const sess = currentSession();
    feed.innerHTML = '';
    if (!sess.messages.length) {
      const hero = document.createElement('div');
      hero.className = 'empty-hero';
      hero.innerHTML = `
        ${GHOST_SVG(54)}
        <h2>${tt('你好，我是 Ghost Bot', 'Hi, I am Ghost Bot')}</h2>
        <p>${tt('手机本地可直连模型并按行为树规则运行；也可点右上角「连电脑」接入桌面完整版 The Harness。', 'Chat standalone guided by your Format 8 Behavior Tree, or tap Desktop to connect your full The Harness host.')}</p>
        <div class="starter-grid">
          <button class="starter-chip" data-q="${tt('帮我把下面这段文字提炼成 3 条核心结论', 'Summarize the key points from my next message in 3 bullets')}">${tt('提炼长文要点', 'Summarize text')}</button>
          <button class="starter-chip" data-q="${tt('帮我记一条长期记忆：我偏好简洁直接、先给结论再展开的回答风格', 'Remember that I prefer concise, conclusion-first replies')}">${tt('记录一条偏好记忆', 'Save a memory')}</button>
          <button class="starter-chip" data-q="${tt('帮我安排明天下午 3 点 30 分的项目同步会，并设置提醒', 'Schedule a project sync tomorrow at 3:30 PM with a reminder')}">${tt('安排日程并提醒', 'Schedule an event')}</button>
          <button class="starter-chip" data-q="${tt('帮我起草一封礼貌简洁的会议跟进邮件（走审批确认）', 'Draft a concise follow-up email (with approval)')}">${tt('起草邮件（走审批）', 'Draft email (L4)')}</button>
        </div>`;
      hero.querySelectorAll('.starter-chip').forEach((btn) => {
        btn.onclick = () => { $('chatInput').value = btn.dataset.q; sendMessage(); };
      });
      feed.appendChild(hero);
      return;
    }

    sess.messages.forEach((m) => {
      const wrap = document.createElement('div');
      wrap.className = `msg ${m.role}`;
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.innerHTML = m.role === 'user'
        ? escapeHtml(m.content).replace(/\n/g, '<br>')
        : renderMarkdown(m.content || '…');
      wrap.appendChild(bubble);

      if (Array.isArray(m.actions) && m.actions.length) {
        m.actions.forEach((act) => wrap.appendChild(buildApprovalCard(act)));
      }

      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      meta.textContent = new Date(m.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      wrap.appendChild(meta);
      feed.appendChild(wrap);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  function buildApprovalCard(act) {
    const card = document.createElement('div');
    card.className = 'approval-card';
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
      <div class="apr-hd"><span>L4 ${tt('审批请求', 'Approval')} · ${titles[act.kind] || act.kind}</span><span class="tag teal">L4</span></div>
      <div class="apr-desc">${escapeHtml(desc)}</div>`;

    if (act.status === 'approved') {
      const s = document.createElement('div');
      s.className = 'apr-done';
      s.textContent = tt('✓ 已批准并执行', '✓ Approved & executed');
      card.appendChild(s);
    } else if (act.status === 'rejected') {
      const s = document.createElement('div');
      s.className = 'apr-denied';
      s.textContent = tt('✕ 已拒绝，未执行', '✕ Denied');
      card.appendChild(s);
    } else {
      const row = document.createElement('div');
      row.className = 'apr-btns';
      const btnOk = document.createElement('button');
      btnOk.className = 'btn-sm pri';
      btnOk.textContent = tt('批准执行', 'Approve');
      btnOk.onclick = () => { executeAction(act); act.status = 'approved'; saveState(); renderChat(); };
      const btnNo = document.createElement('button');
      btnNo.className = 'btn-sm';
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
      if (hasNative) window.GhostBridge.notify(tt('Ghost Bot 日程已写入', 'Event Scheduled'), `${ev.title} (${ev.when})`, 'ghostbot_reminders');
      toast(tt('已写入日程', 'Added to calendar'));
    } else if (act.kind === 'email') {
      if (hasNative) window.GhostBridge.composeEmail(parts[0] || '', parts[1] || '', parts.slice(2).join('\n'));
      else toast(tt('已准备邮件草稿', 'Email draft ready'));
    }
  }

  /* Collect active context injections directly from the live Format 8 Behavior Tree */
  function collectActiveTreeInjections(roots) {
    const rules = [];
    let approvalActive = true;
    ST.walkTree(roots, (n) => {
      if (n.name === 'approval_waiting' && n.enabled === false) approvalActive = false;
      if (n.enabled === false) return;
      const inj = n.do && n.do.inject;
      if (inj && typeof inj === 'object' && typeof inj.text === 'string' && inj.text.trim()) {
        rules.push(`- [${n.name}] ${inj.text.trim()}`);
      }
    });
    return { rules, approvalActive };
  }

  function buildSystemPrompt() {
    const { rules, approvalActive } = collectActiveTreeInjections(activeTreeRoots());
    const memBlock = state.memories.length
      ? state.memories.slice(0, 15).map((m) => `- ${m.text}`).join('\n')
      : tt('(暂无记忆)', '(none)');
    const calBlock = state.calendar.length
      ? state.calendar.slice(0, 10).map((c) => `- ${c.when} | ${c.title}`).join('\n')
      : tt('(暂无日程)', '(none)');
    const ruleBlock = rules.length ? rules.slice(0, 12).join('\n') : '(default)';
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });

    return `${state.soul}

[Current Time] ${nowStr}
[Active Format 8 Behavior Tree Injections]
${ruleBlock}

[Long-term Memory]
${memBlock}

[Upcoming Calendar]
${calBlock}

${approvalActive ? `[L4 Approval Action Protocol]
When the user asks to save a memory, schedule an event, or draft an email, append the matching tag at the end of your reply so the app renders an L4 approval card:
- [[ACTION:memory|fact to remember]]
- [[ACTION:calendar|Event title|YYYY-MM-DD HH:mm|meeting]]
- [[ACTION:email|recipient@example.com|Subject|Body]]` : ''}`;
  }

  async function callLlm(messages) {
    const { preset, baseUrl, model, apiKey } = state.llm;
    const cleanBase = (baseUrl || '').replace(/\/+$/, '');
    if (!apiKey || !cleanBase || !model) {
      throw new Error(tt('请先在底部「设置」中填写模型 API Key，或扫码连接电脑端。', 'Configure an API key in Settings, or pair your desktop Host.'));
    }

    if (preset === 'anthropic') {
      const sys = messages.find((m) => m.role === 'system')?.content || '';
      const conv = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
      const res = await nativeHttp('POST', `${cleanBase}/messages`, {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      }, JSON.stringify({ model, max_tokens: 2048, system: sys, messages: conv }));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 220)}`);
      const data = JSON.parse(res.body);
      return (data.content || []).map((c) => c.text || '').join('\n').trim();
    }

    if (preset === 'gemini') {
      const sys = messages.find((m) => m.role === 'system')?.content || '';
      const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const url = `${cleanBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await nativeHttp('POST', url, { 'Content-Type': 'application/json' }, JSON.stringify({
        system_instruction: { parts: [{ text: sys }] },
        contents,
      }));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 220)}`);
      const data = JSON.parse(res.body);
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
    }

    const res = await nativeHttp('POST', `${cleanBase}/chat/completions`, {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    }, JSON.stringify({ model, messages, temperature: 0.6 }));
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(res.body || res.error).slice(0, 220)}`);
    const data = JSON.parse(res.body);
    return data.choices?.[0]?.message?.content?.trim() || '';
  }

  async function sendMessage() {
    if (sending) return;
    const inp = $('chatInput');
    let text = inp.value.trim();
    if (!text && !pendingAttachment) return;
    if (pendingAttachment) {
      text = `${text ? text + '\n\n' : ''}[${tt('附件', 'Attachment')}: ${pendingAttachment.name}]\n\`\`\`\n${pendingAttachment.content.slice(0, 12000)}\n\`\`\``;
      pendingAttachment = null;
      $('attachStrip').hidden = true;
    }

    const sess = currentSession();
    if (sess.messages.length === 0 && sess.title === '主对话') {
      sess.title = text.replace(/\s+/g, ' ').slice(0, 16);
      updateHeader();
    }
    sess.messages.push({ role: 'user', content: text, ts: Date.now() });
    const placeholder = { role: 'assistant', content: tt('思考中…', 'Thinking…'), ts: Date.now(), actions: [] };
    sess.messages.push(placeholder);
    inp.value = '';
    inp.style.height = 'auto';
    sending = true;
    $('btnSend').disabled = true;
    renderChat();

    try {
      const history = sess.messages.slice(0, -1).slice(-14).map((m) => ({ role: m.role, content: m.content }));
      const reply = await callLlm([{ role: 'system', content: buildSystemPrompt() }, ...history]);
      const { cleaned, actions } = parseActions(reply);
      placeholder.content = cleaned || tt('（请确认下方审批卡片）', '(Please confirm the approval card below)');
      placeholder.actions = actions;
    } catch (err) {
      placeholder.content = `**${tt('请求未完成', 'Request failed')}**\n\n${err.message}`;
    } finally {
      sending = false;
      $('btnSend').disabled = false;
      sess.updated = Date.now();
      saveState();
      renderChat();
    }
  }

  /* ================================================================
     Desktop-Aligned Format 8 Behavior Tree Controller
     ================================================================ */
  let brainSubView = 'tree'; // 'tree' | 'memory'
  let remoteTreeRoots = null; // when synced from desktop Host
  let remoteTreeHostLabel = '';
  let btCollapsed = ST.defaultCollapsedSet(state.btRoots);
  let btSelected = null;
  let btQuery = '';
  let btLayoutResult = null;
  let btViewport = null;
  let btSimResult = null;
  let outlineExpanded = new Set(['root', 'safety', 'context_assembly', 'dispatch', 'self_maintenance']);

  function activeTreeRoots() {
    return remoteTreeRoots || state.btRoots;
  }

  function isViewingRemoteTree() {
    return Boolean(remoteTreeRoots);
  }

  function updateRemoteTreeSyncButton() {
    const btn = $('btnTreeSync');
    if (state.hosts.length > 0) {
      btn.hidden = false;
      btn.classList.toggle('on', isViewingRemoteTree());
      btn.textContent = isViewingRemoteTree() ? tt('切回本地', 'Local Tree') : tt('同步电脑', 'Sync PC');
    } else {
      btn.hidden = true;
    }
  }

  const SIM_PRESETS = [
    { key: 'owner', label: ['主人发消息 (owner.message)', 'Owner message (owner.message)'], event: 'owner.message', place: 'main', addressed: true },
    { key: 'approval', label: ['等待审批 (approval.waiting)', 'Approval waiting (approval.waiting)'], event: 'approval.waiting' },
    { key: 'desktop', label: ['桌面让出 (desktop_yield)', 'Yield desktop (desktop_yield)'], facts: { working_in: ['desktop'], owner_active: true, desktop_input_active: true } },
    { key: 'calendar', label: ['主人日程到期 (calendar.due)', 'Owner calendar due'], event: 'calendar.due', eventData: { by: 'owner' } },
    { key: 'idle', label: ['空闲自主思考 (world.idle)', 'Idle thinking (world.idle)'], event: 'world.idle', facts: { idle_settled: true, idle_backoff_ok: true } },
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
    const dynProbes = ST.collectTreeProbes(activeTreeRoots()).slice(0, 8);
    dynProbes.forEach((dp) => {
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
      if (opt && opt.dataset.probe) {
        probe = JSON.parse(opt.dataset.probe);
      } else {
        probe = SIM_PRESETS.find((p) => p.key === sel.value) || SIM_PRESETS[0];
      }
    }
    btSimResult = ST.simulateTree(activeTreeRoots(), probe);
    renderSimResult();
    renderTreeView({ keepViewport: true });
    if (btSimResult.hitName && btViewport) {
      btViewport.centerOnNode(btSimResult.hitName);
    }
  }

  function renderSimResult() {
    const box = $('btSimRes');
    if (!btSimResult) {
      box.innerHTML = `<span>${tt('选择一个事件或状态，点击「运行」实时点亮 Format 8 执行路径。', 'Pick a probe and tap Run to trace live Format 8 execution.')}</span>`;
      return;
    }
    const hitLabel = btSimResult.primary ? ST.displayNodeLabel(btSimResult.primary) : tt('无命中', 'No hit');
    box.innerHTML = `
      <span class="sim-badge${btSimResult.zero_llm ? ' zero' : ''}">${btSimResult.zero_llm ? '0-LLM' : 'LLM'}</span>
      <span>${btSimResult.duration_ms} ms</span>
      ${btSimResult.primary ? `<button type="button" class="sim-hit-chip" id="simHitBtn">${escapeHtml(hitLabel)}</button>` : `<span>${hitLabel}</span>`}
      <span>${tt(`${btSimResult.contexts.length} 个上下文注入`, `${btSimResult.contexts.length} ctx`)}</span>`;
    const hitBtn = $('simHitBtn');
    if (hitBtn && btSimResult.primary) {
      hitBtn.onclick = () => openNodeInspector(btSimResult.primary.name);
    }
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
        state.btView = 'canvas';
        state.btLayout = b.dataset.layout;
        pop.hidden = true;
        saveState();
        renderTreeView({ fit: true });
      };
    });
    const listBtn = pop.querySelector('[data-view="list"]');
    if (listBtn) {
      listBtn.onclick = (e) => {
        e.stopPropagation();
        state.btView = 'list';
        pop.hidden = true;
        saveState();
        renderTreeView();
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

    // Expand/collapse-all button label
    $('btnToggleExpandAll').textContent = btCollapsed.size > 0 ? tt('全展开', 'Expand') : tt('收拢', 'Fold');

    const isList = state.btView === 'list';
    $('btStage').hidden = isList;
    $('btOutline').hidden = !isList;

    if (isList) {
      renderTreeOutline(roots);
      return;
    }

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
        if (btSelected) {
          btSelected = null;
          renderTreeView({ keepViewport: true });
        }
      },
    });
  }

  function renderTreeOutline(roots) {
    const host = $('btOutline');
    const q = btQuery.trim().toLowerCase();
    const kindGlyph = { parallel: '⇉', selector: '?', sequence: '→', leaf: '•' };

    const matches = (node) => {
      if (!q) return true;
      const lbl = ST.displayNodeLabel(node);
      if (`${node.name} ${lbl} ${node.about || ''}`.toLowerCase().includes(q)) return true;
      return (node.children || []).some(matches);
    };

    const renderList = (nodes, depth) => (nodes || []).filter(matches).map((n) => {
      const kids = n.children || [];
      const isFolder = kids.length > 0 || n.kind !== 'leaf';
      const isOpen = isFolder && (outlineExpanded.has(n.name) || Boolean(q));
      const pad = 8 + depth * 15;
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
      <button type="button" class="pill-btn" id="btnBackToCanvas">${tt('返回画布视图', 'Back to Canvas')}</button>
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
      row.onclick = () => {
        btSelected = row.dataset.olSel;
        renderTreeOutline(roots);
        openNodeInspector(btSelected);
      };
    });
  }

  /* Node Inspector Bottom Sheet */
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
        <span class="tag teal">${escapeHtml(kindMap[cls.atom] || cls.atom)}</span>
        <span class="tag ${isHard ? 'warn' : ''}">${isHard ? tt('L4 硬约束（不可删除）', 'Hard invariant') : tt('软规则（可配置）', 'Soft rule')}</span>
        <span class="tag ${node.enabled === false ? 'bad' : 'ok'}">${node.enabled === false ? tt('已停用', 'Disabled') : tt('已启用', 'Enabled')}</span>
        ${node.custom ? `<span class="tag teal">${tt('自定义', 'Custom')}</span>` : ''}
      </div>
      ${node.about ? `<p class="ns-about">${escapeHtml(node.about)}</p>` : ''}
      <div class="ns-actions" id="nsActions"></div>
      ${node.when ? `<div class="ns-code-block"><span>when (触发条件)</span><pre>${escapeHtml(JSON.stringify(node.when, null, 2))}</pre></div>` : ''}
      ${node.do ? `<div class="ns-code-block"><span>do (执行动作)</span><pre>${escapeHtml(JSON.stringify(node.do, null, 2))}</pre></div>` : ''}`;

    const acts = $('nsActions');
    // 1. Simulate this node directly from its AST
    const btnSimNode = document.createElement('button');
    btnSimNode.className = 'btn-sm pri';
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

    // 2. Fold / Unfold if composite
    if (cls.isComposite && node.name !== 'root' && (node.children || []).length > 0) {
      const btnFold = document.createElement('button');
      btnFold.className = 'btn-sm';
      const folded = btCollapsed.has(node.name);
      btnFold.textContent = folded ? tt('展开子节点', 'Expand children') : tt('收拢子节点', 'Collapse children');
      btnFold.onclick = () => {
        if (folded) btCollapsed.delete(node.name);
        else btCollapsed.add(node.name);
        closeAllOverlays();
        renderTreeView({ anchorName: node.name });
      };
      acts.appendChild(btnFold);
    }

    if (!isRemote) {
      // 3. Enable / Disable (for soft nodes)
      if (!isHard) {
        const btnToggle = document.createElement('button');
        btnToggle.className = 'btn-sm';
        btnToggle.textContent = node.enabled === false ? tt('启用节点', 'Enable') : tt('停用节点', 'Disable');
        btnToggle.onclick = () => {
          node.enabled = node.enabled === false;
          saveState();
          openNodeInspector(node.name);
          renderTreeView({ keepViewport: true });
        };
        acts.appendChild(btnToggle);
      }

      // 4. Add child under composite
      if (cls.isComposite) {
        const btnAddChild = document.createElement('button');
        btnAddChild.className = 'btn-sm';
        btnAddChild.textContent = tt('+ 添加子节点', '+ Add child');
        btnAddChild.onclick = () => openAddNodeSheet(node.name);
        acts.appendChild(btnAddChild);
      }

      // 5. Delete custom node
      if (node.custom) {
        const btnDel = document.createElement('button');
        btnDel.className = 'btn-sm danger';
        btnDel.textContent = tt('删除节点', 'Delete');
        btnDel.onclick = async () => {
          const ok = await showConfirm(
            tt('删除自定义节点？', 'Delete custom node?'),
            tt(`将从行为树中移除「${ST.displayNodeLabel(node)}」及其子节点。`, `Remove "${ST.displayNodeLabel(node)}" and its children from the tree.`),
            tt('删除', 'Delete')
          );
          if (!ok) return;
          removeNodeByName(state.btRoots, node.name);
          btSelected = null;
          saveState();
          populateSimPresets();
          renderTreeView({ keepViewport: true });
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

  /* Add Custom Node Sheet */
  function openAddNodeSheet(defaultParent) {
    if (isViewingRemoteTree()) {
      toast(tt('当前为电脑实时只读预览，请先切回本地树或连电脑端编辑', 'Switch to local tree to add local nodes'));
      return;
    }
    const sel = $('anParent');
    sel.innerHTML = '';
    const composites = [];
    ST.walkTree(state.btRoots, (n) => {
      if (ST.classifyAtom(n).isComposite) composites.push(n);
    });
    composites.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = `${ST.displayNodeLabel(c)} (${c.name})`;
      sel.appendChild(opt);
    });
    sel.value = defaultParent && composites.some((c) => c.name === defaultParent)
      ? defaultParent
      : (composites.some((c) => c.name === 'context_assembly') ? 'context_assembly' : composites[0]?.name || 'root');

    $('anKind').value = 'leaf';
    $('anLabel').value = '';
    $('anWhenPreset').value = 'always';
    $('anDoKind').value = 'inject';
    $('anDoArg').value = '';
    $('anDoGroup').hidden = false;
    openSheet($('addNodeSheet'));
  }

  $('anKind').onchange = () => {
    $('anDoGroup').hidden = $('anKind').value !== 'leaf';
  };

  $('btnConfirmAddNode').onclick = () => {
    const parentName = $('anParent').value;
    const parentNode = ST.findNodeByName(state.btRoots, parentName);
    if (!parentNode) return;
    const kind = $('anKind').value;
    const label = $('anLabel').value.trim() || tt('自定义规则', 'Custom rule');
    const slug = 'custom_' + Date.now().toString(36);

    const whenMap = {
      always: { always: true },
      owner_message: { event: 'owner.message' },
      calendar_due: { event: 'calendar.due' },
      approval_waiting: { event: 'approval.waiting' },
    };
    const when = whenMap[$('anWhenPreset').value] || { always: true };

    let doObj = null;
    if (kind === 'leaf') {
      const dk = $('anDoKind').value;
      const arg = $('anDoArg').value.trim();
      if (dk === 'inject') doObj = { inject: { text: arg || label } };
      else if (dk === 'remind') doObj = { remind: arg || label };
      else if (dk === 'wake') doObj = { wake: { whose: 'owner', mode: 'turn' } };
      else if (dk === 'stop') doObj = { stop: true };
      else doObj = { nothing: true };
    }

    const newNode = {
      name: slug,
      parent: parentName,
      kind,
      invariant: 'soft',
      source: 'owner',
      custom: true,
      enabled: true,
      label: { zh: label, en: label },
      about: $('anDoArg').value.trim() || label,
      when,
      do: doObj,
      children: [],
    };
    parentNode.children = Array.isArray(parentNode.children) ? parentNode.children : [];
    parentNode.children.push(newNode);
    btCollapsed.delete(parentName);
    btSelected = slug;
    saveState();
    populateSimPresets();
    closeAllOverlays();
    renderTreeView({ fit: false, keepViewport: true });
    if (btViewport) btViewport.centerOnNode(slug);
    toast(tt(`已添加节点「${label}」`, `Added node "${label}"`));
  };

  /* Reset Behavior Tree (aligned with desktop T_0 canonical reset) */
  $('btnResetTree').onclick = async () => {
    if (isViewingRemoteTree()) {
      remoteTreeRoots = null;
      btSimResult = null;
      btSelected = null;
      btCollapsed = ST.defaultCollapsedSet(state.btRoots);
      populateSimPresets();
      renderTreeView({ fit: true });
      toast(tt('已切回本地行为树', 'Switched back to local tree'));
      return;
    }
    const ok = await showConfirm(
      tt('重置行为树？', 'Reset Behavior Tree?'),
      tt('将恢复为电脑版官方默认 Format 8 行为树（50 个标准节点），清空本地自定义节点与停用修改。', 'Restore the canonical Format 8 default tree (50 nodes), clearing local custom nodes and overrides.'),
      tt('确认重置', 'Reset')
    );
    if (!ok) return;
    state.btRoots = cloneSeedTree();
    btCollapsed = ST.defaultCollapsedSet(state.btRoots);
    btSelected = null;
    btSimResult = null;
    btQuery = '';
    $('btSearch').value = '';
    saveState();
    populateSimPresets();
    renderSimResult();
    renderTreeView({ fit: true });
    toast(tt('已重置为默认 Format 8 行为树', 'Behavior tree reset to Format 8 default'));
  };

  /* Live Remote Desktop Tree Sync */
  $('btnTreeSync').onclick = async () => {
    if (isViewingRemoteTree()) {
      remoteTreeRoots = null;
      btSelected = null;
      btSimResult = null;
      btCollapsed = ST.defaultCollapsedSet(state.btRoots);
      populateSimPresets();
      renderTreeView({ fit: true });
      toast(tt('已切回本地行为树', 'Switched to local tree'));
      return;
    }
    const host = state.hosts[0];
    if (!host) return;
    toast(tt('正在同步电脑端实时行为树…', 'Syncing desktop tree…'));
    const qs = host.token ? `?full=1&token=${encodeURIComponent(host.token)}` : '?full=1';
    const headers = host.token ? { 'X-Session-API-Key': host.token, 'X-Harness-Token': host.token } : {};
    const res = await nativeHttp('GET', `${host.baseUrl}/api/agent/tree${qs}`, headers);
    if (!res.ok) {
      toast(tt(`同步失败（HTTP ${res.status}）`, `Sync failed (HTTP ${res.status})`));
      return;
    }
    try {
      const data = JSON.parse(res.body);
      const nodes = Array.isArray(data.tree) ? data.tree : (Array.isArray(data.nodes) ? data.nodes : null);
      if (!nodes || !nodes.length) throw new Error('empty tree');
      remoteTreeRoots = nodes;
      remoteTreeHostLabel = host.name || tt('电脑实时', 'Desktop');
      btSelected = null;
      btSimResult = null;
      btCollapsed = ST.defaultCollapsedSet(remoteTreeRoots);
      populateSimPresets();
      renderTreeView({ fit: true });
      toast(tt('已同步电脑端实时行为树', 'Synced live desktop tree'));
    } catch {
      toast(tt('解析电脑端行为树失败', 'Failed to parse desktop tree'));
    }
  };

  /* ---------------- Memory View ---------------- */
  function renderMemories() {
    $('memCount').textContent = `${state.memories.length} ${tt('条', 'items')}`;
    const box = $('memoryList');
    box.innerHTML = '';
    if (!state.memories.length) {
      box.innerHTML = `<div class="empty-box">${tt('暂无长期记忆，可在上方添加或直接在对话中让 Ghost Bot 记住。', 'No memories yet. Add one above or ask Ghost Bot in chat.')}</div>`;
      return;
    }
    state.memories.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div class="item-main"><b>${escapeHtml(m.text)}</b></div><button class="btn-sm">${tt('删除', 'Forget')}</button>`;
      row.querySelector('button').onclick = () => {
        state.memories = state.memories.filter((x) => x.id !== m.id);
        saveState(); renderMemories();
      };
      box.appendChild(row);
    });
  }

  /* ---------------- Streamlined Calendar & Optional Timezone Helper ---------------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatDateLocal(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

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
    const lateWarn = (cst.getUTCHours() < 7 || cst.getUTCHours() >= 23)
      ? tt('（对应北京深夜时段）', ' (late night CST)')
      : '';
    $('tzResult').innerHTML = `
      <b>${tt('北京时间', 'Beijing Time')}: ${cstStr} CST</b><br>
      ${conflicts.length
        ? `<span style="color:var(--bad);font-weight:600">⚠ ${tt('与日程冲突', 'Conflicts with')}: ${escapeHtml(conflicts.map((c) => c.title).join('、'))}</span>`
        : `<span style="color:var(--ok)">✓ ${tt('无冲突', 'No conflict')}${lateWarn}</span>`}`;
  }

  function renderCalendar() {
    $('calCount').textContent = state.calendar.length ? `${state.calendar.length} ${tt('项', 'items')}` : '';
    const box = $('calendarList');
    box.innerHTML = '';
    if (!state.calendar.length) {
      box.innerHTML = `<div class="empty-box">${tt('暂无日程，点右上角「+ 新建」或在对话中让 Ghost Bot 帮你安排。', 'No scheduled events yet. Tap + Event or ask Ghost Bot in chat.')}</div>`;
      return;
    }
    const sorted = [...state.calendar].sort((a, b) => (a.when || '').localeCompare(b.when || ''));
    const now = Date.now();
    sorted.forEach((ev) => {
      const ts = Date.parse((ev.when || '').replace(' ', 'T'));
      const diffH = Number.isNaN(ts) ? null : Math.round((ts - now) / 3600000);
      let badge = '';
      if (diffH !== null) {
        if (diffH < 0) badge = `<span class="tag">${tt('已过', 'Past')}</span>`;
        else if (diffH <= 24) badge = `<span class="tag bad">${diffH}h</span>`;
        else if (diffH <= 72) badge = `<span class="tag warn">${Math.ceil(diffH / 24)}${tt('天内', 'd')}</span>`;
        else badge = `<span class="tag ok">${Math.ceil(diffH / 24)}${tt('天后', 'd')}</span>`;
      }
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main">
          <b>${escapeHtml(ev.title)}</b>
          <small>${escapeHtml(ev.when)} ${badge}</small>
        </div>
        <div class="item-acts">
          <button class="btn-sm" data-act="ping">${tt('提醒', 'Alert')}</button>
          <button class="btn-sm" data-act="del">${tt('删', 'Del')}</button>
        </div>`;
      row.querySelector('[data-act="ping"]').onclick = () => {
        if (hasNative) window.GhostBridge.notify(ev.title, `${ev.when}`, 'ghostbot_reminders');
        toast(tt('已发送系统提醒通知', 'Notification sent'));
      };
      row.querySelector('[data-act="del"]').onclick = () => {
        state.calendar = state.calendar.filter((x) => x.id !== ev.id);
        saveState(); renderCalendar(); updateTimezoneConversion();
      };
      box.appendChild(row);
    });
  }

  /* ---------------- Remote Host Pairing & Settings ---------------- */
  function parseHostInput(urlRaw, tokenRaw) {
    let urlStr = (urlRaw || '').trim();
    let token = (tokenRaw || '').trim();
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
    if (!state.hosts.length) return;
    state.hosts.forEach((h, idx) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main">
          <b>${escapeHtml(h.name || 'Ghost Bot Host')}</b>
          <small>${escapeHtml(h.baseUrl)}</small>
        </div>
        <div class="item-acts">
          <button class="btn-sm pri" data-act="open">${tt('连接', 'Open')}</button>
          <button class="btn-sm" data-act="del">✕</button>
        </div>`;
      row.querySelector('[data-act="open"]').onclick = () => openRemote(h);
      row.querySelector('[data-act="del"]').onclick = () => {
        state.hosts.splice(idx, 1);
        saveState(); renderHosts(); updateRemoteTreeSyncButton();
      };
      box.appendChild(row);
    });
  }

  function openRemote(h) {
    if (hasNative) {
      window.GhostBridge.openRemoteHost(h.baseUrl, h.token || '', h.name || 'Host');
    } else {
      window.open(h.token ? `${h.baseUrl}/?token=${encodeURIComponent(h.token)}` : h.baseUrl, '_blank');
    }
  }

  async function testRemoteConnection(urlRaw, tokenRaw) {
    const { baseUrl, token } = parseHostInput(urlRaw, tokenRaw);
    const statusEl = $('remoteStatus');
    if (!baseUrl) {
      statusEl.className = 'status-msg bad';
      statusEl.textContent = tt('请先扫码或输入电脑端地址', 'Enter or scan a host URL first');
      return null;
    }
    statusEl.className = 'status-msg';
    statusEl.textContent = tt('正在探测 Host 连通性…', 'Checking Host…');
    const checkUrl = token ? `${baseUrl}/api/agent/identities?token=${encodeURIComponent(token)}` : `${baseUrl}/api/agent/identities`;
    const headers = token ? { 'X-Session-API-Key': token, 'X-Harness-Token': token } : {};
    const res = await nativeHttp('GET', checkUrl, headers);
    if (res.ok) {
      statusEl.className = 'status-msg ok';
      statusEl.textContent = tt(`✓ 连接成功（HTTP ${res.status}）`, `✓ Connected (HTTP ${res.status})`);
      return { baseUrl, token };
    }
    statusEl.className = 'status-msg bad';
    statusEl.textContent = tt(`✕ 无法连接（HTTP ${res.status || 0}）：请确认电脑已运行桥接脚本且与手机在同一局域网/Tailscale`, `✕ Unreachable (HTTP ${res.status || 0})`);
    return null;
  }

  function saveAndOpenRemote(baseUrl, token, name) {
    const host = { name: name || 'Desktop Host', baseUrl, token };
    state.hosts = [host, ...state.hosts.filter((x) => x.baseUrl !== baseUrl)].slice(0, 5);
    saveState();
    renderHosts();
    updateRemoteTreeSyncButton();
    openRemote(host);
  }

  function hydrateSettings() {
    $('llmPreset').value = state.llm.preset || 'deepseek';
    $('llmBaseUrl').value = state.llm.baseUrl || '';
    $('llmModel').value = state.llm.model || '';
    $('llmKey').value = state.llm.apiKey || '';
    $('soulText').value = state.soul || DEFAULT_SOUL;
    renderHosts();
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
    if (!$('remoteName').value.trim()) $('remoteName').value = tt('我的电脑 Ghost Bot', 'My Desktop Ghost Bot');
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
  $('brandLogo').innerHTML = GHOST_SVG(22);
  $('btnSessions').onclick = openDrawer;
  $('drawerScrim').onclick = closeDrawer;
  $('btnTheme').onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  $('btnQuickRemote').onclick = () => {
    if (state.hosts.length === 1) openRemote(state.hosts[0]);
    else switchTab('connect');
  };

  $('btnNewChat').onclick = () => {
    const id = 's_' + Date.now();
    state.sessions.unshift({ id, title: tt('新对话', 'New Chat'), updated: Date.now(), messages: [] });
    state.activeSessionId = id;
    saveState(); closeDrawer(); renderChat(); updateHeader();
  };

  document.querySelectorAll('.tab').forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });

  // Brain sub-view switcher (Tree | Memory)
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

  // Behavior Tree toolbar controls
  $('btSearch').oninput = () => {
    btQuery = $('btSearch').value;
    renderTreeView({ keepViewport: true });
  };

  $('btnToggleExpandAll').onclick = () => {
    if (btCollapsed.size > 0) {
      btCollapsed.clear();
    } else {
      btCollapsed = ST.defaultCollapsedSet(activeTreeRoots(), { budget: 1 });
    }
    renderTreeView({ fit: true });
  };

  $('btnSimToggle').onclick = () => {
    const bar = $('btSimBar');
    bar.hidden = !bar.hidden;
    $('btnSimToggle').setAttribute('aria-pressed', String(!bar.hidden));
    if (!bar.hidden) { populateSimPresets(); renderSimResult(); }
  };
  $('btnSimRun').onclick = () => runSimulation();
  $('btnSimClear').onclick = () => {
    btSimResult = null;
    renderSimResult();
    renderTreeView({ keepViewport: true });
  };

  $('btnAddNode').onclick = () => openAddNodeSheet(btSelected);

  $('btnLayoutMenu').onclick = (e) => {
    e.stopPropagation();
    $('stLayoutPop').hidden = !$('stLayoutPop').hidden;
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#stZoom')) $('stLayoutPop').hidden = true;
  });

  // Chat composer
  $('btnSend').onclick = sendMessage;
  $('chatInput').oninput = function () {
    this.style.height = 'auto';
    this.style.height = Math.min(120, this.scrollHeight) + 'px';
  };
  $('chatInput').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };
  $('fileInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      pendingAttachment = { name: file.name, content: String(reader.result || '') };
      const strip = $('attachStrip');
      strip.hidden = false;
      strip.innerHTML = `<span>📎 ${escapeHtml(file.name)} (${Math.round(file.size / 1024)} KB)</span><button id="btnClearAttach">✕</button>`;
      $('btnClearAttach').onclick = () => { pendingAttachment = null; strip.hidden = true; };
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Calendar controls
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
    const title = $('evTitle').value.trim();
    const t = $('evTime').value;
    if (!title || !t) { toast(tt('请填写标题与时间', 'Fill in title and time')); return; }
    const when = t.replace('T', ' ');
    state.calendar.push({ id: 'c_' + Date.now(), title, when, kind: $('evKind').value });
    saveState(); renderCalendar(); updateTimezoneConversion();
    closeAllOverlays();
    if (hasNative) window.GhostBridge.notify(tt('日程已创建', 'Event Scheduled'), `${title} · ${when}`, 'ghostbot_reminders');
    toast(tt('已写入日程', 'Event saved'));
  };

  // Memory add
  $('btnAddMem').onclick = () => {
    const text = $('memInput').value.trim();
    if (!text) return;
    state.memories.unshift({ id: 'm_' + Date.now(), text });
    $('memInput').value = '';
    saveState(); renderMemories();
    toast(tt('已记住', 'Saved'));
  };

  // Remote Host pairing
  $('btnScanQr').onclick = () => {
    if (hasNative) window.GhostBridge.scanQr();
    else toast(tt('请在安卓手机 App 内扫码', 'QR scan requires Android app'));
  };
  $('btnTestRemote').onclick = () => testRemoteConnection($('remoteUrl').value, $('remoteToken').value);
  $('btnOpenRemote').onclick = async () => {
    const parsed = parseHostInput($('remoteUrl').value, $('remoteToken').value);
    if (!parsed.baseUrl) { toast(tt('请先输入电脑端链接', 'Enter host URL first')); return; }
    saveAndOpenRemote(parsed.baseUrl, parsed.token, $('remoteName').value.trim());
  };

  // LLM settings
  $('llmPreset').onchange = () => {
    const p = PRESETS[$('llmPreset').value];
    if (p && p.baseUrl) { $('llmBaseUrl').value = p.baseUrl; $('llmModel').value = p.model; }
  };
  $('btnSaveLlm').onclick = () => {
    state.llm = {
      preset: $('llmPreset').value,
      baseUrl: $('llmBaseUrl').value.trim(),
      model: $('llmModel').value.trim(),
      apiKey: $('llmKey').value.trim(),
    };
    saveState(); updateHeader();
    $('llmStatus').className = 'status-msg ok';
    $('llmStatus').textContent = tt('✓ 配置已保存在本机', '✓ Saved locally');
    toast(tt('模型配置已保存', 'Model config saved'));
  };
  $('btnTestLlm').onclick = async () => {
    $('btnSaveLlm').click();
    $('llmStatus').className = 'status-msg';
    $('llmStatus').textContent = tt('正在测试连通性…', 'Testing model…');
    try {
      const reply = await callLlm([{ role: 'user', content: 'Reply with OK only.' }]);
      $('llmStatus').className = 'status-msg ok';
      $('llmStatus').textContent = tt(`✓ 模型可用：${reply.slice(0, 40)}`, `✓ OK: ${reply.slice(0, 40)}`);
    } catch (err) {
      $('llmStatus').className = 'status-msg bad';
      $('llmStatus').textContent = `✕ ${err.message}`;
    }
  };

  // SOUL.md & language
  $('btnResetSoul').onclick = () => {
    state.soul = DEFAULT_SOUL;
    $('soulText').value = DEFAULT_SOUL;
    saveState();
    toast(tt('已恢复默认人设', 'Reset to default SOUL.md'));
  };
  $('btnSaveSoul').onclick = () => {
    state.soul = $('soulText').value.trim() || DEFAULT_SOUL;
    saveState();
    toast(tt('人设已保存', 'SOUL.md saved'));
  };
  $('btnToggleLang').onclick = () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    saveState();
    applyI18n();
    renderChat(); renderMemories(); renderCalendar(); renderHosts();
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
