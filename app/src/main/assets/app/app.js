(() => {
  'use strict';

  const BODY_D = 'M41.50 56.74 A26.5 26.5 0 1 1 48.69 52.58 C48.61 52.70 48.24 53.13 48.20 53.26 C48.16 53.40 47.65 53.66 48.46 53.41 C49.26 53.16 52.04 52.05 53.05 51.76 C54.07 51.46 54.10 51.62 54.55 51.66 C54.99 51.70 55.38 51.84 55.72 51.99 C56.06 52.14 56.31 52.33 56.58 52.58 C56.84 52.82 56.85 52.61 57.31 53.48 C57.76 54.34 58.95 57.04 59.28 57.75 C59.10 57.65 58.78 57.62 58.22 57.11 C57.66 56.60 56.46 55.18 55.94 54.71 C55.41 54.24 55.47 54.28 55.08 54.30 C54.69 54.32 54.56 54.24 53.58 54.82 C52.61 55.40 50.25 57.18 49.20 57.79 C48.15 58.41 47.96 58.41 47.28 58.51 C46.60 58.61 45.93 58.68 45.14 58.40 C44.36 58.12 43.19 57.10 42.58 56.83 C41.97 56.55 41.68 56.75 41.50 56.74 Z M23.4 23.2 A1.6 1.6 0 0 1 25.0 24.8 V37.2 A1.6 1.6 0 0 1 23.4 38.8 A1.6 1.6 0 0 1 21.8 37.2 V24.8 A1.6 1.6 0 0 1 23.4 23.2 Z M40.6 23.2 A1.6 1.6 0 0 1 42.2 24.8 V37.2 A1.6 1.6 0 0 1 40.6 38.8 A1.6 1.6 0 0 1 39.0 37.2 V24.8 A1.6 1.6 0 0 1 40.6 23.2 Z';
  const ghostLogoSvg = (c = 'currentColor') => `<svg viewBox="0 0 64 64"><path fill="${c}" fill-rule="evenodd" d="${BODY_D}"/></svg>`;

  const HAS_NATIVE = typeof window.GhostBridge === 'object' && window.GhostBridge !== null;

  /* ---------------- Persistent State ---------------- */
  const STORE_KEY = 'ghostbot_android_v1';
  const DEFAULT_SOUL = `你是 Ghost Bot，一个冷静、靠谱、讲大白话的私人常驻助手（The Harness）。
原则：
1. 回答直接清晰，不堆套话，不编造事实或数据。
2. 需要帮主人记长期记忆、安排日程或起草邮件时，可在回复末尾附带结构化动作标签（会自动弹出审批卡由主人点同意后才执行）：
   - 记住信息：[[ACTION:memory|要记住的一句话]]
   - 写入日程：[[ACTION:calendar|标题|YYYY-MM-DDTHH:MM|interview或deadline或prep]]
   - 起草邮件：[[ACTION:email|收件人邮箱|邮件主题|邮件正文]]
3. 发任何对外消息前必须先经主人确认。`;

  const APPLICANT_SOUL = `你是 Ghost Bot「申请助手 (Applicant Copilot)」，专门协助硕博与科研实习申请者处理材料、导师定位与风评参考、跨时区面试预约和面试 PPT 策划。
原则：
1. 严禁编造 GPA、论文指标或未经核实的导师传闻；点评导师风评时必须说明仅作公开参考并提醒联系在读学生二次确认。
2. 涉及面试或截止日期时，一律同时标出对方时区与北京时间（CST UTC+8）。
3. 写入日程、记录背景记忆或起草给教授的邮件时，在回复末尾输出动作标签由审批卡把关：
   - [[ACTION:memory|内容]]
   - [[ACTION:calendar|标题|YYYY-MM-DDTHH:MM|interview或deadline或prep]]
   - [[ACTION:email|收件人|主题|正文]]`;

  const PRESETS = {
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', kind: 'openai' },
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', kind: 'openai' },
    anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514', kind: 'anthropic' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash', kind: 'gemini' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', kind: 'openai' },
    custom: { baseUrl: 'http://192.168.1.10:11434/v1', model: 'qwen2.5:14b', kind: 'openai' },
  };

  const DEFAULT_STATE = {
    theme: 'light',
    lang: 'zh',
    soul: DEFAULT_SOUL,
    llm: { preset: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '' },
    hosts: [],
    sessions: [{ id: 'main', title: '主对话', messages: [] }],
    activeSessionId: 'main',
    memories: [
      { id: 'm1', text: '默认本地时区为北京时间 Asia/Shanghai (UTC+8)' }
    ],
    events: [
      { id: 'e1', title: 'MIT CSAIL 申请截止 (23:59 EST)', time: '2026-12-21T12:59', kind: 'deadline', done: false },
      { id: 'e2', title: 'T-24h 15分钟面试模拟彩排', time: '2026-12-17T21:00', kind: 'prep', done: false }
    ],
    treeBranches: [
      { id: 'safety_approval', name: 'L4 审批门控 (对外操作先确认)', desc: '发邮件、写日程等动作必须经审批卡同意', enabled: true, hard: true },
      { id: 'material_audit', name: '材料查漏 (material_audit)', desc: '检查 CV/SOP/成绩单完整性、草稿名与 PDF 导出', enabled: true, hard: false },
      { id: 'advisor_ingest', name: '导师定位与风评 (advisor_ingest)', desc: '对比往届均线做冲刺/主申/保底预估，附风评参考', enabled: true, hard: false },
      { id: 'schedule_booking', name: '跨时区日程预约 (schedule_booking)', desc: '换算双时区、排查日程冲突并自动安排彩排提醒', enabled: true, hard: false },
      { id: 'slide_deck_planner', name: '面试 PPT 策划 (slide_deck_planner)', desc: '按时长规划逐页脚本、导师契合页与 Backup Q&A', enabled: true, hard: false }
    ]
  };

  function loadState() {
    try {
      const raw = (HAS_NATIVE ? window.GhostBridge.getPref(STORE_KEY) : localStorage.getItem(STORE_KEY)) || '';
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        llm: { ...DEFAULT_STATE.llm, ...(parsed.llm || {}) },
        sessions: Array.isArray(parsed.sessions) && parsed.sessions.length ? parsed.sessions : structuredClone(DEFAULT_STATE.sessions),
        treeBranches: Array.isArray(parsed.treeBranches) && parsed.treeBranches.length ? parsed.treeBranches : structuredClone(DEFAULT_STATE.treeBranches),
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  let state = loadState();
  let busy = false;
  let pendingAttachment = null;

  function saveState() {
    const raw = JSON.stringify(state);
    try { localStorage.setItem(STORE_KEY, raw); } catch {}
    if (HAS_NATIVE) {
      try { window.GhostBridge.setPref(STORE_KEY, raw); } catch {}
    }
  }

  /* ---------------- Native HTTP Bridge ---------------- */
  const pendingHttp = new Map();
  let httpSeq = 0;
  window.__onNativeHttp = (reqId, payloadStr) => {
    const resolver = pendingHttp.get(reqId);
    if (!resolver) return;
    pendingHttp.delete(reqId);
    try {
      resolver(JSON.parse(payloadStr));
    } catch (e) {
      resolver({ ok: false, status: 0, error: String(e), body: '' });
    }
  };

  function nativeHttp(method, url, headers = {}, body = '') {
    if (HAS_NATIVE) {
      const id = `req_${++httpSeq}_${Date.now()}`;
      return new Promise((resolve) => {
        pendingHttp.set(id, resolve);
        window.GhostBridge.httpRequest(id, method, url, JSON.stringify(headers), body);
      });
    }
    return fetch(url, { method, headers, body: method === 'GET' ? undefined : body })
      .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() }))
      .catch((e) => ({ ok: false, status: 0, error: String(e), body: '' }));
  }

  /* ---------------- Helpers ---------------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const zh = () => state.lang !== 'en';
  const tt = (a, b) => (zh() ? a : b);

  function renderMd(text) {
    let html = esc(text);
    html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    html = html.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  function parseActions(rawText) {
    const actions = [];
    const cleaned = String(rawText || '').replace(/\[\[ACTION:([a-z]+)\|([^\]]+)\]\]/gi, (_, type, payload) => {
      const parts = payload.split('|').map((s) => s.trim());
      actions.push({
        id: 'apr_' + Math.random().toString(36).slice(2, 9),
        type: type.toLowerCase(),
        parts,
        state: 'waiting',
      });
      return '';
    }).trim();
    return { cleaned, actions };
  }

  function parseHostInput(urlText, manualToken) {
    const raw = String(urlText || '').trim();
    let token = String(manualToken || '').trim();
    let baseUrl = raw;
    try {
      const u = new URL(raw);
      if (!token && u.searchParams.get('token')) token = u.searchParams.get('token');
      u.searchParams.delete('token');
      baseUrl = u.toString().replace(/\/+$/, '');
    } catch {}
    return { baseUrl, token };
  }

  /* ---------------- Theme & i18n ---------------- */
  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    if (HAS_NATIVE) window.GhostBridge.setSystemTheme(state.theme);
    const col = state.theme === 'dark' ? '#22d3ee' : '#087f9c';
    $('brandLogo').innerHTML = ghostLogoSvg(col);
  }

  function updateHeader() {
    const sess = currentSession();
    $('topTitle').textContent = sess ? sess.title : 'Ghost Bot';
    const hasKey = Boolean(state.llm.apiKey);
    $('topSubtitle').textContent = hasKey
      ? tt(`本地独立模式 · ${state.llm.model}`, `Standalone · ${state.llm.model}`)
      : tt('请先连接电脑或配置模型 Key', 'Connect host or set API key');
    $('btnQuickRemote').textContent = state.hosts.length ? tt('连电脑', 'Remote') : tt('连电脑', 'Remote');
  }

  /* ---------------- Sessions & Chat ---------------- */
  function currentSession() {
    let s = state.sessions.find((x) => x.id === state.activeSessionId);
    if (!s) {
      s = state.sessions[0];
      state.activeSessionId = s.id;
    }
    return s;
  }

  function renderSessions() {
    const list = $('sessionsList');
    list.innerHTML = '';
    state.sessions.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'sess-item' + (s.id === state.activeSessionId ? ' active' : '');
      row.innerHTML = `<span>${esc(s.title)}</span>${state.sessions.length > 1 ? '<button class="sess-del" aria-label="删除">×</button>' : ''}`;
      row.querySelector('span').onclick = () => {
        state.activeSessionId = s.id;
        saveState();
        closeDrawer();
        renderChat();
        updateHeader();
      };
      const del = row.querySelector('.sess-del');
      if (del) {
        del.onclick = (e) => {
          e.stopPropagation();
          state.sessions = state.sessions.filter((x) => x.id !== s.id);
          if (state.activeSessionId === s.id) state.activeSessionId = state.sessions[0].id;
          saveState();
          renderSessions();
          renderChat();
          updateHeader();
        };
      }
      list.appendChild(row);
    });
  }

  function openDrawer() {
    renderSessions();
    $('drawerScrim').classList.add('open');
    $('sessionsDrawer').classList.add('open');
  }

  function closeDrawer() {
    $('drawerScrim').classList.remove('open');
    $('sessionsDrawer').classList.remove('open');
  }

  function executeApprovedAction(act) {
    if (act.type === 'memory') {
      const text = act.parts[0] || '';
      if (text) {
        state.memories.unshift({ id: 'm_' + Date.now(), text });
        renderTreeAndMemory();
      }
      return tt('已写入长期记忆', 'Saved to memory');
    }
    if (act.type === 'calendar') {
      const [title, time, kind] = act.parts;
      if (title) {
        state.events.push({
          id: 'e_' + Date.now(),
          title,
          time: time || new Date(Date.now() + 86400000).toISOString().slice(0, 16),
          kind: kind || 'prep',
          done: false,
        });
        renderCalendar();
        if (HAS_NATIVE) window.GhostBridge.notify('Ghost Bot 已排入日程', `${title} (${time || ''})`, 'reminders');
      }
      return tt('已写入本地日程并提醒', 'Added to calendar');
    }
    if (act.type === 'email') {
      const [to, subject, ...rest] = act.parts;
      const body = rest.join(' | ');
      if (HAS_NATIVE) window.GhostBridge.composeEmail(to || '', subject || '', body || '');
      else window.location.href = `mailto:${encodeURIComponent(to || '')}?subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`;
      return tt('已拉起手机邮件客户端', 'Opened email client');
    }
    return tt('已执行', 'Executed');
  }

  function renderChat() {
    const feed = $('chatFeed');
    const sess = currentSession();
    feed.innerHTML = '';

    if (!sess.messages.length) {
      const col = state.theme === 'dark' ? '#22d3ee' : '#087f9c';
      const w = document.createElement('div');
      w.className = 'welcome';
      w.innerHTML = `
        <div class="welcome-ghost">${ghostLogoSvg(col)}</div>
        <h2>${tt('你好，我是 Ghost Bot', 'Hi, I am Ghost Bot')}</h2>
        <p>${tt('你可以直接在这里聊（本地直连模型 API），也可以点右上角「连电脑」扫码接入完整版 The Harness。', 'Chat standalone with your API key, or tap Remote to scan & connect to your computer Host.')}</p>
        <div class="chips">
          <button class="chip" data-q="帮我把美东 12月18日 10:30 EST 换算成北京时间，并加进我的面试日程">换算面试时区并排日程</button>
          <button class="chip" data-q="帮我整理申博材料查漏清单（CV/SOP/成绩单/推荐信）">申请材料查漏清单</button>
          <button class="chip" data-q="请帮我记住：我的研究方向是多模态世界模型，GPA 3.88">记录一条长期记忆</button>
          <button class="chip" data-q="帮我起草一封给 MIT 教授的 15 分钟面试时间确认邮件">起草确认邮件（走审批）</button>
        </div>`;
      w.querySelectorAll('.chip').forEach((btn) => {
        btn.onclick = () => {
          $('chatInput').value = btn.dataset.q;
          sendMessage();
        };
      });
      feed.appendChild(w);
      return;
    }

    sess.messages.forEach((m) => {
      const wrap = document.createElement('div');
      wrap.className = `msg ${m.role}`;
      const who = m.role === 'user' ? tt('我', 'You') : 'Ghost Bot';
      wrap.innerHTML = `<div class="msg-meta">${who} · ${esc(m.time || '')}</div><div class="bubble">${renderMd(m.content)}</div>`;

      if (m.role === 'assistant') {
        const tools = document.createElement('div');
        tools.className = 'msg-tools';
        tools.innerHTML = `<button type="button" data-act="copy">${tt('复制', 'Copy')}</button><button type="button" data-act="share">${tt('分享', 'Share')}</button>`;
        tools.querySelector('[data-act="copy"]').onclick = () => {
          if (HAS_NATIVE) window.GhostBridge.copyText(m.content);
          else navigator.clipboard?.writeText(m.content);
        };
        tools.querySelector('[data-act="share"]').onclick = () => {
          if (HAS_NATIVE) window.GhostBridge.shareText('Ghost Bot', m.content);
        };
        wrap.appendChild(tools);
      }

      if (Array.isArray(m.actions) && m.actions.length) {
        m.actions.forEach((act) => {
          const card = document.createElement('div');
          card.className = 'approval-card';
          const kindLabel = { memory: '写入长期记忆', calendar: '写入本地日程', email: '拉起邮件发送' }[act.type] || act.type;
          const desc = act.parts.join(' · ');
          if (act.state === 'waiting') {
            card.innerHTML = `
              <div class="apr-hd"><span>L4 审批确认 · ${esc(kindLabel)}</span><span>等待同意</span></div>
              <div class="apr-desc">${esc(desc)}</div>
              <div class="apr-btns">
                <button class="btn-sm pri" data-op="allow">${tt('允许一次', 'Allow once')}</button>
                <button class="btn-sm" data-op="deny">${tt('拒绝', 'Deny')}</button>
              </div>`;
            card.querySelector('[data-op="allow"]').onclick = () => {
              act.result = executeApprovedAction(act);
              act.state = 'approved';
              saveState();
              renderChat();
            };
            card.querySelector('[data-op="deny"]').onclick = () => {
              act.state = 'denied';
              saveState();
              renderChat();
            };
          } else if (act.state === 'approved') {
            card.innerHTML = `<div class="apr-hd"><span>${esc(kindLabel)}</span><span class="apr-done">✓ 已批准</span></div><div class="apr-desc">${esc(desc)}（${esc(act.result || '完成')}）</div>`;
          } else {
            card.innerHTML = `<div class="apr-hd"><span>${esc(kindLabel)}</span><span class="apr-denied">✕ 已拒绝</span></div><div class="apr-desc">${esc(desc)}</div>`;
          }
          wrap.appendChild(card);
        });
      }
      feed.appendChild(wrap);
    });

    if (busy) {
      const thinking = document.createElement('div');
      thinking.className = 'msg assistant';
      thinking.innerHTML = `<div class="msg-meta">Ghost Bot</div><div class="bubble">${tt('正在思考…', 'Thinking…')}</div>`;
      feed.appendChild(thinking);
    }

    feed.scrollTop = feed.scrollHeight;
  }

  function buildSystemPrompt() {
    const enabledSkills = state.treeBranches.filter((b) => b.enabled).map((b) => `- ${b.name}: ${b.desc}`).join('\n');
    const memBlock = state.memories.map((m) => `- ${m.text}`).join('\n') || '(无)';
    const calBlock = state.events.slice(0, 8).map((e) => `- [${e.kind}] ${e.title} @ ${e.time}`).join('\n') || '(无)';
    return `${state.soul}\n\n[当前已启用的技能树分支]\n${enabledSkills}\n\n[主人长期记忆]\n${memBlock}\n\n[近期日程]\n${calBlock}`;
  }

  async function callLlm(messages) {
    const cfg = state.llm;
    const presetInfo = PRESETS[cfg.preset] || PRESETS.custom;
    const kind = presetInfo.kind;
    const base = cfg.baseUrl.trim().replace(/\/+$/, '');
    const key = cfg.apiKey.trim();
    const sysPrompt = buildSystemPrompt();

    if (kind === 'anthropic') {
      const res = await nativeHttp(
        'POST',
        `${base}/messages`,
        { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        JSON.stringify({
          model: cfg.model,
          max_tokens: 1800,
          system: sysPrompt,
          messages: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
        })
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.error || res.body.slice(0, 220)}`);
      const data = JSON.parse(res.body);
      return (data.content || []).map((c) => c.text || '').join('\n').trim();
    }

    if (kind === 'gemini') {
      const url = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await nativeHttp(
        'POST',
        url,
        { 'Content-Type': 'application/json' },
        JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        })
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.error || res.body.slice(0, 220)}`);
      const data = JSON.parse(res.body);
      return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
    }

    // Default OpenAI-compatible (/chat/completions)
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await nativeHttp(
      'POST',
      `${base}/chat/completions`,
      headers,
      JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: sysPrompt },
          ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
        ],
      })
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.error || res.body.slice(0, 220)}`);
    const data = JSON.parse(res.body);
    return data?.choices?.[0]?.message?.content?.trim() || '';
  }

  async function sendMessage() {
    if (busy) return;
    const input = $('chatInput');
    let text = input.value.trim();
    if (!text && !pendingAttachment) return;

    if (!state.llm.apiKey && state.llm.preset !== 'custom') {
      switchTab('connect');
      if (HAS_NATIVE) window.GhostBridge.toast('请先填好模型 API Key 或扫码连接电脑');
      return;
    }

    if (pendingAttachment) {
      text = `${text || '请帮我分析这份附件'}\n\n[附件: ${pendingAttachment.name}]\n\`\`\`\n${pendingAttachment.content.slice(0, 6000)}\n\`\`\``;
      pendingAttachment = null;
      $('attachStrip').hidden = true;
    }

    const sess = currentSession();
    const nowTime = new Date().toTimeString().slice(0, 5);
    sess.messages.push({ role: 'user', content: text, time: nowTime });
    if (sess.title === '主对话' && sess.messages.length === 1) {
      sess.title = text.slice(0, 14) + (text.length > 14 ? '…' : '');
    }
    input.value = '';
    input.style.height = 'auto';
    busy = true;
    saveState();
    updateHeader();
    renderChat();

    try {
      const history = sess.messages.slice(-14);
      const replyRaw = await callLlm(history);
      const { cleaned, actions } = parseActions(replyRaw);
      sess.messages.push({
        role: 'assistant',
        content: cleaned || tt('（模型返回为空）', '(Empty response)'),
        actions,
        time: new Date().toTimeString().slice(0, 5),
      });
    } catch (err) {
      sess.messages.push({
        role: 'assistant',
        content: `请求失败：${err.message}\n\n请到「连接与设置」核对 API Base URL、模型名与 Key。`,
        time: new Date().toTimeString().slice(0, 5),
      });
    } finally {
      busy = false;
      saveState();
      renderChat();
    }
  }

  /* ---------------- Calendar & Dual-TZ ---------------- */
  function updateTzCalc() {
    const val = $('tzInput').value;
    if (!val) return;
    const offsetMin = parseInt($('tzFrom').value, 10) || 0;
    const parts = val.split(/[-T:]/).map(Number);
    const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4]) - offsetMin * 60000;
    const cstDate = new Date(utcMs + 480 * 60000);
    const pad = (n) => String(n).padStart(2, '0');
    const cstStr = `${cstDate.getUTCFullYear()}-${pad(cstDate.getUTCMonth() + 1)}-${pad(cstDate.getUTCDate())} ${pad(cstDate.getUTCHours())}:${pad(cstDate.getUTCMinutes())}`;

    const conflicts = state.events.filter((e) => {
      if (!e.time || e.done) return false;
      const ep = e.time.split(/[-T:]/).map(Number);
      const evMs = Date.UTC(ep[0], ep[1] - 1, ep[2], ep[3], ep[4]) - 480 * 60000;
      return Math.abs(evMs - utcMs) < 60 * 60000;
    });

    const late = cstDate.getUTCHours() >= 23 || cstDate.getUTCHours() < 7;
    let msg = `<b>北京时间：${cstStr} CST</b>`;
    if (conflicts.length) {
      msg += `<br><span style="color:var(--bad);font-weight:700">⚠ 冲突警告：与「${esc(conflicts[0].title)}」时间重叠</span>`;
    } else if (late) {
      msg += `<br><span style="color:var(--warn)">无冲突（提示：对应北京深夜时段）</span>`;
    } else {
      msg += `<br><span style="color:var(--ok);font-weight:600">✓ 无日程冲突，可放心预约</span>`;
    }
    $('tzResult').innerHTML = msg;
  }

  function renderCalendar() {
    const list = $('calendarList');
    const sorted = [...state.events].sort((a, b) => String(a.time).localeCompare(String(b.time)));
    $('calCount').textContent = `${sorted.length} 项`;
    list.innerHTML = '';
    if (!sorted.length) {
      list.innerHTML = `<div class="hint">${tt('还没有日程，在上方添加一个吧。', 'No scheduled items yet.')}</div>`;
      return;
    }
    const now = Date.now();
    const kindLabels = { interview: '面试', deadline: 'DDL', prep: '筹备', meeting: '会议' };
    sorted.forEach((ev) => {
      const ms = Date.parse(ev.time);
      const hrs = Number.isFinite(ms) ? (ms - now) / 3600000 : null;
      let tagCls = 'teal', tagTxt = kindLabels[ev.kind] || ev.kind;
      if (hrs !== null) {
        if (hrs < 0) { tagCls = 'bad'; tagTxt = '已过期'; }
        else if (hrs <= 48) { tagCls = 'bad'; tagTxt = `${Math.round(hrs)}h 紧急`; }
        else if (hrs <= 168) { tagCls = 'warn'; tagTxt = `${Math.ceil(hrs / 24)} 天内`; }
      }
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main">
          <b style="${ev.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(ev.title)}</b>
          <small>${esc((ev.time || '').replace('T', ' '))} CST · <span class="tag ${tagCls}">${tagTxt}</span></small>
        </div>
        <div class="item-acts">
          <button class="btn-sm" data-op="ping">提醒</button>
          <button class="btn-sm" data-op="del">删</button>
        </div>`;
      row.querySelector('[data-op="ping"]').onclick = () => {
        if (HAS_NATIVE) window.GhostBridge.notify(`日程提醒 · ${ev.title}`, `时间：${ev.time.replace('T', ' ')} CST`, 'reminders');
      };
      row.querySelector('[data-op="del"]').onclick = () => {
        state.events = state.events.filter((x) => x.id !== ev.id);
        saveState();
        renderCalendar();
        updateTzCalc();
      };
      list.appendChild(row);
    });
  }

  /* ---------------- Skill Tree & Memory ---------------- */
  function renderTreeAndMemory() {
    const viz = $('treeViz');
    viz.innerHTML = '<div class="tree-root">root ▸ dispatch ▸ applicant_copilot</div>';
    state.treeBranches.forEach((b) => {
      const node = document.createElement('div');
      node.className = 'tree-node' + (b.enabled ? '' : ' off');
      node.innerHTML = `
        <div class="tn-info">
          <b>${esc(b.name)}</b>
          <small>${esc(b.desc)}${b.hard ? '（安全硬约束）' : ''}</small>
        </div>
        <button class="switch ${b.enabled ? 'on' : ''}" ${b.hard ? 'disabled' : ''} aria-label="切换"></button>`;
      if (!b.hard) {
        node.querySelector('.switch').onclick = () => {
          b.enabled = !b.enabled;
          saveState();
          renderTreeAndMemory();
        };
      }
      viz.appendChild(node);
    });

    $('memCount').textContent = `${state.memories.length} 条`;
    const mlist = $('memoryList');
    mlist.innerHTML = '';
    state.memories.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div class="item-main"><span>${esc(m.text)}</span></div><button class="btn-sm" data-del>忘掉</button>`;
      row.querySelector('[data-del]').onclick = () => {
        state.memories = state.memories.filter((x) => x.id !== m.id);
        saveState();
        renderTreeAndMemory();
      };
      mlist.appendChild(row);
    });
  }

  /* ---------------- Remote Hosts & Settings ---------------- */
  function renderHosts() {
    const box = $('savedHosts');
    box.innerHTML = '';
    state.hosts.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <div class="item-main">
          <b>${esc(h.name || h.baseUrl)}</b>
          <small>${esc(h.baseUrl)}</small>
        </div>
        <div class="item-acts">
          <button class="btn-sm pri" data-go>进入</button>
          <button class="btn-sm" data-del>删</button>
        </div>`;
      row.querySelector('[data-go]').onclick = () => {
        if (HAS_NATIVE) window.GhostBridge.openRemoteHost(h.baseUrl, h.token || '', h.name || h.baseUrl);
        else window.open(`${h.baseUrl}?token=${encodeURIComponent(h.token || '')}`, '_blank');
      };
      row.querySelector('[data-del]').onclick = () => {
        state.hosts = state.hosts.filter((x) => x.id !== h.id);
        saveState();
        renderHosts();
        updateHeader();
      };
      box.appendChild(row);
    });
  }

  function hydrateSettings() {
    $('llmPreset').value = state.llm.preset || 'deepseek';
    $('llmBaseUrl').value = state.llm.baseUrl || '';
    $('llmModel').value = state.llm.model || '';
    $('llmKey').value = state.llm.apiKey || '';
    $('soulText').value = state.soul || DEFAULT_SOUL;
    renderHosts();
  }

  async function testRemoteConnection(urlRaw, tokenRaw) {
    const { baseUrl, token } = parseHostInput(urlRaw, tokenRaw);
    const statusEl = $('remoteStatus');
    if (!baseUrl) {
      statusEl.className = 'status-msg bad';
      statusEl.textContent = '请先输入或扫码获取电脑端地址';
      return null;
    }
    statusEl.className = 'status-msg';
    statusEl.textContent = '正在探测 Host 连通性…';
    const checkUrl = token ? `${baseUrl}/api/agent/identities?token=${encodeURIComponent(token)}` : `${baseUrl}/api/agent/identities`;
    const headers = token ? { 'X-Session-API-Key': token, 'X-Harness-Token': token } : {};
    const res = await nativeHttp('GET', checkUrl, headers);
    if (res.ok) {
      statusEl.className = 'status-msg ok';
      statusEl.textContent = `✓ 连接成功（HTTP ${res.status}），可进入完整版 Ghost Bot`;
      return { baseUrl, token };
    }
    statusEl.className = 'status-msg bad';
    statusEl.textContent = `连接失败（HTTP ${res.status}）：${res.error || '请确认手机与电脑在同一局域网或 Tailscale，并已运行 harness_mobile_bridge.py'}`;
    return null;
  }

  /* ---------------- Tabs & Navigation ---------------- */
  let currentTab = 'chat';
  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${tab}`));
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  }

  window.__onQrScanned = async (raw) => {
    switchTab('connect');
    const parsed = parseHostInput(raw, '');
    $('remoteUrl').value = parsed.baseUrl;
    $('remoteToken').value = parsed.token;
    if (!$('remoteName').value.trim()) $('remoteName').value = '我的电脑 Ghost Bot';
    const ok = await testRemoteConnection(parsed.baseUrl, parsed.token);
    if (ok) {
      saveAndOpenRemote(ok.baseUrl, ok.token, $('remoteName').value.trim());
    }
  };

  window.__onAndroidBack = () => {
    if ($('sessionsDrawer').classList.contains('open')) {
      closeDrawer();
      return 'handled';
    }
    if (currentTab !== 'chat') {
      switchTab('chat');
      return 'handled';
    }
    return 'exit';
  };

  function saveAndOpenRemote(baseUrl, token, name) {
    const existing = state.hosts.find((h) => h.baseUrl === baseUrl);
    if (existing) {
      existing.token = token;
      existing.name = name || existing.name;
    } else {
      state.hosts.unshift({ id: 'h_' + Date.now(), name: name || baseUrl, baseUrl, token });
    }
    saveState();
    renderHosts();
    updateHeader();
    if (HAS_NATIVE) window.GhostBridge.openRemoteHost(baseUrl, token, name || baseUrl);
  }

  /* ---------------- Wire Events ---------------- */
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  $('btnSessions').onclick = openDrawer;
  $('drawerScrim').onclick = closeDrawer;
  $('btnNewChat').onclick = () => {
    const id = 's_' + Date.now();
    state.sessions.unshift({ id, title: '新对话', messages: [] });
    state.activeSessionId = id;
    saveState();
    closeDrawer();
    renderChat();
    updateHeader();
    switchTab('chat');
  };

  $('btnTheme').onclick = () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
    renderChat();
  };

  $('btnQuickRemote').onclick = () => {
    if (state.hosts.length && HAS_NATIVE) {
      const h = state.hosts[0];
      window.GhostBridge.openRemoteHost(h.baseUrl, h.token || '', h.name || h.baseUrl);
    } else {
      switchTab('connect');
    }
  };

  $('btnSend').onclick = sendMessage;
  $('chatInput').addEventListener('input', (e) => {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px';
  });
  $('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  $('fileInput').onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    pendingAttachment = { name: f.name, content: text };
    $('attachStrip').innerHTML = `<span>📎 已附加：${esc(f.name)} (${text.length} 字符)</span><button type="button" id="btnClrAtt">×</button>`;
    $('attachStrip').hidden = false;
    $('btnClrAtt').onclick = () => { pendingAttachment = null; $('attachStrip').hidden = true; };
    e.target.value = '';
  };

  // Calendar events
  $('tzInput').value = '2026-12-18T10:30';
  $('tzInput').onchange = updateTzCalc;
  $('tzFrom').onchange = updateTzCalc;
  $('btnAddEvent').onclick = () => {
    const title = $('evTitle').value.trim();
    const time = $('evTime').value;
    const kind = $('evKind').value;
    if (!title || !time) return;
    state.events.push({ id: 'e_' + Date.now(), title, time, kind, done: false });
    $('evTitle').value = '';
    saveState();
    renderCalendar();
    updateTzCalc();
    if (HAS_NATIVE) window.GhostBridge.notify('已添加日程', `${title} · ${time.replace('T', ' ')} CST`, 'reminders');
  };

  // Memory add
  $('btnAddMem').onclick = () => {
    const text = $('memInput').value.trim();
    if (!text) return;
    state.memories.unshift({ id: 'm_' + Date.now(), text });
    $('memInput').value = '';
    saveState();
    renderTreeAndMemory();
  };

  // Connect & Settings
  $('btnScanQr').onclick = () => {
    if (HAS_NATIVE) window.GhostBridge.scanQr();
    else alert('扫码功能仅在 Android App 内可用');
  };
  $('btnTestRemote').onclick = () => testRemoteConnection($('remoteUrl').value, $('remoteToken').value);
  $('btnOpenRemote').onclick = () => {
    const { baseUrl, token } = parseHostInput($('remoteUrl').value, $('remoteToken').value);
    if (!baseUrl) return;
    saveAndOpenRemote(baseUrl, token, $('remoteName').value.trim() || '电脑 Ghost Bot');
  };

  $('llmPreset').onchange = () => {
    const p = PRESETS[$('llmPreset').value];
    if (p) {
      $('llmBaseUrl').value = p.baseUrl;
      $('llmModel').value = p.model;
    }
  };
  $('btnSaveLlm').onclick = () => {
    state.llm = {
      preset: $('llmPreset').value,
      baseUrl: $('llmBaseUrl').value.trim(),
      model: $('llmModel').value.trim(),
      apiKey: $('llmKey').value.trim(),
    };
    saveState();
    updateHeader();
    $('llmStatus').className = 'status-msg ok';
    $('llmStatus').textContent = '✓ 已保存到手机本地';
  };
  $('btnTestLlm').onclick = async () => {
    $('btnSaveLlm').click();
    $('llmStatus').className = 'status-msg';
    $('llmStatus').textContent = '正在测试模型接口…';
    try {
      const reply = await callLlm([{ role: 'user', content: '只回复两个字：正常' }]);
      $('llmStatus').className = 'status-msg ok';
      $('llmStatus').textContent = `✓ 模型响应正常：${reply.slice(0, 40)}`;
    } catch (e) {
      $('llmStatus').className = 'status-msg bad';
      $('llmStatus').textContent = `测试失败：${e.message}`;
    }
  };

  $('btnPresetDefault').onclick = () => { $('soulText').value = DEFAULT_SOUL; };
  $('btnPresetApplicant').onclick = () => { $('soulText').value = APPLICANT_SOUL; };
  $('btnSaveSoul').onclick = () => {
    state.soul = $('soulText').value.trim() || DEFAULT_SOUL;
    saveState();
    if (HAS_NATIVE) window.GhostBridge.toast('人设已保存');
  };
  $('btnToggleLang').onclick = () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    saveState();
    updateHeader();
    renderChat();
    renderCalendar();
  };

  /* ---------------- Boot ---------------- */
  applyTheme();
  updateHeader();
  renderChat();
  renderCalendar();
  updateTzCalc();
  renderTreeAndMemory();
  hydrateSettings();

  const initTab = new URLSearchParams(location.search).get('tab');
  if (initTab && ['chat', 'calendar', 'tree', 'connect'].includes(initTab)) {
    switchTab(initTab);
  }
})();
