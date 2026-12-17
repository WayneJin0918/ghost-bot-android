// Desktop-aligned Atomic Behavior Tree visualization & Format 8 dry-run engine
// Ported from EvolvingLMMs-Lab/the-harness v0.93.0 (skill_tree.js) + mobile pinch-zoom & local BT evaluator.
(() => {
  'use strict';

  const TREE_LAYOUTS = ['radial', 'up', 'down', 'right'];

  const ATOM_ICONS = {
    selector: '<path class="st-glyph" d="M -2.5 -3 A 2.5 2.5 0 1 1 1.2 -0.8 C 0.4 -0.4 0 0.2 0 1 V 1.6" /><circle class="st-glyph-dot" cx="0" cy="4.4" r="0.9" />',
    sequence: '<path class="st-glyph" d="M -5.5 0 H 5.5 M 1.5 -4 L 5.5 0 L 1.5 4" />',
    parallel: '<path class="st-glyph" d="M -4 -4 H 5.5 M -4 0 H 5.5 M -4 4 H 5.5" /><path class="st-glyph" d="M -6.2 -5.2 V 5.2" opacity="0.45" />',
    inject: '<path class="st-glyph" d="M 0 -6 L -6 -2.6 L 0 0.8 L 6 -2.6 Z M -6 0.9 L 0 4.3 L 6 0.9" /><path class="st-glyph" d="M -6 4.2 L 0 7.2 L 6 4.2" opacity="0.55" />',
    skill: '<path class="st-glyph" d="M -3.5 -4.5 L 5 0 L -3.5 4.5 Z" />',
    wake: '<path class="st-glyph" d="M 0 -6.4 L 1.6 -1.6 L 6.4 0 L 1.6 1.6 L 0 6.4 L -1.6 1.6 L -6.4 0 L -1.6 -1.6 Z" />',
    nothing: '<circle class="st-glyph" cx="0" cy="0" r="5.6" /><path class="st-glyph" d="M -3.9 -3.9 L 3.9 3.9" />',
    stop: '<rect class="st-glyph" x="-4" y="-4" width="8" height="8" rx="1.6" />',
    remind: '<path class="st-glyph" d="M 4.8 2.5 H -4.8 L -3.6 0.6 V -1.6 A 3.6 3.6 0 1 1 3.6 -1.6 V 0.6 Z M -1.4 4.8 A 1.5 1.5 0 0 0 1.4 4.8" />',
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLang() {
    return (window.__ghostLang || 'zh') === 'en' ? 'en' : 'zh';
  }

  function tt(zh, en) {
    return getLang() === 'en' ? en : zh;
  }

  function treeNodeLabel(node) {
    if (!node) return '';
    const lang = getLang();
    const lbl = node.label;
    if (lbl && typeof lbl === 'object') {
      const picked = lbl[lang] || lbl.zh || lbl.en || '';
      if (picked) return String(picked).trim();
    }
    const map = window.GHOST_BUILTIN_LABELS || {};
    if (node.name && map[node.name]) {
      const m = map[node.name];
      return String(m[lang] || m.zh || m.en || '').trim();
    }
    return '';
  }

  function walkTree(nodes, fn, parent = null, depth = 0, branchRoot = null) {
    for (const node of nodes || []) {
      const nextBranch = depth === 0
        ? (node.name || 'root')
        : (depth === 1 ? (node.name || 'custom') : branchRoot);
      fn(node, parent, depth, nextBranch);
      if (node.children && node.children.length) {
        walkTree(node.children, fn, node, depth + 1, nextBranch);
      }
    }
  }

  function classifyAtom(node) {
    if (!node) return { atom: 'nothing', isComposite: false, ordered: false };
    const kids = Array.isArray(node.children) ? node.children : [];
    const hasDo = !!(node.do && typeof node.do === 'object' && Object.keys(node.do).length > 0);
    const kind = String(node.kind || '').toLowerCase();
    const isComposite = (kind === 'selector' || kind === 'sequence' || kind === 'parallel')
      || (!hasDo && (kids.length > 0 || !!node._collapsed || Number(node._rawChildCount || 0) > 0 || node.name === 'root'));
    if (isComposite) {
      const comb = kind === 'parallel' || kind === 'sequence' || kind === 'selector' ? kind : 'selector';
      return { atom: comb, isComposite: true, ordered: comb === 'selector' || comb === 'sequence' };
    }
    const d = node.do && typeof node.do === 'object' ? node.do : {};
    if ('stop' in d) return { atom: 'stop', isComposite: false, ordered: false };
    if ('remind' in d || 'notify' in d) return { atom: 'remind', isComposite: false, ordered: false };
    if ('inject' in d) return { atom: 'inject', isComposite: false, ordered: false };
    if ('skill' in d) return { atom: 'skill', isComposite: false, ordered: false };
    if ('nothing' in d) return { atom: 'nothing', isComposite: false, ordered: false };
    if ('wake' in d) return { atom: 'wake', isComposite: false, ordered: false };
    return { atom: 'nothing', isComposite: false, ordered: false };
  }

  function resourceBadgeOf(node) {
    const d = node && node.do && typeof node.do === 'object' ? node.do : null;
    if (!d) return '';
    if (d.inject && typeof d.inject === 'object') {
      const mems = Array.isArray(d.inject.memory) ? d.inject.memory : [];
      if (mems.length > 0) return `+${mems.length}`;
      const provs = Array.isArray(d.inject.providers) ? d.inject.providers : [];
      if (provs.length > 0) return `+${provs.length}`;
    }
    if (typeof d.skill === 'string' && d.skill.trim()) return 'prog';
    return '';
  }

  function hasGuardCondition(node) {
    const w = node && node.when;
    if (!w || typeof w !== 'object') return false;
    if (w.always === true && Object.keys(w).length === 1) return false;
    return Object.keys(w).length > 0;
  }

  function truncateLabel(text, maxLen = 16) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    if (raw.length <= maxLen) return raw;
    return `${raw.slice(0, Math.max(1, maxLen - 1))}…`;
  }

  function displayNodeLabel(node) {
    if (!node) return '';
    const title = typeof node.title === 'string' ? node.title.trim() : '';
    if (title) return title;
    const picked = treeNodeLabel(node);
    if (picked) return picked;
    const about = String(node.about || '').trim();
    if (about && about.length <= 20 && !about.includes('->') && !about.includes('→')) return about;
    const raw = String(node.name || '').trim();
    if (!raw) return truncateLabel(about, 16);
    const cleaned = raw.replace(/^(?:ctx_|ignore_|mute_)/, '').replace(/(?:_harness_policy|_skill|_spec)$/, '').replace(/_/g, ' ').trim();
    return cleaned || raw.replace(/_/g, ' ');
  }

  function nodeTier(node, depth, isComposite) {
    if (depth === 0) return 'root';
    if (depth === 1) return 'trunk';
    if (isComposite) return 'branch';
    if (node && node.custom) return 'custom';
    return 'leaf';
  }

  function nodeRadius(tier, isComposite) {
    if (tier === 'root') return 23;
    if (isComposite) return 21;
    return 20;
  }

  function computeTreeSummary(nodes) {
    const out = { total: 0, enabled: 0, custom: 0, hard: 0, leaves: 0, active_lit: 0, total_uses: 0 };
    walkTree(nodes, (n) => {
      const kids = Array.isArray(n.children) ? n.children : [];
      const isLeaf = n.kind === 'leaf' || (kids.length === 0 && !!n.do);
      out.total += 1;
      if (n.enabled !== false) out.enabled += 1;
      if (n.custom) out.custom += 1;
      if (n.invariant === 'hard' || n.core) out.hard += 1;
      if (isLeaf) out.leaves += 1;
      if (n.lit) out.active_lit += 1;
      out.total_uses += Number(n.uses || 0);
    });
    return out;
  }

  function ancestorSetOf(nodes, targetName) {
    const set = new Set();
    if (!targetName) return set;
    const dfs = (list, trail) => {
      for (const n of list || []) {
        const next = [...trail, n.name];
        if (n.name === targetName) {
          for (const id of next) set.add(id);
          return true;
        }
        if (n.children && n.children.length && dfs(n.children, next)) return true;
      }
      return false;
    };
    dfs(nodes, []);
    return set;
  }

  function findNodeByName(nodes, targetName) {
    let found = null;
    walkTree(nodes, (n) => {
      if (!found && n.name === targetName) found = n;
    });
    return found;
  }

  function deriveProbeFromWhen(when, baseFacts = {}) {
    const out = { event: null, action_desc: null, facts: { ...baseFacts } };
    const apply = (cond) => {
      if (!cond || typeof cond !== 'object' || cond.always) return;
      if (Array.isArray(cond.all)) { cond.all.forEach(apply); return; }
      if (Array.isArray(cond.any) && cond.any.length) { apply(cond.any[0]); return; }
      if (cond.not && typeof cond.not === 'object') {
        if (cond.not.fact && typeof cond.not.is === 'boolean') out.facts[cond.not.fact] = !cond.not.is;
        return;
      }
      if (typeof cond.event === 'string' && cond.event.trim()) {
        const kind = cond.event === '*' ? 'owner.message' : cond.event.trim();
        const ev = out.event || { kind };
        ev.kind = kind;
        if (typeof cond.place === 'string' && cond.place.trim()) ev.place = cond.place.trim();
        if (cond.match && typeof cond.match === 'object') {
          for (const [k, v] of Object.entries(cond.match)) ev[k] = v;
        }
        out.event = ev;
      }
      if (cond.action) {
        const act = Array.isArray(cond.action) ? cond.action[0] : cond.action;
        if (typeof act === 'string' && act.trim()) out.action_desc = { kind: act.trim(), name: act.trim() };
      }
      if (typeof cond.fact === 'string' && cond.fact.trim()) {
        const key = cond.fact.trim();
        if ('is' in cond) out.facts[key] = cond.is;
        else if (Array.isArray(cond.in) && cond.in.length) out.facts[key] = cond.in[0];
        else if ('gte' in cond) out.facts[key] = Number(cond.gte);
        else if ('gt' in cond || 'above' in cond) out.facts[key] = Number(cond.gt ?? cond.above) + 1;
        else if ('lte' in cond) out.facts[key] = Number(cond.lte);
        else if ('lt' in cond || 'below' in cond) out.facts[key] = Number(cond.lt ?? cond.below) - 1;
        else if ('has' in cond) out.facts[key] = [cond.has];
        else out.facts[key] = true;
      }
    };
    apply(when);
    return {
      event: out.event,
      action_desc: out.action_desc,
      facts: Object.keys(out.facts).length ? out.facts : null,
    };
  }

  function collectTreeProbes(treeNodes) {
    const seen = new Set();
    const probes = [];
    walkTree(treeNodes, (node) => {
      if (!hasGuardCondition(node)) return;
      const p = deriveProbeFromWhen(node.when);
      const evKind = p.event?.kind || '';
      const evPlace = p.event?.place || '';
      const actKind = p.action_desc?.kind || '';
      if (!evKind && !actKind) return;
      const key = `${evKind}|${evPlace}|${actKind}`;
      if (seen.has(key)) return;
      seen.add(key);
      const label = evKind ? (evPlace ? `${evKind} · ${evPlace}` : evKind) : `action: ${actKind}`;
      probes.push({ key, label, event: evKind, place: evPlace, addressed: Boolean(p.event?.addressed), action_desc: p.action_desc, facts: p.facts });
    });
    return probes;
  }

  function analyzeSubtrees(nodes) {
    const stats = new Map();
    const visit = (node) => {
      const kids = Array.isArray(node.children) ? node.children : [];
      let descTotal = 0, descCustom = 0, descUses = 0;
      for (const c of kids) {
        const cs = visit(c);
        descTotal += 1 + cs.descTotal;
        descCustom += (c.custom ? 1 : 0) + cs.descCustom;
        descUses += Number(c.uses || 0) + cs.descUses;
      }
      const info = { descTotal, descCustom, descUses, hasCustom: !!node.custom || descCustom > 0, childCount: kids.length };
      stats.set(node.name, info);
      return info;
    };
    for (const r of nodes || []) visit(r);
    return stats;
  }

  function defaultCollapsedSet(rawNodes, opts = {}) {
    const budget = Number(opts.budget ?? 18);
    const collapsed = new Set();
    const roots = Array.isArray(rawNodes) ? rawNodes : [];
    if (!roots.length) return collapsed;
    let total = 0;
    walkTree(roots, () => { total += 1; });
    if (total <= budget) return collapsed;

    const mark = (node, depth) => {
      const kids = Array.isArray(node.children) ? node.children : [];
      if (!kids.length) return;
      if (depth >= 2) {
        collapsed.add(node.name);
        return;
      }
      for (const c of kids) mark(c, depth + 1);
    };
    for (const r of roots) mark(r, 0);
    return collapsed;
  }

  function projectSkillTree(rawNodes, opts = {}) {
    const roots = Array.isArray(rawNodes) ? rawNodes : [];
    const collapsed = opts.collapsed instanceof Set ? opts.collapsed : new Set();
    const forceVisible = opts.forceVisible instanceof Set ? opts.forceVisible : new Set();
    const query = String(opts.query || '').trim().toLowerCase();
    const stats = analyzeSubtrees(roots);

    const queryReveal = new Set();
    if (query) {
      const markQ = (node) => {
        const lbl = node.label && typeof node.label === 'object' ? `${node.label.zh || ''} ${node.label.en || ''}` : '';
        const selfHit = `${node.name} ${node.about || ''} ${lbl} ${displayNodeLabel(node)}`.toLowerCase().includes(query);
        let kidHit = false;
        for (const c of node.children || []) { if (markQ(c)) kidHit = true; }
        if (selfHit || kidHit) { queryReveal.add(node.name); return true; }
        return false;
      };
      for (const r of roots) markQ(r);
    }

    const forceReveal = new Set(forceVisible);
    for (const name of forceVisible) {
      for (const anc of ancestorSetOf(roots, name)) forceReveal.add(anc);
    }

    const projectNode = (node, depth) => {
      const rawKids = Array.isArray(node.children) ? node.children : [];
      const st = stats.get(node.name) || { descTotal: 0, descCustom: 0, descUses: 0 };
      const autoOpen = (query && queryReveal.has(node.name))
        || (forceReveal.has(node.name) && rawKids.some((c) => forceReveal.has(c.name)));
      const isCollapsed = rawKids.length > 0 && collapsed.has(node.name) && !autoOpen;
      let hiddenCollapsedCount = 0;
      let children = [];
      if (isCollapsed) {
        for (const c of rawKids) {
          const cst = stats.get(c.name);
          hiddenCollapsedCount += 1 + (cst ? cst.descTotal : 0);
        }
      } else {
        children = rawKids.map((c) => projectNode(c, depth + 1));
      }
      return {
        ...node,
        children,
        _rawChildCount: rawKids.length,
        _collapsed: isCollapsed,
        _hiddenCount: hiddenCollapsedCount,
        _subtreeUses: Number(node.uses || 0) + st.descUses,
      };
    };

    return { nodes: roots.map((r) => projectNode(r, 0)) };
  }

  function buildItemMeta(node, depth, x, y, nextBranch) {
    const kids = Array.isArray(node.children) ? node.children : [];
    const cls = classifyAtom(node);
    const tier = nodeTier(node, depth, cls.isComposite);
    const r = nodeRadius(tier, cls.isComposite);
    return {
      name: node.name,
      node,
      label: displayNodeLabel(node),
      atom: cls.atom,
      isComposite: cls.isComposite,
      ordered: cls.ordered,
      hasGuard: hasGuardCondition(node),
      hasCooldown: Boolean(node.decorator && typeof node.decorator === 'object' && node.decorator.cooldown),
      resBadge: resourceBadgeOf(node),
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      depth,
      r,
      tier,
      tone: node.name === 'root' ? 'root' : cls.atom,
      branchRoot: nextBranch,
      isCustom: !!node.custom,
      isHard: node.invariant === 'hard' || !!node.core,
      isLeaf: !cls.isComposite,
      isCollapsed: !!node._collapsed,
      hiddenCount: Number(node._hiddenCount || 0),
      canFold: depth >= 1 && (kids.length > 0 || !!node._collapsed),
      enabled: node.enabled !== false,
      lit: !!node.lit,
      uses: node._collapsed ? Number(node._subtreeUses || 0) : Number(node.uses || 0),
      childrenCount: kids.length,
    };
  }

  function makeEdge(parentItem, childItem, layoutMode, orderIndex) {
    let d;
    if (layoutMode === 'up' || layoutMode === 'down') {
      const my = Math.round(((parentItem.y + childItem.y) / 2) * 10) / 10;
      d = `M ${parentItem.x} ${parentItem.y} C ${parentItem.x} ${my}, ${childItem.x} ${my}, ${childItem.x} ${childItem.y}`;
    } else if (layoutMode === 'right') {
      const mx = Math.round(((parentItem.x + childItem.x) / 2) * 10) / 10;
      d = `M ${parentItem.x} ${parentItem.y} C ${mx} ${parentItem.y}, ${mx} ${childItem.y}, ${childItem.x} ${childItem.y}`;
    } else {
      const c1x = Math.round((parentItem.x + (childItem.x - parentItem.x) * 0.35) * 10) / 10;
      const c1y = Math.round((parentItem.y + (childItem.y - parentItem.y) * 0.35) * 10) / 10;
      const c2x = Math.round((parentItem.x + (childItem.x - parentItem.x) * 0.65) * 10) / 10;
      const c2y = Math.round((parentItem.y + (childItem.y - parentItem.y) * 0.65) * 10) / 10;
      d = `M ${parentItem.x} ${parentItem.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${childItem.x} ${childItem.y}`;
    }
    const orderX = Math.round((parentItem.x + (childItem.x - parentItem.x) * 0.34) * 10) / 10;
    const orderY = Math.round((parentItem.y + (childItem.y - parentItem.y) * 0.34 - 7) * 10) / 10;
    return {
      id: `${parentItem.name}:${childItem.name}`,
      from: parentItem.name,
      to: childItem.name,
      d,
      order: parentItem.ordered && parentItem.childrenCount > 1 ? orderIndex : null,
      orderX,
      orderY,
      weight: 1.5,
      enabled: parentItem.enabled && childItem.enabled,
      lit: parentItem.lit && childItem.lit,
    };
  }

  function layoutDirectionalContour(roots, layoutMode, opts = {}) {
    const isRight = layoutMode === 'right';
    const dir = layoutMode === 'down' ? 1 : -1;
    const padU = isRight ? (opts.rowGap || 88) : (opts.minLeafGap || 114);
    const halfU = padU / 2;
    const levelV = isRight ? (opts.levelWidth || 162) : (opts.levelHeight || 122);
    const rowGapV = isRight ? 128 : 94;
    const bandSize = 34;
    const bandPad = 2;

    const stampContour = (left, right, u, v, hw, bPad = bandPad) => {
      const b0 = Math.round(v / bandSize);
      for (let b = b0 - bPad; b <= b0 + bPad; b++) {
        const lo = u - hw, hi = u + hw;
        if (!left.has(b) || lo < left.get(b)) left.set(b, lo);
        if (!right.has(b) || hi > right.get(b)) right.set(b, hi);
      }
    };

    const buildContour = (items, edges) => {
      const left = new Map(), right = new Map(), byName = new Map();
      for (const it of items) {
        byName.set(it.node.name, it);
        stampContour(left, right, it.u, it.v, halfU, bandPad);
      }
      for (const [fn, tn] of edges) {
        const a = byName.get(fn), b = byName.get(tn);
        if (!a || !b) continue;
        for (const t of [0.35, 0.65]) {
          stampContour(left, right, a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t, 20, 1);
        }
      }
      return { left, right };
    };

    const packRow = (subs, extraGap = 0) => {
      if (!subs.length) return { placed: [], minU: 0, maxU: 0, maxV: 0 };
      const placed = [], mergedRight = new Map();
      let prevCenter = 0, minU = Infinity, maxU = -Infinity, maxV = 0;
      for (let i = 0; i < subs.length; i++) {
        const sub = subs[i];
        let shift = 0;
        if (i > 0) {
          let required = -Infinity;
          for (const [b, lo] of sub.left.entries()) {
            if (mergedRight.has(b)) {
              const need = mergedRight.get(b) - lo + extraGap;
              if (need > required) required = need;
            }
          }
          if (required === -Infinity) required = prevCenter + padU + extraGap;
          shift = required;
        }
        placed.push({ sub, du: shift });
        prevCenter = shift;
        for (const [b, hi] of sub.right.entries()) {
          const sHi = hi + shift;
          if (!mergedRight.has(b) || sHi > mergedRight.get(b)) mergedRight.set(b, sHi);
        }
        if (sub.minU + shift < minU) minU = sub.minU + shift;
        if (sub.maxU + shift > maxU) maxU = sub.maxU + shift;
        if (sub.maxV > maxV) maxV = sub.maxV;
      }
      const mid = (minU + maxU) / 2;
      for (const p of placed) p.du -= mid;
      return { placed, minU: minU - mid, maxU: maxU - mid, maxV };
    };

    let maxDepth = 0;
    const buildSubtree = (node, depth, branchRoot) => {
      if (depth > maxDepth) maxDepth = depth;
      const nextBranch = depth === 0 ? (node.name || 'root') : (depth === 1 ? (node.name || 'custom') : branchRoot);
      const kids = Array.isArray(node.children) ? node.children : [];
      const selfItem = { node, depth, u: 0, v: 0, branchRoot: nextBranch };
      if (!kids.length) {
        const items = [selfItem], edges = [];
        const { left, right } = buildContour(items, edges);
        return { items, edges, left, right, minU: -halfU, maxU: halfU, maxV: 0 };
      }
      const childSubs = kids.map((c) => buildSubtree(c, depth + 1, nextBranch));
      const items = [selfItem], edges = [];
      if (kids.length >= 6) {
        const cls = classifyAtom(node);
        const rowCount = kids.length >= 14 ? 3 : 2;
        const orderedSubs = cls.ordered ? childSubs : [...childSubs].sort((a, b) => a.maxV - b.maxV);
        const rows = [];
        let idx = 0;
        for (let r = 0; r < rowCount; r++) {
          const remain = orderedSubs.length - idx;
          const take = Math.ceil(remain / (rowCount - r));
          rows.push(orderedSubs.slice(idx, idx + take));
          idx += take;
        }
        let curV = levelV;
        for (let r = 0; r < rows.length; r++) {
          const packed = packRow(rows[r], 4);
          const staggerU = (r % 2 === 1) ? Math.round(padU * 0.42) : 0;
          for (const { sub, du } of packed.placed) {
            const shiftU = du + staggerU;
            for (const it of sub.items) items.push({ ...it, u: it.u + shiftU, v: it.v + curV });
            for (const e of sub.edges) edges.push(e);
            edges.push([node.name, sub.items[0].node.name]);
          }
          curV += packed.maxV + rowGapV;
        }
      } else {
        const packed = packRow(childSubs, 6);
        const centerShift = (packed.placed[0].du + packed.placed[packed.placed.length - 1].du) / 2;
        for (const { sub, du } of packed.placed) {
          const shiftU = du - centerShift;
          for (const it of sub.items) items.push({ ...it, u: it.u + shiftU, v: it.v + levelV });
          for (const e of sub.edges) edges.push(e);
          edges.push([node.name, sub.items[0].node.name]);
        }
      }
      let minU = Infinity, maxU = -Infinity, maxV = 0;
      for (const it of items) {
        if (it.u - halfU < minU) minU = it.u - halfU;
        if (it.u + halfU > maxU) maxU = it.u + halfU;
        if (it.v > maxV) maxV = it.v;
      }
      const { left, right } = buildContour(items, edges);
      return { items, edges, left, right, minU, maxU, maxV };
    };

    const rootSubs = roots.map((r) => buildSubtree(r, 0, r.name || 'root'));
    const packedRoots = packRow(rootSubs, 24);
    const rawPos = new Map(), parentPairs = [];
    for (const { sub, du } of packedRoots.placed) {
      for (const it of sub.items) {
        const u = it.u + du, v = it.v;
        rawPos.set(it.node.name, { node: it.node, depth: it.depth, x: isRight ? v : u, y: isRight ? u : dir * v, branchRoot: it.branchRoot });
      }
      for (const e of sub.edges) parentPairs.push(e);
    }
    return { rawPos, parentPairs, maxDepth };
  }

  function computeTreeLayout(treeNodes, opts = {}) {
    const layoutMode = TREE_LAYOUTS.includes(opts.layout) ? opts.layout : 'radial';
    const roots = Array.isArray(treeNodes) ? treeNodes : [];
    if (!roots.length) {
      return { width: 720, height: 480, viewBox: '0 0 720 480', nodes: [], byName: new Map(), edges: [], maxDepth: 0, rootCenter: { x: 360, y: 240 }, layoutMode };
    }
    let rawPos = new Map(), parentPairs = [], maxDepth = 0;

    if (layoutMode === 'up' || layoutMode === 'down' || layoutMode === 'right') {
      const res = layoutDirectionalContour(roots, layoutMode, opts);
      rawPos = res.rawPos; parentPairs = res.parentPairs; maxDepth = res.maxDepth;
    } else {
      const Wx = opts.radialNodeWidth || 112;
      const Wy = opts.radialNodeHeight || 82;
      const minStep = opts.radialMinStep || 152;
      const isoW = Math.sqrt(0.5 * (Wx * Wx + Wy * Wy));
      const widthAtAngle = (ang) => {
        if (ang === undefined || ang === null) return isoW;
        const s = Math.sin(ang), c = Math.cos(ang);
        return Math.sqrt(Wx * Wx * s * s + Wy * Wy * c * c);
      };
      const walkDepth = (node, depth) => {
        if (depth > maxDepth) maxDepth = depth;
        for (const c of Array.isArray(node.children) ? node.children : []) walkDepth(c, depth + 1);
      };
      for (const r of roots) walkDepth(r, 0);

      let angleOf = new Map(), muOf = new Map(), deltaR = minStep, radii = [0];
      for (let pass = 0; pass < 3; pass++) {
        muOf = new Map();
        const calcMu = (node, depth) => {
          const kids = Array.isArray(node.children) ? node.children : [];
          let childSum = 0;
          for (const c of kids) childSum += calcMu(c, depth + 1);
          if (depth === 0) { muOf.set(node, childSum); return childSum; }
          const w = pass === 0 ? isoW : widthAtAngle(angleOf.get(node));
          const m = Math.max(w / depth, childSum);
          muOf.set(node, m);
          return m;
        };
        let rootTotalMu = 0;
        for (const r of roots) rootTotalMu += calcMu(r, 0);
        deltaR = Math.max(minStep, rootTotalMu / (2 * Math.PI));
        radii = [0];
        for (let d = 1; d <= maxDepth; d++) radii[d] = d * deltaR;

        const nextAngle = new Map();
        const assignAngles = (node, a0, a1, depth) => {
          const kids = Array.isArray(node.children) ? node.children : [];
          if (!kids.length) { nextAngle.set(node, (a0 + a1) / 2); return; }
          const kidSum = Math.max(1e-6, kids.reduce((s, c) => s + (muOf.get(c) || 0), 0));
          let cur = a0;
          const kidAngles = [];
          for (const c of kids) {
            const span = (a1 - a0) * ((muOf.get(c) || 0) / kidSum);
            assignAngles(c, cur, cur + span, depth + 1);
            kidAngles.push(nextAngle.get(c));
            cur += span;
          }
          if (depth === 0) nextAngle.set(node, (a0 + a1) / 2);
          else {
            const target = (kidAngles[0] + kidAngles[kidAngles.length - 1]) / 2;
            const r = radii[depth] || 1;
            const w = pass === 0 ? isoW : widthAtAngle((a0 + a1) / 2);
            const margin = Math.min((a1 - a0) * 0.45, w / (2 * r));
            nextAngle.set(node, Math.max(a0 + margin, Math.min(a1 - margin, target)));
          }
        };
        let initAngle = -Math.PI / 2;
        const totalRoots = Math.max(1e-6, roots.reduce((s, r) => s + (muOf.get(r) || 1), 0));
        for (const r of roots) {
          const span = Math.PI * 2 * ((muOf.get(r) || 1) / totalRoots);
          assignAngles(r, initAngle, initAngle + span, 0);
          initAngle += span;
        }
        angleOf = nextAngle;
      }
      const place = (node, depth, branchRoot) => {
        const mid = angleOf.get(node) || 0;
        const r = radii[depth] || 0;
        const nextBranch = depth === 0 ? (node.name || 'root') : (depth === 1 ? (node.name || 'custom') : branchRoot);
        rawPos.set(node.name, { node, depth, x: r * Math.cos(mid), y: r * Math.sin(mid), branchRoot: nextBranch });
        for (const c of Array.isArray(node.children) ? node.children : []) {
          place(c, depth + 1, nextBranch);
          parentPairs.push([node.name, c.name]);
        }
      };
      for (const r of roots) place(r, 0, r.name || 'root');
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of rawPos.values()) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const padX = 100, padY = 88;
    const shiftX = padX - minX, shiftY = padY - minY;
    const width = Math.max(600, Math.round(maxX - minX + padX * 2));
    const height = Math.max(420, Math.round(maxY - minY + padY * 2));

    const placed = [], byName = new Map();
    for (const p of rawPos.values()) {
      const item = buildItemMeta(p.node, p.depth, p.x + shiftX, p.y + shiftY, p.branchRoot);
      placed.push(item);
      byName.set(item.name, item);
    }
    const childOrder = new Map(), edges = [];
    for (const [fromName, toName] of parentPairs) {
      const pItem = byName.get(fromName), cItem = byName.get(toName);
      if (!pItem || !cItem) continue;
      const idx = (childOrder.get(fromName) || 0) + 1;
      childOrder.set(fromName, idx);
      edges.push(makeEdge(pItem, cItem, layoutMode, idx));
    }
    const primaryRoot = byName.get(roots[0]?.name) || placed[0];
    return {
      width, height, viewBox: `0 0 ${width} ${height}`,
      nodes: placed, byName, edges, maxDepth,
      rootCenter: primaryRoot ? { x: primaryRoot.x, y: primaryRoot.y } : { x: width / 2, y: height / 2 },
      layoutMode,
    };
  }

  function computeAnchoredViewport(prevLayout, nextLayout, prevState, anchorName) {
    if (!prevLayout || !nextLayout || !prevState || !anchorName) return null;
    const oldItem = prevLayout.byName && prevLayout.byName.get(anchorName);
    const newItem = nextLayout.byName && nextLayout.byName.get(anchorName);
    if (!oldItem || !newItem) return null;
    const nextScale = Math.max(0.22, Math.min(3.0, Number(prevState.scale) || 1));
    const oldScreenX = prevState.tx + oldItem.x * nextScale;
    const oldScreenY = prevState.ty + oldItem.y * nextScale;
    return {
      scale: nextScale,
      tx: oldScreenX - newItem.x * nextScale,
      ty: oldScreenY - newItem.y * nextScale,
    };
  }

  function atomShapeSvg(item) {
    const r = item.r;
    if (item.isComposite) {
      const hardRing = item.isHard ? `<circle class="st-hard-ring" cx="0" cy="0" r="${(r - 3.2).toFixed(1)}" />` : '';
      const foldRing = item.isCollapsed ? `<circle class="st-fold-ring" cx="0" cy="0" r="${(r + 4.5).toFixed(1)}" />` : '';
      return `${foldRing}<circle class="st-core" cx="0" cy="0" r="${r}" />${hardRing}`;
    }
    const s = r * 2;
    const hardRect = item.isHard ? `<rect class="st-hard-ring" x="${(-r + 3).toFixed(1)}" y="${(-r + 3).toFixed(1)}" width="${(s - 6).toFixed(1)}" height="${(s - 6).toFixed(1)}" rx="7.5" />` : '';
    return `<rect class="st-core" x="${(-r).toFixed(1)}" y="${(-r).toFixed(1)}" width="${s}" height="${s}" rx="10" />${hardRect}`;
  }

  function renderSkillTreeSvg(layout, state = {}) {
    const selectedName = state.selectedName || null;
    const query = String(state.query || '').trim().toLowerCase();
    const ancestors = state.ancestors instanceof Set ? state.ancestors : new Set();
    const simPathSet = state.simPathSet instanceof Set ? state.simPathSet : new Set();
    const simHitName = state.simHitName || null;
    const simCtxSet = state.simCtxSet instanceof Set ? state.simCtxSet : new Set();
    const simHalted = !!state.simHalted;
    const simActive = simPathSet.size > 0 || !!simHitName || simCtxSet.size > 0;

    const matchSet = new Set();
    if (query) {
      for (const item of layout.nodes) {
        const n = item.node || {};
        const lbl = n.label && typeof n.label === 'object' ? `${n.label.zh || ''} ${n.label.en || ''}` : '';
        if (`${item.name} ${item.label} ${n.about || ''} ${lbl}`.toLowerCase().includes(query)) {
          matchSet.add(item.name);
        }
      }
    }

    const edgesHtml = layout.edges.map((edge) => {
      const onSelectedPath = ancestors.has(edge.from) && ancestors.has(edge.to);
      const onSimPath = simPathSet.has(edge.from) && simPathSet.has(edge.to);
      const toItem = layout.byName && layout.byName.get(edge.to);
      const isSimCtxEdge = onSimPath && toItem && (simCtxSet.has(edge.to) || toItem.atom === 'inject');
      const isSimStopEdge = onSimPath && simHalted && toItem && toItem.atom === 'stop';
      const queryActive = query.length > 0;
      const queryHit = !queryActive || matchSet.has(edge.from) || matchSet.has(edge.to);
      const simDim = simActive && !onSimPath;
      const cls = [
        'st-edge',
        edge.enabled ? '' : 'dim',
        onSelectedPath && !simActive ? 'sel-path' : '',
        onSimPath ? (isSimStopEdge ? 'sim-stop' : (isSimCtxEdge ? 'sim-ctx' : 'sim-path')) : '',
        simDim ? 'sim-dim' : '',
        queryActive && !queryHit ? 'muted' : '',
      ].filter(Boolean).join(' ');
      const ordHtml = edge.order !== null
        ? `<text class="st-ord${simDim ? ' sim-dim' : ''}" x="${edge.orderX}" y="${edge.orderY}" text-anchor="middle">${edge.order}</text>`
        : '';
      return `<path class="${cls}" d="${edge.d}" stroke-width="${edge.weight}" data-edge="${esc(edge.id)}" />${ordHtml}`;
    }).join('');

    const nodesHtml = layout.nodes.map((item) => {
      const isSelected = selectedName === item.name;
      const isOnSelPath = ancestors.has(item.name);
      const isSimHit = simHitName === item.name;
      const isSimCtx = simCtxSet.has(item.name);
      const isSimPath = simPathSet.has(item.name);
      const isSimStop = (isSimHit || isSimPath) && simHalted && item.atom === 'stop';
      const isSimDim = simActive && !isSimPath && !isSimHit && !isSimCtx;
      const isQueryMatch = query.length > 0 && matchSet.has(item.name);
      const isMuted = query.length > 0 && !isQueryMatch && !isSelected;

      const cls = [
        'st-node',
        `atom-${item.atom}`,
        item.isComposite ? 'is-comp' : 'is-leaf',
        `tier-${item.tier}`,
        item.isCustom ? 'custom' : '',
        item.isHard ? 'hard' : '',
        item.isCollapsed ? 'collapsed' : '',
        item.lit ? 'lit' : '',
        item.enabled ? '' : 'dim',
        isSelected ? 'on' : '',
        isOnSelPath && !simActive ? 'sel-path' : '',
        isSimPath ? 'sim-path' : '',
        isSimHit ? 'sim-hit' : '',
        isSimCtx ? 'sim-ctx' : '',
        isSimStop ? 'sim-stop' : '',
        isSimDim ? 'sim-dim' : '',
        isQueryMatch ? 'q-hit' : '',
        isMuted ? 'muted' : '',
      ].filter(Boolean).join(' ');

      const shortLabel = truncateLabel(item.label, 14);
      const hasRes = Boolean(item.resBadge);
      const labelAbove = layout.layoutMode === 'up' && item.depth > 0 && item.childrenCount === 0;
      const labelY = labelAbove ? -(item.r + 14) : (item.r + (hasRes ? 25 : 18));

      const gateSvg = item.hasGuard
        ? `<rect class="st-gate" x="${(-item.r - 3.5).toFixed(1)}" y="${(-item.r - 3.5).toFixed(1)}" width="7.5" height="7.5" rx="1.4" transform="rotate(45 ${(-item.r).toFixed(1)} ${(-item.r).toFixed(1)})" />`
        : '';
      const coolSvg = item.hasCooldown
        ? `<g class="st-cool" transform="translate(${(item.r - 1).toFixed(1)}, ${(item.r - 1).toFixed(1)})"><circle r="6.2" /><text x="0" y="2.8" text-anchor="middle">t</text></g>`
        : '';
      let resSvg = '';
      if (hasRes) {
        const rw = Math.max(24, Math.round(item.resBadge.length * 6.4 + 10));
        resSvg = `<g class="st-res" transform="translate(0, ${(item.r + 2).toFixed(1)})">
          <rect x="${(-rw / 2).toFixed(1)}" y="-6.5" width="${rw}" height="13" rx="3.5" />
          <text x="0" y="3" text-anchor="middle">${esc(item.resBadge)}</text>
        </g>`;
      }

      let foldBadge = '';
      if (item.isCollapsed && item.hiddenCount > 0) {
        const foldText = `${item.hiddenCount}`;
        const fw = Math.max(20, Math.round(foldText.length * 6.8 + 10));
        foldBadge = `<g class="st-fold is-collapsed" data-bt-fold="${esc(item.name)}" transform="translate(${(item.r + 2).toFixed(1)}, ${(-item.r - 2).toFixed(1)})" role="button">
          <rect x="${(-fw / 2).toFixed(1)}" y="-9.5" width="${fw}" height="19" rx="9.5" />
          <text x="0" y="3.5" text-anchor="middle">${esc(foldText)}</text>
        </g>`;
      } else if (item.canFold && item.childrenCount > 0) {
        foldBadge = `<g class="st-fold is-open" data-bt-fold="${esc(item.name)}" transform="translate(${(item.r + 2).toFixed(1)}, ${(-item.r - 2).toFixed(1)})" role="button">
          <rect x="-9.5" y="-9.5" width="19" height="19" rx="9.5" />
          <text x="0" y="3.5" text-anchor="middle">−</text>
        </g>`;
      }

      const customDot = item.isCustom && !simActive
        ? `<circle class="st-custom-dot" cx="0" cy="${(-item.r - 5.5).toFixed(1)}" r="2.5" />`
        : '';

      return `<g class="${cls}" transform="translate(${item.x}, ${item.y})" data-bt-sel="${esc(item.name)}" data-bt-node="${esc(item.name)}" role="button" aria-label="${esc(item.label)}">
        <circle class="st-hit" cx="0" cy="0" r="${item.r + 12}" fill="transparent" />
        ${atomShapeSvg(item)}
        ${ATOM_ICONS[item.atom] || ATOM_ICONS.nothing}
        ${gateSvg}
        ${coolSvg}
        ${customDot}
        ${resSvg}
        ${foldBadge}
        <text class="st-lbl-text" x="0" y="${labelY}" text-anchor="middle">${esc(shortLabel)}</text>
      </g>`;
    }).join('');

    return `<svg class="st-svg" data-layout-w="${layout.width}" data-layout-h="${layout.height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(tt('行为树', 'Behavior Tree'))}">
      <g class="st-vp" data-st-viewport>
        <g class="st-edges">${edgesHtml}</g>
        <g class="st-nodes">${nodesHtml}</g>
      </g>
    </svg>`;
  }

  function wireSkillTreeViewport(container, layout, opts = {}) {
    if (!container) return null;
    const svg = container.querySelector('.st-svg');
    const vp = container.querySelector('[data-st-viewport]');
    if (!svg || !vp) return null;

    const state = { scale: 1, tx: 0, ty: 0 };
    const minScale = 0.22, maxScale = 3.0;
    const zoomLabel = container.querySelector('[data-st-zoom-val]');

    const stageSize = () => {
      const rect = container.getBoundingClientRect ? container.getBoundingClientRect() : { width: 390, height: 500 };
      return { cw: Math.max(280, rect.width || 390), ch: Math.max(240, rect.height || 500) };
    };

    const apply = () => {
      vp.setAttribute('transform', `translate(${state.tx.toFixed(1)} ${state.ty.toFixed(1)}) scale(${state.scale.toFixed(3)})`);
      if (zoomLabel) zoomLabel.textContent = `${Math.round(state.scale * 100)}%`;
    };

    const fit = () => {
      const { cw, ch } = stageSize();
      const fitScale = Math.min((cw - 32) / Math.max(1, layout.width), (ch - 56) / Math.max(1, layout.height));
      state.scale = Math.max(minScale, Math.min(1.0, fitScale));
      state.tx = (cw - layout.width * state.scale) / 2;
      state.ty = (ch - layout.height * state.scale) / 2;
      apply();
    };

    const zoomBy = (factor, anchorX, anchorY) => {
      const { cw, ch } = stageSize();
      const ax = anchorX ?? cw / 2, ay = anchorY ?? ch / 2;
      const prev = state.scale;
      const next = Math.max(minScale, Math.min(maxScale, prev * factor));
      if (Math.abs(next - prev) < 0.001) return;
      const ratio = next / prev;
      state.tx = ax - (ax - state.tx) * ratio;
      state.ty = ay - (ay - state.ty) * ratio;
      state.scale = next;
      apply();
    };

    const zoomTo = (nextScale, anchorX, anchorY) => {
      const { cw, ch } = stageSize();
      const ax = anchorX ?? cw / 2, ay = anchorY ?? ch / 2;
      const prev = state.scale;
      const next = Math.max(minScale, Math.min(maxScale, nextScale));
      const ratio = next / Math.max(0.001, prev);
      state.tx = ax - (ax - state.tx) * ratio;
      state.ty = ay - (ay - state.ty) * ratio;
      state.scale = next;
      apply();
    };

    const setState = (next) => {
      if (!next) return;
      state.scale = next.scale; state.tx = next.tx; state.ty = next.ty;
      apply();
    };

    const centerOnNode = (name) => {
      const item = layout.byName && layout.byName.get(name);
      if (!item) return;
      const { cw, ch } = stageSize();
      state.scale = Math.max(state.scale, 0.9);
      state.tx = cw / 2 - item.x * state.scale;
      state.ty = ch / 2 - item.y * state.scale;
      apply();
    };

    // Multi-touch pinch + single-pointer pan + reliable tap target tracking
    const pointers = new Map();
    let dragging = false, moved = false, capturedId = null;
    let startX = 0, startY = 0, origTx = 0, origTy = 0;
    let downNodeName = '', downFoldName = '';
    let pinchDist = 0;
    let lastTapTime = 0, lastTapNode = '';

    const clientToSvg = (cx, cy) => {
      const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: cx - rect.left, y: cy - rect.top };
    };

    svg.onpointerdown = (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        dragging = false;
        downNodeName = ''; downFoldName = '';
        const pts = [...pointers.values()];
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const foldHit = e.target && e.target.closest ? e.target.closest('[data-bt-fold]') : null;
      const nodeHit = e.target && e.target.closest ? e.target.closest('[data-bt-sel]') : null;
      downFoldName = foldHit ? foldHit.dataset.btFold : '';
      downNodeName = nodeHit ? nodeHit.dataset.btSel : '';
      dragging = true;
      moved = false;
      capturedId = null;
      startX = e.clientX; startY = e.clientY;
      origTx = state.tx; origTy = state.ty;
    };

    svg.onpointermove = (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 10 && dist > 10) {
          const mid = clientToSvg((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
          zoomBy(dist / pinchDist, mid.x, mid.y);
          pinchDist = dist;
          moved = true;
        }
        return;
      }
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        moved = true;
        container.classList.add('panning');
        if (capturedId === null) {
          capturedId = e.pointerId;
          try { svg.setPointerCapture(e.pointerId); } catch {}
        }
      }
      if (moved) {
        state.tx = origTx + dx;
        state.ty = origTy + dy;
        apply();
      }
    };

    const endPtr = (e) => {
      pointers.delete(e.pointerId);
      if (capturedId === e.pointerId) {
        try { svg.releasePointerCapture(e.pointerId); } catch {}
        capturedId = null;
      }
      if (pointers.size < 2) pinchDist = 0;
      const wasTap = dragging && !moved;
      const tapFold = downFoldName;
      const tapNode = downNodeName;
      dragging = false;
      downFoldName = '';
      downNodeName = '';
      container.classList.remove('panning');
      if (!wasTap) return;

      if (tapFold && typeof opts.onFold === 'function') {
        opts.onFold(tapFold);
        return;
      }
      if (tapNode) {
        const now = Date.now();
        if (lastTapNode === tapNode && now - lastTapTime < 300 && typeof opts.onFold === 'function') {
          const item = layout.byName && layout.byName.get(tapNode);
          if (item && item.canFold) {
            lastTapTime = 0; lastTapNode = '';
            opts.onFold(tapNode);
            return;
          }
        }
        lastTapTime = now; lastTapNode = tapNode;
        if (typeof opts.onSelect === 'function') opts.onSelect(tapNode);
        return;
      }
      if (typeof opts.onBackgroundClick === 'function') opts.onBackgroundClick();
    };
    svg.onpointerup = endPtr;
    svg.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      dragging = false; downFoldName = ''; downNodeName = ''; capturedId = null;
      container.classList.remove('panning');
    };

    svg.onwheel = (e) => {
      e.preventDefault();
      const pt = clientToSvg(e.clientX, e.clientY);
      zoomBy(e.deltaY < 0 ? 1.14 : 0.88, pt.x, pt.y);
    };

    const zin = container.querySelector('[data-st-zoom-in]');
    const zout = container.querySelector('[data-st-zoom-out]');
    const zfit = container.querySelector('[data-st-zoom-fit]');
    if (zin) zin.onclick = (e) => { e.stopPropagation(); zoomBy(1.22); };
    if (zout) zout.onclick = (e) => { e.stopPropagation(); zoomBy(0.82); };
    if (zfit) zfit.onclick = (e) => { e.stopPropagation(); fit(); };
    if (zoomLabel) zoomLabel.onclick = (e) => { e.stopPropagation(); zoomTo(1); };

    if (opts.initialState) setState(opts.initialState);
    else fit();

    return { fit, zoomBy, zoomTo, setState, centerOnNode, state };
  }

  /* ---------------- Local Format 8 Dry-Run Evaluator ---------------- */
  const DEFAULT_FACTS = {
    asleep: false,
    paused: false,
    busy: false,
    owner_active: false,
    desktop_input_active: false,
    working_in: [],
    pace_ok: true,
    proactive_mode: 'on',
    learning_mode: 'on',
    chat_mode: 'normal',
    chat_kind: 'main',
    chat_others: false,
    room_addressed: false,
    room_from_owner: true,
    room_addressed_other: false,
    idle_settled: true,
    idle_backoff_ok: true,
    fault_backoff_active: false,
    context_fill_ratio: 0.25,
    compacting: false,
    compact_backoff_ok: true,
    pending_review: false,
    unconsolidated_turns: 0,
    unconsolidated_memories: 0,
    uncurated_experience: 0,
    habit_evidence_ready: false,
    battery: 90,
  };

  function getByPath(obj, path) {
    if (!obj || typeof obj !== 'object') return undefined;
    if (path in obj) return obj[path];
    return String(path).split('.').reduce((cur, k) => (cur && typeof cur === 'object' ? cur[k] : undefined), obj);
  }

  function matchValue(actual, expected) {
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('is' in expected) return actual === expected.is;
      if ('not_is' in expected) return actual !== expected.not_is;
      if ('in' in expected) return Array.isArray(expected.in) && expected.in.includes(actual);
      if ('not_in' in expected) return Array.isArray(expected.not_in) && !expected.not_in.includes(actual);
      if ('contains' in expected) return String(actual ?? '').includes(String(expected.contains));
      if ('matches' in expected) { try { return new RegExp(expected.matches, 'i').test(String(actual ?? '')); } catch { return false; } }
      if ('below' in expected) return Number(actual) < Number(expected.below);
      if ('lte' in expected) return Number(actual) <= Number(expected.lte);
      if ('above' in expected) return Number(actual) > Number(expected.above);
      if ('gte' in expected) return Number(actual) >= Number(expected.gte);
      return false;
    }
    if (Array.isArray(expected)) return expected.includes(actual);
    return actual === expected;
  }

  function evalWhen(when, env) {
    if (!when || typeof when !== 'object') return true;
    if ('always' in when) return Boolean(when.always);
    if (Array.isArray(when.all)) return when.all.every((c) => evalWhen(c, env));
    if (Array.isArray(when.any)) return when.any.some((c) => evalWhen(c, env));
    if (when.not) return !evalWhen(when.not, env);

    if ('event' in when) {
      const ev = env.event;
      if (!ev || !ev.kind) return false;
      const kinds = Array.isArray(when.event) ? when.event : [when.event];
      const okKind = kinds.some((k) => k === '*' || k === ev.kind);
      if (!okKind) return false;
      if (when.place && ev.place !== when.place) return false;
      if (when.match && typeof when.match === 'object') {
        for (const [k, v] of Object.entries(when.match)) {
          const got = k in ev ? ev[k] : (ev.data && k in ev.data ? ev.data[k] : undefined);
          if (!matchValue(got, v)) return false;
        }
      }
      return true;
    }
    if ('outcome' in when) {
      const oc = env.outcome;
      if (!oc) return false;
      const ends = Array.isArray(when.outcome) ? when.outcome : [when.outcome];
      return ends.includes(oc);
    }
    if ('action' in when) {
      const act = env.action_desc;
      if (!act) return false;
      const verbs = Array.isArray(when.action) ? when.action : [when.action];
      return verbs.includes('*') || verbs.includes(act.kind) || verbs.includes(act.name);
    }
    if ('fact' in when) {
      const val = getByPath(env.facts, when.fact);
      if ('exists' in when) return Boolean(when.exists) === (val !== undefined && val !== null);
      if ('is' in when) return val === when.is;
      if ('not_is' in when) return val !== when.not_is;
      if ('in' in when) return Array.isArray(when.in) && when.in.includes(val);
      if ('not_in' in when) return Array.isArray(when.not_in) && !when.not_in.includes(val);
      if ('has' in when) return Array.isArray(val) ? val.includes(when.has) : String(val ?? '').includes(String(when.has));
      if ('contains' in when) return String(val ?? '').includes(String(when.contains));
      if ('below' in when || 'lt' in when) return typeof val === 'number' && val < Number(when.below ?? when.lt);
      if ('lte' in when) return typeof val === 'number' && val <= Number(when.lte);
      if ('above' in when || 'gt' in when) return typeof val === 'number' && val > Number(when.above ?? when.gt);
      if ('gte' in when) return typeof val === 'number' && val >= Number(when.gte);
      return Boolean(val);
    }
    return true;
  }

  function simulateTree(roots, probe = {}) {
    const t0 = performance.now();
    const evKind = String(probe.event || '').trim();
    const env = {
      event: evKind ? { kind: evKind, place: probe.place || 'main', addressed: Boolean(probe.addressed), ...(probe.eventData || {}) } : null,
      outcome: probe.outcome || null,
      action_desc: probe.action_desc || null,
      facts: { ...DEFAULT_FACTS, ...(probe.facts || {}) },
    };

    const litPaths = [];
    const pathSet = new Set();
    const ctxSet = new Set();
    const contexts = [];
    let primary = null;
    let halted = false;

    const tick = (node, trail) => {
      if (!node || node.enabled === false) return 'FAILURE';
      if (!evalWhen(node.when, env)) return 'FAILURE';
      const curTrail = [...trail, node.name];
      const cls = classifyAtom(node);
      const kids = Array.isArray(node.children) ? node.children : [];

      if (cls.isComposite) {
        if (cls.atom === 'parallel') {
          let anyOk = false;
          for (const c of kids) {
            if (tick(c, curTrail) === 'SUCCESS') anyOk = true;
          }
          if (anyOk) { for (const id of curTrail) pathSet.add(id); return 'SUCCESS'; }
          return 'FAILURE';
        }
        if (cls.atom === 'selector') {
          for (const c of kids) {
            if (tick(c, curTrail) === 'SUCCESS') {
              for (const id of curTrail) pathSet.add(id);
              return 'SUCCESS';
            }
          }
          return 'FAILURE';
        }
        if (cls.atom === 'sequence') {
          if (!kids.length) return 'FAILURE';
          for (const c of kids) {
            if (tick(c, curTrail) !== 'SUCCESS') return 'FAILURE';
          }
          for (const id of curTrail) pathSet.add(id);
          return 'SUCCESS';
        }
      }

      // Leaf fired
      for (const id of curTrail) pathSet.add(id);
      litPaths.push(curTrail);
      if (cls.atom === 'inject') {
        ctxSet.add(node.name);
        contexts.push(node);
      } else {
        if (cls.atom === 'stop') halted = true;
        if (!primary) primary = node;
      }
      return 'SUCCESS';
    };

    for (const r of roots || []) tick(r, []);
    const primaryAtom = primary ? classifyAtom(primary).atom : null;
    const zero_llm = primaryAtom !== 'wake';
    return {
      primary,
      contexts,
      lit_paths: litPaths,
      pathSet,
      ctxSet,
      hitName: primary ? primary.name : null,
      halted,
      zero_llm,
      duration_ms: Math.max(0.1, Math.round((performance.now() - t0) * 10) / 10),
    };
  }

  window.SkillTree = {
    TREE_LAYOUTS,
    esc,
    tt,
    treeNodeLabel,
    walkTree,
    classifyAtom,
    displayNodeLabel,
    computeTreeSummary,
    ancestorSetOf,
    findNodeByName,
    deriveProbeFromWhen,
    collectTreeProbes,
    defaultCollapsedSet,
    projectSkillTree,
    computeTreeLayout,
    computeAnchoredViewport,
    renderSkillTreeSvg,
    wireSkillTreeViewport,
    simulateTree,
  };
})();
