/**
 * @license
 * Copyright 2026 AnikethSD
 * SPDX-License-Identifier: Apache-2.0
 */
/* Database Engine Playground — UI, drag & drop and game state.
 * Everything is local: no network calls. State persists in localStorage. */
(function () {
  const D = window.DBP;
  const STORE = 'dbp-playground-v1';
  const SLOT_BY_ID = Object.fromEntries(D.SLOTS.map((s) => [s.id, s]));
  const DIM_NAME = Object.fromEntries(D.DIMS.map((d) => [d.id, d.n]));
  const LVL_LABEL = { danger: 'Danger', error: 'Error', warn: 'Warning', info: 'Note', tip: 'Tip' };

  // ── tiny DOM helper (textContent only, never innerHTML with data) ──
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }
  const $ = (id) => document.getElementById(id);
  const emptySlots = () => Object.fromEntries(D.SLOTS.map((s) => [s.id, []]));
  const colorVar = (slot) => `--c:${slot.color}`;
  const names = (ids) => ids.map((id) => (D.byId[id] ? D.byId[id].n : id));

  // ── state ──
  const defaults = {
    view: 'home', learnUi: {},
    base: 'pg', slots: emptySlots(), mission: 'checkout', theme: null, learn: true,
    unlocked: [], completed: [], usedBases: [], mistakes: 0, workload: null,
    openGroup: 'engine', tab: 'overview',
    hints: {}, stars: {}, qShown: {},
  };
  let st;
  try { st = Object.assign({}, defaults, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { st = { ...defaults }; }
  st.view = 'home'; // always open on the landing page unless a URL hash/param targets a page
  st.base = st.base === 'my' ? 'my' : 'pg';
  st.learnUi = st.learnUi && typeof st.learnUi === 'object' ? st.learnUi : {};
  st.slots = Object.assign(emptySlots(), st.slots);
  // drop unknown ids (e.g. after catalogue changes)
  Object.keys(st.slots).forEach((k) => { st.slots[k] = st.slots[k].filter((id) => D.byId[id] && D.byId[id].b === st.base); });
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch { /* private mode */ } };

  let lastAdded = null;
  let dragging = null; // { id, from: 'palette' | 'slot' }
  let result = null;

  // ── monochrome SVG helper for controls (avoids emoji in chrome) ──
  function makeSvg(paths, size) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size || 15));
    svg.setAttribute('height', String(size || 15));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(([tag, attrs]) => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      svg.append(el);
    });
    return svg;
  }
  const awardIcon = () => makeSvg([
    ['circle', { cx: '12', cy: '8', r: '5' }],
    ['path', { d: 'M8.5 12.2 7 21l5-2.8L17 21l-1.5-8.8' }],
  ], 14);
  const sunIcon = () => makeSvg([
    ['circle', { cx: '12', cy: '12', r: '4' }],
    ['path', { d: 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' }],
  ], 15);
  const moonIcon = () => makeSvg([
    ['path', { d: 'M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11Z' }],
  ], 15);
  const layersIcon = () => makeSvg([
    ['path', { d: 'M12 3 3 7.5 12 12l9-4.5L12 3Z' }],
    ['path', { d: 'm3 12 9 4.5 9-4.5' }],
    ['path', { d: 'm3 16.5 9 4.5 9-4.5' }],
  ], 18);

  // ── theme ──
  function applyTheme() {
    const theme = st.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    const btn = $('themeBtn');
    btn.replaceChildren(theme === 'dark' ? sunIcon() : moonIcon());
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  }
  $('themeBtn').addEventListener('click', () => {
    document.documentElement.classList.add('no-theme-transition');
    st.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(); save();
    void document.documentElement.offsetHeight;
    document.documentElement.classList.remove('no-theme-transition');
  });

  // ── toasts ──
  function toast(text, kind) {
    const t = h('div', { class: 'toast ' + (kind || ''), text });
    $('toasts').append(t);
    setTimeout(() => t.remove(), 2800);
  }

  // ── actions ──
  function place(id, targetSlot) {
    const c = D.byId[id];
    if (!c || c.b !== st.base) return;
    const slot = SLOT_BY_ID[c.slot];
    if (targetSlot && targetSlot !== c.slot) {
      st.mistakes += 1;
      const el = document.querySelector(`.slot[data-slot="${targetSlot}"]`);
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 450); }
      toast(`${c.n} belongs in L${slot.layer} · ${slot.n}`, 'bad');
      update();
      return;
    }
    const list = st.slots[c.slot];
    if (list.includes(id)) { toast(`${c.n} is already in your stack`); return; }
    if (!slot.multi && list.length) {
      toast(`Swapped ${D.byId[list[0]].n} → ${c.n}`);
      st.slots[c.slot] = [id];
    } else list.push(id);
    if (c.slot === 'engine' && !st.usedBases.includes(st.base)) st.usedBases.push(st.base);
    lastAdded = id;
    update();
  }
  function remove(id) {
    Object.keys(st.slots).forEach((k) => { st.slots[k] = st.slots[k].filter((x) => x !== id); });
    update();
  }
  const isPlaced = (id) => Object.values(st.slots).some((l) => l.includes(id));
  const anyPlaced = () => Object.values(st.slots).some((l) => l.length);

  function setBase(base) {
    if (base === st.base) return;
    if (anyPlaced() && !window.confirm('Switching database family clears your current stack. Continue?')) return;
    st.base = base; st.slots = emptySlots(); st.workload = null; st.openGroup = 'engine';
    update();
  }
  function loadPreset(p) {
    st.slots = emptySlots();
    p.ids.forEach((id) => { const c = D.byId[id]; if (c) st.slots[c.slot].push(id); });
    if (!st.usedBases.includes(st.base)) st.usedBases.push(st.base);
    st.workload = null;
    toast(`Loaded preset: ${p.n}`);
    update();
  }
  function openGroup(slotId, scroll) {
    st.openGroup = slotId;
    $('searchBox').value = '';
    renderPalette();
    save();
    if (scroll) {
      const g = document.querySelector(`.group[data-slot="${slotId}"]`);
      if (g) g.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // ── hover card ──
  const pop = $('pop');
  let popTimer = null;
  function fxChips(obj) {
    return Object.entries(obj || {}).filter(([, v]) => v).map(([k, v]) =>
      h('span', { class: v > 0 ? 'up' : 'down' }, `${v > 0 ? '+' : '−'}${Math.abs(v)} ${DIM_NAME[k] || k}`));
  }
  function buildPop(c) {
    const slot = SLOT_BY_ID[c.slot];
    const placed = isPlaced(c.id);
    const body = [h('p', null, c.d)];

    if (c.base) {
      const strong = Object.entries(c.base).filter(([, v]) => v >= 60).sort((a, b) => b[1] - a[1]);
      const weak = Object.entries(c.base).filter(([, v]) => v <= 25).sort((a, b) => a[1] - b[1]).slice(0, 4);
      if (strong.length) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Strong at'), h('div', { class: 'fx' }, strong.map(([k, v]) => h('span', { class: 'up' }, `${DIM_NAME[k]} ${v}`)))));
      if (weak.length) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Weak at'), h('div', { class: 'fx' }, weak.map(([k, v]) => h('span', { class: 'down' }, `${DIM_NAME[k]} ${v}`)))));
    } else {
      const fx = fxChips(c.fx);
      if (fx.length) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Effect when active'), h('div', { class: 'fx' }, fx)));
    }
    if (c.needs) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Requires one of'), h('div', { class: 'list' }, names(c.needs.any).join(' · '))));
    if (c.engines) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Works with engine'), h('div', { class: 'list' }, names(c.engines).join(' · '))));
    if (c.conflicts && c.conflicts.length) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Conflicts with'), h('div', { class: 'list' }, names(c.conflicts.map((x) => x.id)).join(' · '))));
    if (c.flavors) body.push(h('div', { class: 'pop-sec' }, h('span', null, 'Available in'), h('div', { class: 'list' }, c.flavors.join(' · '))));
    if (placed && result && result.inactive.has(c.id)) {
      body.push(h('div', { class: 'callout warn' }, 'Not active in your stack', c.needs ? ` — ${c.needs.msg}` : ' — see Checks on the right.'));
    }
    if (c.note) body.push(h('div', { class: 'callout ' + c.note.lvl }, c.note.t));
    const snippet = c.sql || c.conf;
    if (snippet) body.push(h('pre', { class: 'code' }, snippet));

    const foot = placed
      ? 'In your stack · click × or drag back to the left to remove'
      : `Drag onto L${slot.layer} · ${slot.n} — or click to add`;
    pop.style.cssText = colorVar(slot);
    pop.replaceChildren(
      h('div', { class: 'pop-head' },
        h('div', { class: 'pop-layer' }, h('span', { class: 'lbadge' }, `L${slot.layer}`), slot.n, placed ? ' · added' : ''),
        h('h4', null, c.n)),
      h('div', { class: 'pop-body' }, body),
      h('div', { class: 'pop-foot' }, foot));
  }
  function positionPop(anchor) {
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth; const ph = pop.offsetHeight; const gap = 12;
    let left = r.right + gap;
    if (left + w > window.innerWidth - 8) left = r.left - w - gap;
    if (left < 8) left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left));
    let top = r.top - 8;
    if (top + ph > window.innerHeight - 8) top = window.innerHeight - ph - 8;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(Math.max(8, top))}px`;
  }
  function showPop(anchor, c) {
    clearTimeout(popTimer);
    popTimer = setTimeout(() => {
      if (dragging) return;
      buildPop(c);
      pop.style.visibility = 'hidden';
      pop.hidden = false;
      positionPop(anchor);
      pop.style.visibility = '';
    }, 140);
  }
  function hidePop() { clearTimeout(popTimer); popTimer = setTimeout(() => { pop.hidden = true; }, 60); }
  function hidePopNow() { clearTimeout(popTimer); pop.hidden = true; }
  function bindPop(el, c) {
    el.addEventListener('mouseenter', () => showPop(el, c));
    el.addEventListener('mouseleave', hidePop);
    el.addEventListener('focus', () => showPop(el, c));
    el.addEventListener('blur', hidePop);
  }
  document.addEventListener('scroll', hidePopNow, true);

  // ── drag helpers ──
  function startDrag(e, id, from) {
    hidePopNow();
    dragging = { id, from };
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    document.body.classList.add('is-dragging');
    document.body.classList.toggle('guide', !!st.learn);
    if (st.learn) {
      const el = document.querySelector(`.slot[data-slot="${D.byId[id].slot}"]`);
      if (el) el.classList.add('target');
    }
    if (from === 'slot') paletteCol.classList.add('remove-target');
  }
  function endDrag() {
    dragging = null;
    document.body.classList.remove('is-dragging', 'guide');
    paletteCol.classList.remove('remove-target');
    document.querySelectorAll('.slot.target, .slot.over').forEach((el) => el.classList.remove('target', 'over'));
  }
  document.addEventListener('dragend', endDrag);

  // palette accepts chips dragged out of the stack (= remove)
  const paletteCol = document.querySelector('.palette-col');
  paletteCol.addEventListener('dragover', (e) => { if (dragging && dragging.from === 'slot') e.preventDefault(); });
  paletteCol.addEventListener('drop', (e) => {
    if (!dragging || dragging.from !== 'slot') return;
    e.preventDefault();
    const id = dragging.id; endDrag(); remove(id);
  });

  // ── render: palette (accordion, one group per layer colour) ──
  function renderPalette() {
    const q = $('searchBox').value.trim().toLowerCase();
    const groups = D.SLOTS.map((slot) => {
      const all = D.COMPONENTS.filter((c) => c.b === st.base && c.slot === slot.id);
      const items = all.filter((c) => !q || (c.n + ' ' + c.d).toLowerCase().includes(q));
      if (!items.length) return null;
      const used = st.slots[slot.id].length;
      const open = q ? true : st.openGroup === slot.id;
      const chips = items.map((c) => {
        const toggle = () => { hidePopNow(); isPlaced(c.id) ? remove(c.id) : place(c.id); };
        const chip = h('div', {
          class: 'chip' + (isPlaced(c.id) ? ' placed' : ''), draggable: 'true', tabindex: '0', role: 'button',
          'data-id': c.id,
          'aria-label': `${c.n}. ${isPlaced(c.id) ? 'Press Enter to remove' : `Press Enter to add to ${slot.n}`}`,
          ondragstart: (e) => startDrag(e, c.id, 'palette'),
          onclick: toggle,
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } },
        }, c.n, c.note && c.note.lvl !== 'info' ? h('span', { class: 'dot ' + c.note.lvl, title: c.note.lvl === 'danger' ? 'Risky' : 'Has caveats' }) : null);
        bindPop(chip, c);
        return chip;
      });
      return h('div', { class: 'group' + (open ? ' open' : ''), 'data-slot': slot.id, style: colorVar(slot) },
        h('button', {
          class: 'group-head', 'aria-expanded': String(open),
          onclick: () => { st.openGroup = st.openGroup === slot.id ? null : slot.id; renderPalette(); save(); },
        },
        h('span', { class: 'lbadge' }, `L${slot.layer}`),
        h('span', { class: 'gname' }, slot.n),
        h('span', { class: 'gcount' + (used ? ' has' : '') }, q ? `${items.length} match` : used ? `${used} added` : `${all.length}`),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '▶')),
        h('div', { class: 'group-body' },
          h('p', { class: 'group-hint' }, slot.hint),
          h('div', { class: 'chips' }, chips)));
    }).filter(Boolean);
    $('palette').replaceChildren(...(groups.length ? groups : [h('p', { class: 'empty-note' }, 'No components match your search.')]));

    document.querySelectorAll('#baseSeg button').forEach((b) => {
      b.classList.toggle('on', b.dataset.base === st.base);
      b.setAttribute('aria-selected', String(b.dataset.base === st.base));
    });
    const sel = $('presetSel');
    sel.replaceChildren(h('option', { value: '' }, 'Load a preset…'), ...D.PRESETS[st.base].map((p, i) => h('option', { value: String(i) }, p.n)));
  }

  // ── render: stack ──
  function renderStack() {
    const inactive = result.inactive;
    const nodes = D.SLOTS.map((slot) => {
      const ids = st.slots[slot.id];
      const body = ids.length
        ? ids.map((id) => {
          const c = D.byId[id];
          const chip = h('span', {
            class: 'pchip' + (inactive.has(id) ? ' inactive' : '') + (id === lastAdded ? ' fresh' : ''), draggable: 'true',
            tabindex: '0', 'data-id': id,
            ondragstart: (e) => startDrag(e, id, 'slot'),
          }, c.n, h('button', { 'aria-label': `Remove ${c.n}`, title: 'Remove', onclick: (e) => { e.stopPropagation(); hidePopNow(); remove(id); } }, '×'));
          bindPop(chip, c);
          return chip;
        })
        : [h('div', { class: 'drop-zone' },
          h('span', null, slot.required ? 'Start here — drop a table engine' : 'Drop a component here'),
          h('button', { onclick: () => openGroup(slot.id, true) }, 'Browse →'))];
      const el = h('div', {
        class: `slot ${ids.length ? 'filled' : 'empty'}${slot.required ? ' required' : ''}`, 'data-slot': slot.id, style: colorVar(slot),
        ondragover: (e) => { if (dragging) { e.preventDefault(); el.classList.add('over'); } },
        ondragleave: (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); },
        ondrop: (e) => {
          e.preventDefault();
          const id = dragging ? dragging.id : e.dataTransfer.getData('text/plain');
          const from = dragging ? dragging.from : 'palette';
          endDrag();
          if (!D.byId[id]) return;
          if (from === 'slot' && D.byId[id].slot === slot.id) return; // dropped back where it was
          place(id, slot.id);
        },
      },
      h('div', { class: 'slot-head', title: 'Show these components on the left', onclick: () => openGroup(slot.id, true) },
        h('span', { class: 'lbadge' }, `L${slot.layer}`),
        h('strong', null, slot.n),
        h('span', { class: 'hint' }, slot.hint),
        slot.required && !ids.length ? h('span', { class: 'req' }, 'Required') : null),
      h('div', { class: 'slot-body' }, body));
      return el;
    });
    $('stack').replaceChildren(...nodes);
    lastAdded = null;
  }

  // ── missions: shared helpers ──
  const CATS = D.MISSION_CATS;
  const LEVELS = D.MISSION_LEVELS;
  const FAM_LABEL = { pg: 'PostgreSQL', my: 'MySQL family', any: 'Either family' };
  const MISSION_BY_ID = Object.fromEntries(D.MISSIONS.map((m) => [m.id, m]));
  const HINT_COST = [0, 1, 2]; // stars lost for: no hint, goals revealed, answer revealed
  const tile = (m, cls) => h('span', { class: 'mtile' + (cls ? ' ' + cls : ''), style: `--mc:${CATS[m.cat].color}`, 'aria-hidden': 'true' }, m.icon);
  const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const isDone = (m) => st.completed.includes(m.id);
  const hintOf = (m) => st.hints[m.id] || 0;
  const goalsVisible = (m) => hintOf(m) >= 1 || isDone(m);
  const starsOf = (m) => st.stars[m.id] || (isDone(m) ? 3 : 0);
  const totalStars = () => D.MISSIONS.reduce((s, m) => s + starsOf(m), 0);
  const evalMission = (m) => m.checks.map((c) => ({ t: c.t, ok: !!result.engine && c.f(result) }));

  function startMission(m) {
    if (m.family !== 'any' && m.family !== st.base) {
      if (anyPlaced() && !window.confirm(`This case study runs on ${FAM_LABEL[m.family]}. Switching family clears your current stack. Continue?`)) return;
      st.base = m.family; st.slots = emptySlots(); st.workload = null; st.openGroup = 'engine';
    }
    st.mission = m.id;
    closeBoard();
    update();
    toast(`Mission started: ${m.n}`);
  }
  function loadAnswer(m, fam) {
    if (anyPlaced() && !window.confirm('Loading the reference build replaces your current stack. Continue?')) return;
    st.base = fam; st.slots = emptySlots(); st.workload = null;
    m.answer[fam].forEach((id) => { const c = D.byId[id]; if (c) st.slots[c.slot].push(id); });
    if (!st.usedBases.includes(fam)) st.usedBases.push(fam);
    st.mission = m.id;
    closeBoard();
    update();
  }
  function revealHint(m, level) {
    if (!isDone(m)) st.hints[m.id] = Math.max(hintOf(m), level);
    save(); renderBoard(); renderMission();
  }

  // ── render: mission card (middle column) ──
  function renderMission() {
    const box = $('mission');
    const m = MISSION_BY_ID[st.mission];
    const doneCount = D.MISSIONS.filter(isDone).length;
    if (!m) {
      box.className = 'panel mission free';
      box.style.cssText = '--mc:var(--accent)';
      box.replaceChildren(h('div', { class: 'm-head' },
        h('span', { class: 'mtile free-tile', 'aria-hidden': 'true' }, layersIcon()),
        h('div', { class: 'm-title' }, h('b', null, 'Free play'), h('small', null, `Build anything, or take on one of ${D.MISSIONS.length} case-study missions (${doneCount} done).`)),
        h('button', { class: 'btn primary', onclick: () => openBoard(null) }, 'Choose a mission')));
      return;
    }
    const res = evalMission(m);
    const passed = res.filter((x) => x.ok).length;
    const done = passed === res.length;
    const visible = goalsVisible(m);
    const wrongFamily = m.family !== 'any' && m.family !== st.base;
    box.className = 'panel mission' + (done ? ' done' : '');
    box.style.cssText = `--mc:${CATS[m.cat].color}`;
    box.replaceChildren(...[
      h('div', { class: 'm-head' }, tile(m),
        h('div', { class: 'm-title' }, h('b', null, m.n),
          h('small', null, `${m.co} · ${LEVELS[m.lvl]} · ${FAM_LABEL[m.family]}`, st.stars[m.id] ? h('span', { class: 'stars' }, '  ' + starStr(st.stars[m.id])) : null)),
        h('button', { class: 'btn primary', onclick: () => openBoard(m.id) }, 'Case study'),
        h('button', { class: 'btn', title: 'Browse all missions', onclick: () => openBoard(null) }, 'Missions', h('span', { class: 'count' }, `${doneCount}/${D.MISSIONS.length}`))),
      wrongFamily ? h('div', { class: 'callout warn' }, `This case study runs on ${FAM_LABEL[m.family]}. Switch family on the left to build it.`) : null,
      h('div', { class: 'm-prog' },
        h('div', { class: 'progress' }, h('i', { style: `width:${(passed / res.length) * 100}%` })),
        h('span', null, `${passed}/${res.length} goals met`)),
      h('ul', { class: 'checkpills' }, res.map((x, i) => h('li', { class: (x.ok ? 'pass' : '') + (visible ? '' : ' secret') }, visible ? x.t : `Hidden goal ${i + 1}`))),
      !visible ? h('p', { class: 'm-note' }, 'The goals are hidden, so work them out from the case study. You can reveal them in the case study for −1 ★.') : null,
    ].filter(Boolean));
    if (done && !isDone(m)) {
      const stars = Math.max(1, 3 - HINT_COST[hintOf(m)]);
      st.completed.push(m.id);
      st.stars[m.id] = Math.max(st.stars[m.id] || 0, stars);
      toast(`Mission complete: ${m.n}  ${starStr(stars)}`, 'win');
      save();
      renderMission();
    }
  }

  // ── mission board (dialog) ──
  const dlg = $('missionDlg');
  const board = { sel: null, fam: 'all' };
  function openBoard(id) {
    board.sel = id || board.sel || st.mission || D.MISSIONS[0].id;
    if (!MISSION_BY_ID[board.sel]) board.sel = D.MISSIONS[0].id;
    hidePopNow();
    renderBoard(true);
    if (!dlg.open) dlg.showModal();
    const sel = dlg.querySelector('.mcard.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  function closeBoard() { if (dlg.open) dlg.close(); }
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeBoard(); });

  function renderBoard(resetDetail) {
    if (!dlg.open && !resetDetail) return;
    const prevList = dlg.querySelector('.mlist-items');
    const prevDetail = dlg.querySelector('.cs-scroll');
    const listTop = prevList ? prevList.scrollTop : 0;
    const detailTop = prevDetail && !resetDetail ? prevDetail.scrollTop : 0;

    const doneCount = D.MISSIONS.filter(isDone).length;
    const fams = [['all', 'All'], ['pg', 'PostgreSQL'], ['my', 'MySQL'], ['any', 'Either']];
    const filters = h('div', { class: 'seg fams', role: 'tablist', 'aria-label': 'Filter missions' }, fams.map(([id, label]) => {
      const n = id === 'all' ? D.MISSIONS.length : D.MISSIONS.filter((m) => m.family === id).length;
      return h('button', { class: board.fam === id ? 'on' : '', role: 'tab', 'aria-selected': String(board.fam === id), onclick: () => { board.fam = id; renderBoard(); } }, label, h('small', null, n));
    }));
    const items = D.MISSIONS.filter((m) => board.fam === 'all' || m.family === board.fam).map((m) => h('button', {
      class: 'mcard' + (m.id === board.sel ? ' sel' : '') + (isDone(m) ? ' done' : ''), 'data-id': m.id,
      style: `--mc:${CATS[m.cat].color}`,
      onclick: () => { board.sel = m.id; renderBoard(true); },
    }, tile(m),
    h('span', { class: 'mc-text' }, h('b', null, m.n), h('small', null, `${m.co} · ${CATS[m.cat].n}`)),
    h('span', { class: 'mc-side' },
      isDone(m) ? h('span', { class: 'stars' }, starStr(starsOf(m))) : h('span', { class: 'lvl l' + m.lvl, title: LEVELS[m.lvl] }, LEVELS[m.lvl]),
      st.mission === m.id ? h('span', { class: 'now' }, 'Active') : null)));

    const head = h('div', { class: 'dlg-head' },
      h('div', null, h('h2', null, 'Mission board'),
        h('p', null, `${doneCount}/${D.MISSIONS.length} completed · ${totalStars()} of ${D.MISSIONS.length * 3} ★ · exam-style case studies`)),
      h('button', { class: 'btn icon', 'aria-label': 'Close', title: 'Close (Esc)', onclick: closeBoard }, '×'));
    const list = h('div', { class: 'mlist' }, filters, h('div', { class: 'mlist-items' }, items.length ? items : h('p', { class: 'empty-note' }, 'No missions.')));
    dlg.replaceChildren(head, h('div', { class: 'dlg-body' }, list, renderDetail(MISSION_BY_ID[board.sel])));
    dlg.querySelector('.mlist-items').scrollTop = listTop;
    dlg.querySelector('.cs-scroll').scrollTop = detailTop;
  }

  function renderDetail(m) {
    const done = isDone(m);
    const hint = hintOf(m);
    const qOpen = st.qShown[m.id] || done || hint > 0;
    const color = CATS[m.cat].color;
    const ul = (arr) => h('ul', null, arr.map((x) => h('li', null, x)));
    const csec = (title, ...kids) => h('section', { class: 'cs-sec' }, h('h5', null, title), ...kids);
    const tag = (t, cls) => h('span', { class: 'tag' + (cls ? ' ' + cls : '') }, t);

    const parts = [
      h('header', { class: 'cs-head' }, tile(m, 'big'),
        h('div', null,
          h('div', { class: 'cs-tags' }, h('span', { class: 'tag cat', style: `--mc:${color}` }, CATS[m.cat].n), tag(LEVELS[m.lvl]), tag(FAM_LABEL[m.family]), done ? tag(`Completed ${starStr(starsOf(m))}`, 'ok') : null),
          h('h3', null, m.n),
          h('p', { class: 'cs-co' }, h('b', null, m.co), ' — ', m.brief))),
      csec('Company overview', h('p', null, m.story[0])),
      csec('The situation', m.story.slice(1).map((p) => h('p', null, p))),
      m.env.length ? csec('Existing technical environment', ul(m.env)) : null,
      csec('Business & technical requirements', ul(m.reqs)),
      h('blockquote', { class: 'cs-quote', style: `--mc:${color}` }, h('p', null, `“${m.quote.t}”`), h('cite', null, `— ${m.quote.who}`)),
      qOpen
        ? h('div', { class: 'cs-q' }, h('span', { class: 'lbl' }, 'Question'), h('p', null, m.q),
          h('p', { class: 'cs-q-how' }, 'Answer by building the stack: drag components onto the layers. The hidden goals are checked as you build.'))
        : h('button', { class: 'cs-q locked', onclick: () => { st.qShown[m.id] = true; save(); renderBoard(); } },
          h('span', { class: 'lbl' }, 'Hidden question'), h('p', null, 'Read the case study first, then click to reveal the question.')),
    ];

    // hints: goals first, then the reference answer
    if (goalsVisible(m)) {
      const goals = st.mission === m.id ? evalMission(m) : m.checks.map((c) => ({ t: c.t, ok: false }));
      parts.push(csec('Scoring goals', h('ul', { class: 'goal-list' }, goals.map((g) => h('li', { class: g.ok ? 'pass' : '' }, g.t)))));
    }
    if (!done && hint < 2) {
      parts.push(h('div', { class: 'hint-row' },
        h('span', { class: 'hint-label' }, 'Stuck?'),
        hint < 1 ? h('button', { class: 'btn', onclick: () => revealHint(m, 1) }, 'Reveal scoring goals', h('span', { class: 'cost' }, '−1 ★')) : null,
        h('button', { class: 'btn', onclick: () => revealHint(m, 2) }, 'Show reference answer', h('span', { class: 'cost' }, hint < 1 ? '−2 ★' : '−1 ★'))));
    }
    if (hint >= 2 || done) {
      parts.push(csec('Reference answer', Object.keys(m.answer).map((fam) => h('div', { class: 'answer' },
        h('div', { class: 'answer-head' }, h('b', null, FAM_LABEL[fam]), h('button', { class: 'btn small', onclick: () => loadAnswer(m, fam) }, 'Load this build')),
        h('div', { class: 'chips' }, m.answer[fam].map((id) => {
          const c = D.byId[id]; const slot = SLOT_BY_ID[c.slot];
          return h('span', { class: 'chip static', style: colorVar(slot), title: `L${slot.layer} · ${slot.n}` }, c.n);
        }))))),
      csec('Why this works', h('p', { class: 'debrief' }, m.debrief)));
    }

    const foot = h('div', { class: 'cs-foot' },
      h('button', { class: 'btn', onclick: () => { st.mission = ''; closeBoard(); update(); } }, 'Free play'),
      h('span', { class: 'spacer' }),
      st.mission === m.id
        ? h('button', { class: 'btn primary', onclick: closeBoard }, 'Continue building')
        : h('button', { class: 'btn primary', onclick: () => startMission(m) }, done ? 'Replay mission' : 'Start mission →'));
    return h('div', { class: 'mdetail' }, h('div', { class: 'cs-scroll', tabindex: '-1', autofocus: true }, parts), foot);
  }

  // ── achievements (header dropdown) ──
  function checkAchievements() {
    D.ACHIEVEMENTS.forEach((a) => {
      if (st.unlocked.includes(a.id)) return;
      const ok = a.id === 'bilingual' ? st.usedBases.length >= 2 : a.f(result);
      if (ok) { st.unlocked.push(a.id); toast(`Achievement unlocked: ${a.n}`, 'win'); }
    });
    $('badgePanel').replaceChildren(h('h4', null, 'Achievements'),
      ...D.ACHIEVEMENTS.map((a) => h('div', { class: 'ach' + (st.unlocked.includes(a.id) ? ' on' : '') },
        h('span', { class: 'ic' }, a.icon), h('div', null, h('b', null, a.n), h('small', null, a.d)))));
    $('badgeBtn').replaceChildren(awardIcon(), h('span', null, `${st.unlocked.length}/${D.ACHIEVEMENTS.length}`));
    const miss = $('statMistakes');
    miss.textContent = `${st.mistakes} ${st.mistakes === 1 ? 'miss' : 'misses'}`;
    miss.classList.toggle('bad', st.mistakes > 0);
  }
  $('badgeBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const p = $('badgePanel'); p.hidden = !p.hidden;
    $('badgeBtn').setAttribute('aria-expanded', String(!p.hidden));
  });
  document.addEventListener('click', (e) => {
    const p = $('badgePanel');
    if (!p.hidden && !p.contains(e.target)) { p.hidden = true; $('badgeBtn').setAttribute('aria-expanded', 'false'); }
  });

  // ── render: analysis ──
  const sec = (title, ...kids) => h('div', { class: 'sec' }, h('h4', null, ...[].concat(title)), ...kids);

  function overviewTab(r) {
    const checks = r.checks.length
      ? h('ul', { class: 'checks' }, r.checks.map((c) => h('li', { class: c.lvl }, h('span', { class: 'lv' }, LVL_LABEL[c.lvl]), h('span', null, c.t))))
      : h('div', { class: 'all-good' }, '✓ No issues found in this configuration.');
    const bars = h('div', { class: 'bars' }, D.DIMS.map((d) => {
      const v = r.scores[d.id];
      return h('div', { class: 'bar' }, h('span', { title: d.n }, d.n),
        h('div', { class: 'track' }, h('div', { class: 'fill' + (v >= 75 ? ' hi' : v < 30 ? ' lo' : ''), style: `width:${v}%` })),
        h('span', { class: 'v' }, v));
    }));
    return [
      sec('Checks', checks),
      sec('Capabilities', bars),
      r.caps.length ? sec('What it can do', h('div', { class: 'caps' }, r.caps.map((c) => h('span', { class: 'cap' }, c)))) : null,
    ];
  }

  function dataTab(r) {
    const good = r.fits.filter((f) => !f.gated).slice(0, 3);
    const poor = r.fits.filter((f) => !good.includes(f) && (f.gated || f.fit < 55));
    const selId = good.some((f) => f.w.id === st.workload) ? st.workload : good[0] && good[0].w.id;
    const sel = r.fits.find((f) => f.w.id === selId);
    const cards = good.map((f) => h('button', {
      class: 'fit' + (f.w.id === selId ? ' sel' : ''),
      onclick: () => { st.workload = f.w.id; save(); renderAnalysis(); },
    },
    h('span', { class: 'emo' }, f.w.icon),
    h('span', null, h('div', { class: 't' }, f.w.n), h('div', { class: 'why' }, `Best: ${DIM_NAME[f.strong.k]} · Weakest: ${DIM_NAME[f.weak.k]}`)),
    h('span', { class: 'pct' }, `${f.fit}%`)));
    const out = [sec('Best suited data', h('div', { class: 'fits' }, cards))];
    if (poor.length) {
      out.push(sec('Not a good fit', h('div', { class: 'poor' },
        poor.map((f) => h('span', { title: f.gated ? f.w.reqMsg : `Weakest: ${DIM_NAME[f.weak.k]}` }, `${f.w.n} · ${f.fit}%`)))));
    }
    if (sel) {
      const w = sel.w;
      out.push(sec(`Sample table · ${w.table}`,
        w.blurb ? h('p', { class: 'blurb' }, w.blurb) : null,
        h('pre', { class: 'code' }, D.ddlFor(w, r)),
        h('div', { class: 'table-wrap' }, h('table', null,
          h('thead', null, h('tr', null, w.cols.map((c) => h('th', null, c)))),
          h('tbody', null, w.rows.map((row) => h('tr', null, row.map((v) => h('td', { class: String(v).length > 28 ? 'wrap' : '' }, String(v))))))))));
    }
    return out;
  }

  function configTab(r) {
    const copyBtn = h('button', {
      class: 'btn small', onclick: () => {
        if (navigator.clipboard) navigator.clipboard.writeText(r.config).then(() => toast('Config copied'), () => toast('Copy failed — select the text manually'));
      },
    }, 'Copy');
    return [sec(['Generated config', copyBtn], h('pre', { class: 'code' }, r.config))];
  }

  function renderAnalysis() {
    const r = result;
    const out = $('analysis');
    if (!r.engine) {
      const steps = [
        ['engine', 'Pick a table engine — how rows are stored'],
        ['index', 'Add indexes and data types for your queries'],
        ['memory', 'Tune memory, WAL and storage'],
      ].map(([id, t]) => h('li', { style: colorVar(SLOT_BY_ID[id]) }, h('span', { class: 'lbadge' }, `L${SLOT_BY_ID[id].layer}`), t));
      out.replaceChildren(h('div', { class: 'empty-state' },
        h('h3', null, 'Your database is empty'),
        h('p', null, 'Drag components from the left onto the matching coloured layer, or load a preset. Capabilities, best-fit data and sample rows appear here.'),
        h('ul', { class: 'steps' }, steps)));
      return;
    }
    const isPg = r.base === 'pg';
    const ringColor = r.grade === 'S' || r.grade === 'A' ? 'var(--ok)' : r.grade === 'B' ? 'var(--accent)' : r.grade === 'C' ? 'var(--warn)' : 'var(--bad)';
    const warns = r.checks.filter((c) => c.lvl === 'warn').length;
    const bad = r.errors + r.dangers;

    const tags = [h('span', { class: 'tag' }, `${r.placed.length} components`)];
    if (bad) tags.push(h('span', { class: 'tag bad' }, `${bad} ${bad === 1 ? 'problem' : 'problems'}`));
    if (warns) tags.push(h('span', { class: 'tag warn' }, `${warns} ${warns === 1 ? 'warning' : 'warnings'}`));
    if (!isPg) tags.push(h('span', { class: 'tag' + (r.flavors.length ? '' : ' bad') }, r.flavors.length ? `Runs on ${r.flavors.join(', ')}` : 'No single distribution ships this'));

    const summary = h('div', { class: 'summary' },
      h('div', { class: 'ring', style: `--p:${r.score};--rc:${ringColor}` }, h('div', null, h('b', null, r.grade), h('small', null, `${r.score}/100`))),
      h('div', null,
        h('h3', null, `${isPg ? 'PostgreSQL' : 'MySQL family'} · ${r.engine.n}`),
        h('div', { class: 'tags' }, tags)));

    const tabDefs = [
      ['overview', 'Overview', bad || warns ? h('span', { class: 'n' + (bad ? '' : ' warn') }, bad || warns) : null],
      ['data', 'Best-fit data', null],
      ['config', 'Config', null],
    ];
    if (!tabDefs.some(([id]) => id === st.tab)) st.tab = 'overview';
    const tabs = h('div', { class: 'tabs', role: 'tablist' }, tabDefs.map(([id, label, badge]) => h('button', {
      class: st.tab === id ? 'on' : '', role: 'tab', 'aria-selected': String(st.tab === id), 'data-tab': id,
      onclick: () => { st.tab = id; save(); renderAnalysis(); },
    }, label, badge)));
    const content = st.tab === 'data' ? dataTab(r) : st.tab === 'config' ? configTab(r) : overviewTab(r);
    out.replaceChildren(summary, tabs, h('div', { class: 'tab-body' }, content));
  }

  // ── main update loop ──
  function update() {
    result = D.analyze(st);
    renderPalette();
    renderStack();
    renderMission();
    checkAchievements();
    renderAnalysis();
    save();
  }

  // ── wire static controls ──
  document.querySelectorAll('#baseSeg button').forEach((b) => b.addEventListener('click', () => setBase(b.dataset.base)));
  $('presetSel').addEventListener('change', (e) => {
    const p = D.PRESETS[st.base][+e.target.value];
    if (p) loadPreset(p);
  });
  $('searchBox').addEventListener('input', renderPalette);
  $('learnMode').checked = st.learn;
  $('learnMode').addEventListener('change', (e) => { st.learn = e.target.checked; save(); toast(st.learn ? 'Guide on: the matching layer lights up while dragging' : 'Hard mode: no hints, misses are counted'); });
  $('resetBtn').addEventListener('click', () => { st.slots = emptySlots(); st.workload = null; update(); toast('Stack cleared'); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!st.theme) applyTheme(); });

  // ── landing page (Home) ──
  function makeGraphic(w, hPx, shapes) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${hPx}`);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('home-graphic');
    shapes.forEach(([tag, attrs]) => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
      svg.append(el);
    });
    return svg;
  }

  function learnDiagram() {
    // Minimal schematic decision-tree branching from root to OSS/GCP outcomes.
    return makeGraphic(360, 112, [
      ['path', { d: 'M84 54 C118 54, 118 26, 152 26', class: 'hg-edge active' }],
      ['path', { d: 'M84 54 C118 54, 118 82, 152 82', class: 'hg-edge' }],
      ['path', { d: 'M226 26 C252 26, 252 16, 276 16', class: 'hg-edge done' }],
      ['path', { d: 'M226 26 C252 26, 252 44, 276 44', class: 'hg-edge' }],
      ['path', { d: 'M226 82 C252 82, 252 72, 276 72', class: 'hg-edge' }],
      ['path', { d: 'M226 82 C252 82, 252 96, 276 96', class: 'hg-edge' }],
      ['rect', { x: '12', y: '38', width: '72', height: '32', rx: '5', class: 'hg-node past' }],
      ['line', { x1: '24', y1: '50', x2: '56', y2: '50', class: 'hg-line strong' }],
      ['line', { x1: '24', y1: '58', x2: '70', y2: '58', class: 'hg-line' }],
      ['rect', { x: '152', y: '10', width: '74', height: '32', rx: '5', class: 'hg-node past' }],
      ['line', { x1: '164', y1: '22', x2: '198', y2: '22', class: 'hg-line strong' }],
      ['line', { x1: '164', y1: '30', x2: '212', y2: '30', class: 'hg-line' }],
      ['rect', { x: '152', y: '66', width: '74', height: '32', rx: '5', class: 'hg-node' }],
      ['line', { x1: '164', y1: '78', x2: '204', y2: '78', class: 'hg-line' }],
      ['line', { x1: '164', y1: '86', x2: '194', y2: '86', class: 'hg-line' }],
      ['rect', { x: '276', y: '6', width: '72', height: '20', rx: '4', class: 'hg-node done' }],
      ['line', { x1: '286', y1: '16', x2: '334', y2: '16', class: 'hg-line ok' }],
      ['rect', { x: '276', y: '34', width: '72', height: '20', rx: '4', class: 'hg-node' }],
      ['line', { x1: '286', y1: '44', x2: '326', y2: '44', class: 'hg-line' }],
      ['rect', { x: '276', y: '62', width: '72', height: '20', rx: '4', class: 'hg-node' }],
      ['line', { x1: '286', y1: '72', x2: '330', y2: '72', class: 'hg-line' }],
      ['rect', { x: '276', y: '86', width: '72', height: '18', rx: '4', class: 'hg-node' }],
      ['line', { x1: '286', y1: '95', x2: '320', y2: '95', class: 'hg-line' }],
    ]);
  }

  function playgroundDiagram() {
    // Minimal schematic elevation of stacked database layers + capability bars.
    const layers = [
      { y: 8, c: '#25638a', chips: [46, 36] },
      { y: 29, c: '#b44c26', chips: [58] },
      { y: 50, c: '#2d6e4e', chips: [38, 52, 34] },
      { y: 71, c: '#8a6012', chips: [48, 44] },
      { y: 92, c: '#1f6f6d', chips: [42, 34] },
    ];
    const shapes = [];
    layers.forEach((l) => {
      shapes.push(['rect', { x: '12', y: l.y, width: '214', height: '14', rx: '3', class: 'hg-node' }]);
      shapes.push(['rect', { x: '12', y: l.y, width: '4', height: '14', rx: '1.5', fill: l.c }]);
      let cx = 24;
      l.chips.forEach((w) => {
        shapes.push(['rect', { x: cx, y: l.y + 3.5, width: w, height: '7', rx: '2', fill: l.c, opacity: '0.26' }]);
        cx += w + 6;
      });
    });
    // Right-hand schematic score ring & bars.
    shapes.push(['rect', { x: '242', y: '8', width: '106', height: '98', rx: '5', class: 'hg-node' }]);
    shapes.push(['circle', { cx: '295', cy: '36', r: '15', class: 'hg-ring-bg' }]);
    shapes.push(['circle', { cx: '295', cy: '36', r: '15', class: 'hg-ring-fg', 'stroke-dasharray': '72 95', transform: 'rotate(-90 295 36)' }]);
    [
      { y: 64, w: 68, cls: 'hg-bar ok' },
      { y: 76, w: 50, cls: 'hg-bar accent' },
      { y: 88, w: 60, cls: 'hg-bar accent' },
    ].forEach((b) => {
      shapes.push(['rect', { x: '256', y: b.y, width: '78', height: '5', rx: '2.5', class: 'hg-bar-bg' }]);
      shapes.push(['rect', { x: '256', y: b.y, width: b.w, height: '5', rx: '2.5', class: b.cls }]);
    });
    return makeGraphic(360, 112, shapes);
  }

  function renderHome() {
    const ossCount = D.LEARN_DBS.filter((d) => d.eco === 'oss').length;
    const gcpCount = D.LEARN_DBS.filter((d) => d.eco === 'gcp').length;
    const catCount = D.LEARN_CATS.length;
    const treeCount = Object.keys(D.LEARN_TREE).length;
    const doneMissions = D.MISSIONS.filter((m) => st.completed.includes(m.id)).length;
    const placedCount = Object.values(st.slots).reduce((s, l) => s + l.length, 0);

    const makeCard = ({ id, index, color, title, desc, stats, graphic, primaryLabel, onPrimary, secondaryLabel, onSecondary }) =>
      h('article', {
        class: 'home-card',
        'data-home-card': id,
        style: `--hc:${color}`,
        tabindex: '0',
        role: 'button',
        'aria-label': `Open ${title} — ${desc}`,
        onclick: onPrimary,
        onkeydown: (e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onPrimary();
          }
        },
      },
      h('div', { class: 'home-card-top' },
        h('span', { class: 'home-card-idx' }, index)),
      h('div', { class: 'home-card-art' }, graphic),
      h('div', { class: 'home-card-body' },
        h('h3', null, title),
        h('p', null, desc),
        h('ul', { class: 'home-stats' }, stats.map((s) => h('li', null, s)))),
      h('div', { class: 'home-card-foot' },
        h('button', {
          type: 'button',
          class: 'btn primary',
          onclick: (e) => { e.stopPropagation(); onPrimary(); },
        }, primaryLabel),
        secondaryLabel
          ? h('button', {
            type: 'button',
            class: 'btn',
            onclick: (e) => { e.stopPropagation(); onSecondary(); },
          }, secondaryLabel)
          : null));

    const pgStats = [
      `${D.COMPONENTS.length} components`,
      `${D.SLOTS.length} layer slots`,
      doneMissions ? `${doneMissions}/${D.MISSIONS.length} missions done` : `${D.MISSIONS.length} case studies`,
    ];
    if (placedCount) pgStats.push(`${placedCount} in stack`);

    const learnCard = makeCard({
      id: 'learn',
      index: '01 · Reference & advisor',
      color: 'var(--accent)',
      title: 'Learn',
      desc: 'Browse major open-source, source-available, and Google Cloud databases grouped by category, compare counterparts side by side, and walk an interactive decision tree.',
      stats: [`${ossCount} open source`, `${gcpCount} Google Cloud`, `${catCount} categories`, `${treeCount}-node tree`],
      graphic: learnDiagram(),
      primaryLabel: 'Open Learn →',
      onPrimary: () => setView('learn', { subtab: 'catalogue' }),
      secondaryLabel: 'Decision tree →',
      onSecondary: () => setView('learn', { subtab: 'tree' }),
    });

    const playgroundCard = makeCard({
      id: 'playground',
      index: '02 · Interactive workbench',
      color: '#b44c26',
      title: 'Playground',
      desc: 'Assemble PostgreSQL and MySQL-family engines across six architectural layers. Inspect capability scores, workload fit, generated config, and exam-style case studies.',
      stats: pgStats,
      graphic: playgroundDiagram(),
      primaryLabel: 'Open Playground →',
      onPrimary: () => setView('playground'),
      secondaryLabel: 'Browse missions →',
      onSecondary: () => { setView('playground'); openBoard(null); },
    });

    $('homeView').replaceChildren(
      h('div', { class: 'home-shell' },
        h('section', { class: 'home-hero' },
          h('span', { class: 'eyebrow' }, 'Open-source · Offline-first · Zero dependencies'),
          h('h1', { class: 'home-title' }, 'Understand databases, from landscape to storage layer.'),
          h('p', { class: 'home-lead' },
            'Pick a workspace to begin — map the open-source and Google Cloud ecosystem, or build and evaluate a database engine stack piece by piece.')),
        h('section', { class: 'home-grid', 'aria-label': 'Workspaces' }, learnCard, playgroundCard),
        h('footer', { class: 'home-foot' },
          h('span', null, 'Runs locally in your browser with no network calls or build step.'),
          h('span', { class: 'home-foot-meta' }, 'Apache-2.0 · Independent educational project'))));
  }

  // ── primary view switcher (Home | Learn | Playground) ──
  function routeFromUrl() {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#learn/tree') return { view: 'learn', subtab: 'tree' };
    if (hash === '#learn') return { view: 'learn', subtab: 'catalogue' };
    if (hash === '#playground') return { view: 'playground' };
    const qView = new URLSearchParams(window.location.search).get('view');
    if (qView === 'learn') return { view: 'learn', subtab: 'catalogue' };
    if (qView === 'playground') return { view: 'playground' };
    return { view: 'home' };
  }

  let syncingHash = false;
  function syncHash(view, subtab) {
    const target = view === 'learn'
      ? (subtab === 'tree' ? '#learn/tree' : '#learn')
      : view === 'playground' ? '#playground' : '';
    const current = window.location.hash === '#' ? '' : window.location.hash.toLowerCase();
    if (current === target) return;
    syncingHash = true;
    if (target) {
      window.location.hash = target;
    } else if (window.history && window.history.pushState) {
      try { window.history.pushState(null, '', window.location.pathname + window.location.search); } catch { window.location.hash = ''; }
    } else {
      window.location.hash = '';
    }
    setTimeout(() => { syncingHash = false; }, 0);
  }

  const learnCtrl = D.initLearn
    ? D.initLearn({
      mount: $('learnView'),
      dialog: $('learnDlg'),
      toast,
      initialState: st.learnUi,
      onStateChange: (next) => { st.learnUi = next; save(); },
      onSubtabChange: (subtab) => { if (st.view === 'learn') syncHash('learn', subtab); },
      openInPlayground: (spec) => {
        if (!spec || (spec.base !== 'pg' && spec.base !== 'my')) return;
        const preset = spec.preset
          ? D.PRESETS[spec.base].find((p) => p.n.toLowerCase().includes(spec.preset.toLowerCase()))
          : null;
        if (anyPlaced() && (spec.base !== st.base || preset)) {
          if (!window.confirm('Opening this stack in Playground replaces your current build. Continue?')) return;
        }
        const switchedFamily = spec.base !== st.base;
        st.base = spec.base;
        st.openGroup = 'engine';
        setView('playground');
        if (preset) {
          loadPreset(preset);
        } else {
          if (switchedFamily || !anyPlaced()) st.slots = emptySlots();
          st.workload = null;
          update();
          toast(`Switched to ${spec.base === 'pg' ? 'PostgreSQL' : 'MySQL family'}`);
        }
      },
    })
    : null;

  function setView(view, opts) {
    const o = opts || {};
    const valid = view === 'learn' && learnCtrl ? 'learn' : view === 'playground' ? 'playground' : 'home';
    st.view = valid;
    hidePopNow();
    $('homeView').hidden = valid !== 'home';
    $('playgroundView').hidden = valid !== 'playground';
    $('learnView').hidden = valid !== 'learn';
    document.body.classList.toggle('is-home', valid === 'home');
    document.body.classList.toggle('is-learn', valid === 'learn');
    document.querySelectorAll('#viewTabs button').forEach((b) => {
      const on = b.dataset.view === valid;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (valid === 'home') {
      renderHome();
      $('homeView').scrollTop = 0;
    } else if (valid === 'learn') {
      learnCtrl.show(o.subtab);
      $('learnView').scrollTop = 0;
    }
    if (!o.skipHash) syncHash(valid, o.subtab || (learnCtrl && learnCtrl.getSubtab()));
  }

  const brandHomeBtn = $('brandHomeBtn');
  if (brandHomeBtn) {
    brandHomeBtn.addEventListener('click', () => { if (st.view !== 'home') setView('home'); });
  }

  const viewTabs = $('viewTabs');
  if (viewTabs) {
    const btns = [...viewTabs.querySelectorAll('button')];
    btns.forEach((b, idx) => {
      b.addEventListener('click', () => setView(b.dataset.view));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
          next.focus();
          setView(next.dataset.view);
        }
      });
    });
  }

  window.addEventListener('hashchange', () => {
    if (syncingHash) return;
    const r = routeFromUrl();
    setView(r.view, { subtab: r.subtab, skipHash: true });
  });
  window.addEventListener('popstate', () => {
    if (syncingHash) return;
    const r = routeFromUrl();
    if (r.view !== st.view) setView(r.view, { subtab: r.subtab, skipHash: true });
  });

  // The "back to hub" link only makes sense when embedded in the upskill hub (?from=hub).
  const params = new URLSearchParams(window.location.search);
  if (params.get('from') === 'hub') document.querySelector('.back').hidden = false;

  const initialRoute = routeFromUrl();
  applyTheme();
  update();
  setView(initialRoute.view, { subtab: initialRoute.subtab, skipHash: true });
})();
