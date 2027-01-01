/**
 * @license
 * Copyright 2027 AnikethSD
 * SPDX-License-Identifier: Apache-2.0
 */
/* Database Engine Playground — Learn tab UI.
 * Renders the categorized Open-Source + Google Cloud database catalogue (both
 * sequential by ecosystem and side-by-side), the database detail dialog, and
 * the interactive synchronized decision tree (guided panel + clickable SVG map).
 *
 * Security: pure DOM creation via textContent / createElementNS only. No
 * innerHTML, outerHTML, or external network requests.
 */
(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const TIER_LABEL = {
    osi: 'OSI open source',
    sa: 'Source-available',
    managed: 'Google-managed',
    capability: 'Built-in engine',
    partner: 'Partner on GCP',
  };
  const TIER_SHORT = {
    osi: 'OSI',
    sa: 'Source-avail',
    managed: 'Managed',
    capability: 'Built-in',
    partner: 'Partner',
  };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    kids.flat(Infinity).forEach((c) => {
      if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v != null && v !== false) el.setAttribute(k, String(v));
    });
    return el;
  }

  function initLearn(opts) {
    const D = window.DBP;
    const mount = opts.mount;
    const dlg = opts.dialog;
    const toast = opts.toast || (() => {});
    const openInPlayground = opts.openInPlayground || (() => {});
    const onStateChange = opts.onStateChange || (() => {});
    const onSubtabChange = opts.onSubtabChange || (() => {});

    const CAT_BY_ID = D.LEARN_CAT_BY_ID;
    const DB_BY_ID = D.LEARN_DB_BY_ID;
    const TREE = D.LEARN_TREE;
    const ROOT = D.LEARN_TREE_ROOT;
    const isLeaf = (node) => !node.options || !node.options.length;

    // Precompute parent links and subtree leaf counts so clicking any node in
    // the visual tree resolves its canonical root-to-node path immediately.
    const parentOf = {};
    const leafCount = {};
    (function indexTree(id, visited) {
      if (visited.has(id)) return 1;
      visited.add(id);
      const node = TREE[id];
      if (!node || isLeaf(node)) {
        leafCount[id] = 1;
        return 1;
      }
      let total = 0;
      node.options.forEach((opt, idx) => {
        if (!(opt.next in parentOf)) {
          parentOf[opt.next] = { id, optionIndex: idx, label: opt.label };
        }
        total += indexTree(opt.next, visited);
      });
      leafCount[id] = total || 1;
      return leafCount[id];
    })(ROOT, new Set());

    function pathTo(targetId) {
      const chain = [];
      let cur = TREE[targetId] ? targetId : ROOT;
      const guard = new Set();
      while (cur && !guard.has(cur)) {
        guard.add(cur);
        chain.unshift(cur);
        if (cur === ROOT) break;
        cur = parentOf[cur] ? parentOf[cur].id : null;
      }
      return chain.length && chain[0] === ROOT ? chain : [ROOT];
    }

    const totalQuestions = Object.values(TREE).filter((n) => !isLeaf(n)).length;
    const totalOutcomes = Object.values(TREE).filter(isLeaf).length;
    const ossTotal = D.LEARN_DBS.filter((d) => d.eco === 'oss').length;
    const gcpTotal = D.LEARN_DBS.filter((d) => d.eco === 'gcp').length;

    // Sanitize persisted sub-state strictly against allow-lists.
    const raw = opts.initialState || {};
    const lst = {
      subtab: raw.subtab === 'tree' ? 'tree' : 'catalogue',
      eco: ['all', 'oss', 'gcp'].includes(raw.eco) ? raw.eco : 'all',
      layout: raw.layout === 'compare' ? 'compare' : 'stacked',
      cat: raw.cat && CAT_BY_ID[raw.cat] ? raw.cat : 'all',
      tier: ['all', 'osi', 'sa', 'managed', 'capability', 'partner'].includes(raw.tier) ? raw.tier : 'all',
      q: typeof raw.q === 'string' ? raw.q.slice(0, 120) : '',
      nodeId: raw.nodeId && TREE[raw.nodeId] ? raw.nodeId : ROOT,
      track: ['both', 'oss', 'gcp'].includes(raw.track) ? raw.track : 'both',
      mapMode: raw.mapMode === 'full' ? 'full' : 'focus',
      zoom: typeof raw.zoom === 'number' && raw.zoom >= 0.6 && raw.zoom <= 1.25 ? raw.zoom : 0.82,
    };

    const persist = () => onStateChange({
      subtab: lst.subtab,
      eco: lst.eco,
      layout: lst.layout,
      cat: lst.cat,
      tier: lst.tier,
      nodeId: lst.nodeId,
      track: lst.track,
      mapMode: lst.mapMode,
      zoom: lst.zoom,
    });

    let activeDialogDb = null;
    let mounted = false;
    let shouldCenterNode = true;

    // ── detail dialog ─────────────────────────────────────────────────
    function closeDialog() {
      if (dlg.open) dlg.close();
      activeDialogDb = null;
    }
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) closeDialog();
    });

    function openDb(id) {
      const db = DB_BY_ID[id];
      if (!db) return;
      activeDialogDb = id;
      const cat = CAT_BY_ID[db.cat];
      const counterparts = (db.equiv || []).map((eid) => DB_BY_ID[eid]).filter(Boolean);
      const isOss = db.eco === 'oss';

      const specItem = (label, value) => h('div', { class: 'ld-spec-item' },
        h('span', { class: 'ld-spec-k' }, label),
        h('p', { class: 'ld-spec-v' }, value));

      const head = h('div', { class: 'dlg-head' },
        h('div', { class: 'ld-head-copy' },
          h('div', { class: 'cs-tags' },
            h('span', { class: 'tag cat', style: `--mc:${cat.color}` }, cat.n),
            h('span', { class: `tag tier-${db.tier}` }, TIER_LABEL[db.tier]),
            h('span', { class: 'tag' }, isOss ? 'Open source / ecosystem' : 'Google Cloud (GCP)'),
            db.kind ? h('span', { class: 'tag' }, db.kind) : null),
          h('h2', { class: 'ld-title' }, db.n),
          h('p', { class: 'ld-tagline' }, db.tagline)),
        h('button', { class: 'btn icon', 'aria-label': 'Close', title: 'Close (Esc)', onclick: closeDialog }, '×'));

      const body = h('div', { class: 'ld-scroll', tabindex: '-1' },
        h('div', { class: 'ld-specs' },
          specItem(isOss ? 'License' : 'Edition / model', isOss ? db.license : db.edition),
          specItem('Storage & architecture', db.engine),
          specItem('Consistency', db.consistency),
          specItem('Scaling profile', db.scale),
          specItem('APIs & query languages', db.api)),
        h('div', { class: 'ld-cols' },
          h('section', { class: 'ld-box good' },
            h('h5', null, 'Best suited for'),
            h('ul', null, db.bestFor.map((t) => h('li', null, t)))),
          h('section', { class: 'ld-box warn' },
            h('h5', null, 'Watch out for'),
            h('ul', null, db.watchOut.map((t) => h('li', null, t))))),
        cat.gcpNote && !isOss
          ? h('div', { class: 'callout info ld-note' }, cat.gcpNote)
          : null,
        counterparts.length
          ? h('section', { class: 'ld-equiv' },
            h('h5', null, isOss ? 'Google Cloud (GCP) counterparts' : 'Open-source & ecosystem counterparts'),
            h('div', { class: 'ld-equiv-list' }, counterparts.map((other) => {
              const ocat = CAT_BY_ID[other.cat];
              return h('button', {
                class: 'ld-equiv-btn',
                style: `--c:${ocat.color}`,
                onclick: () => openDb(other.id),
              },
              h('span', { class: 'ld-equiv-name' }, other.n),
              h('span', { class: 'ld-equiv-meta' }, `${TIER_SHORT[other.tier]} · ${ocat.short}`),
              h('span', { class: 'ld-equiv-arr', 'aria-hidden': 'true' }, '→'));
            })))
          : null);

      const foot = h('div', { class: 'cs-foot' },
        h('button', {
          class: 'btn',
          onclick: () => {
            lst.subtab = 'catalogue';
            lst.cat = db.cat;
            lst.eco = 'all';
            closeDialog();
            renderBody();
            persist();
          },
        }, `Filter: ${cat.short}`),
        h('span', { class: 'spacer' }),
        db.playground
          ? h('button', {
            class: 'btn primary',
            onclick: () => {
              closeDialog();
              openInPlayground(db.playground);
            },
          }, 'Open in Playground →')
          : null,
        h('button', { class: 'btn', onclick: closeDialog }, 'Close'));

      dlg.replaceChildren(head, body, foot);
      if (!dlg.open) dlg.showModal();
      body.scrollTop = 0;
      body.focus({ preventScroll: true });
    }

    // ── catalogue helpers ─────────────────────────────────────────────
    function matchesFilters(db, ecoOverride) {
      const eco = ecoOverride || lst.eco;
      if (eco !== 'all' && db.eco !== eco) return false;
      if (lst.cat !== 'all' && db.cat !== lst.cat) return false;
      if (lst.tier !== 'all' && db.tier !== lst.tier) return false;
      const q = lst.q.trim().toLowerCase();
      if (!q) return true;
      const hay = [
        db.n, db.tagline, db.engine, db.api, db.license, db.edition,
        db.kind, CAT_BY_ID[db.cat].n, ...(db.bestFor || []),
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    }

    function renderDbCard(db, compact) {
      const cat = CAT_BY_ID[db.cat];
      const counterparts = (db.equiv || []).map((id) => DB_BY_ID[id]).filter(Boolean).slice(0, compact ? 1 : 2);
      const isOss = db.eco === 'oss';

      return h('article', {
        class: 'db-card' + (compact ? ' compact' : '') + (isOss ? ' eco-oss' : ' eco-gcp'),
        style: `--c:${cat.color}`,
        'data-db': db.id,
        tabindex: '0',
        role: 'button',
        'aria-label': `${db.n} — ${db.tagline}. Open details`,
        onclick: () => openDb(db.id),
        onkeydown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDb(db.id);
          }
        },
      },
      h('div', { class: 'db-card-head' },
        h('h4', null, db.n),
        h('div', { class: 'db-badges' },
          db.kind ? h('span', { class: 'db-pill kind' }, db.kind) : null,
          h('span', { class: `db-pill tier-${db.tier}`, title: TIER_LABEL[db.tier] }, TIER_SHORT[db.tier]))),
      h('p', { class: 'db-tagline' }, db.tagline),
      h('div', { class: 'db-meta' },
        h('span', { class: 'db-meta-primary', title: isOss ? db.license : db.edition }, isOss ? db.license : db.edition),
        !compact ? h('span', { class: 'db-meta-api', title: db.api }, db.api) : null),
      h('div', { class: 'db-card-foot' },
        counterparts.length
          ? h('div', { class: 'db-eq-row' },
            h('span', { class: 'db-eq-lbl' }, isOss ? 'GCP:' : 'OSS:'),
            counterparts.map((c) => h('button', {
              class: 'db-eq-chip',
              type: 'button',
              title: `Inspect ${c.n}`,
              onclick: (e) => { e.stopPropagation(); openDb(c.id); },
            }, c.n)))
          : h('span', { class: 'db-eq-lbl' }, cat.short),
        h('span', { class: 'db-open-hint', 'aria-hidden': 'true' }, 'Details →')));
    }

    function renderEcoSection(num, eco, title, subtitle, list) {
      if (!list.length) return null;
      const byCat = new Map();
      D.LEARN_CATS.forEach((c) => byCat.set(c.id, []));
      list.forEach((db) => byCat.get(db.cat).push(db));

      const groups = D.LEARN_CATS.map((cat) => {
        const items = byCat.get(cat.id);
        if (!items.length) return null;
        return h('section', { class: 'cat-block', 'data-cat': cat.id, style: `--c:${cat.color}` },
          h('header', { class: 'cat-head' },
            h('div', { class: 'cat-title-wrap' },
              h('span', { class: 'cat-bar', 'aria-hidden': 'true' }),
              h('div', null,
                h('h4', null, cat.n),
                h('p', null, eco === 'gcp' ? cat.gcpNote : cat.summary))),
            h('span', { class: 'cat-count' }, `${items.length} ${items.length === 1 ? 'engine' : 'engines'}`)),
          h('div', { class: 'db-grid' }, items.map((db) => renderDbCard(db, false))));
      }).filter(Boolean);

      return h('section', { class: `eco-section eco-${eco}`, id: `learn-eco-${eco}` },
        h('div', { class: 'eco-head' },
          h('span', { class: 'eco-num' }, num),
          h('div', { class: 'eco-copy' },
            h('h3', null, title),
            h('p', null, subtitle)),
          h('span', { class: 'eco-total' }, `${list.length} listed`)),
        groups);
    }

    function renderCompareView(ossList, gcpList) {
      const ossByCat = new Map();
      const gcpByCat = new Map();
      D.LEARN_CATS.forEach((c) => { ossByCat.set(c.id, []); gcpByCat.set(c.id, []); });
      ossList.forEach((d) => ossByCat.get(d.cat).push(d));
      gcpList.forEach((d) => gcpByCat.get(d.cat).push(d));

      const rows = D.LEARN_CATS.map((cat) => {
        const oss = ossByCat.get(cat.id);
        const gcp = gcpByCat.get(cat.id);
        if (!oss.length && !gcp.length) return null;
        return h('section', { class: 'cmp-block', 'data-cat': cat.id, style: `--c:${cat.color}` },
          h('header', { class: 'cat-head' },
            h('div', { class: 'cat-title-wrap' },
              h('span', { class: 'cat-bar', 'aria-hidden': 'true' }),
              h('div', null,
                h('h4', null, cat.n),
                h('p', null, cat.summary))),
            h('span', { class: 'cat-count' }, `${oss.length} OSS · ${gcp.length} GCP`)),
          h('div', { class: 'cmp-cols' },
            h('div', { class: 'cmp-col' },
              h('div', { class: 'cmp-col-head' }, 'Open source & source-available'),
              oss.length
                ? h('div', { class: 'cmp-list' }, oss.map((d) => renderDbCard(d, true)))
                : h('p', { class: 'cmp-empty' }, 'No matching open-source engines.')),
            h('div', { class: 'cmp-col' },
              h('div', { class: 'cmp-col-head' }, 'Google Cloud (GCP)'),
              gcp.length
                ? h('div', { class: 'cmp-list' }, gcp.map((d) => renderDbCard(d, true)))
                : h('p', { class: 'cmp-empty' }, 'No matching GCP services.'))),
          h('p', { class: 'cmp-note' }, cat.gcpNote));
      }).filter(Boolean);

      return h('div', { class: 'cmp-wrap' }, rows);
    }

    function renderCatalogue() {
      const ossList = D.LEARN_DBS.filter((d) => matchesFilters(d, 'oss'));
      const gcpList = D.LEARN_DBS.filter((d) => matchesFilters(d, 'gcp'));
      const visibleOss = lst.eco === 'gcp' ? [] : ossList;
      const visibleGcp = lst.eco === 'oss' ? [] : gcpList;
      const total = visibleOss.length + visibleGcp.length;
      const hasFilters = lst.eco !== 'all' || lst.cat !== 'all' || lst.tier !== 'all' || lst.q.trim() !== '';

      const ecoSeg = h('div', { class: 'seg learn-seg', role: 'tablist', 'aria-label': 'Ecosystem filter' }, [
        ['all', 'All'],
        ['oss', 'Open Source'],
        ['gcp', 'Google Cloud'],
      ].map(([id, label]) => h('button', {
        class: lst.eco === id ? 'on' : '',
        role: 'tab',
        'aria-selected': String(lst.eco === id),
        'data-eco': id,
        onclick: () => { lst.eco = id; persist(); renderBody(); },
      }, label)));

      const layoutSeg = lst.eco === 'all'
        ? h('div', { class: 'seg learn-seg-sm', role: 'tablist', 'aria-label': 'Catalogue layout' }, [
          ['stacked', 'OSS then GCP'],
          ['compare', 'Side by side'],
        ].map(([id, label]) => h('button', {
          class: lst.layout === id ? 'on' : '',
          role: 'tab',
          'aria-selected': String(lst.layout === id),
          'data-layout': id,
          onclick: () => { lst.layout = id; persist(); renderBody(); },
        }, label)))
        : null;

      const tierSel = h('select', {
        class: 'learn-select',
        'aria-label': 'Filter by license or tier',
        onchange: (e) => { lst.tier = e.target.value; persist(); renderBody(); },
      }, [
        ['all', 'All licenses & tiers'],
        ['osi', 'OSI open source'],
        ['sa', 'Source-available'],
        ['managed', 'GCP Google-managed'],
        ['capability', 'GCP built-in engine'],
        ['partner', 'GCP partner service'],
      ].map(([val, label]) => {
        const opt = h('option', { value: val }, label);
        if (lst.tier === val) opt.selected = true;
        return opt;
      }));

      const searchInput = h('input', {
        class: 'learn-search',
        id: 'learnSearch',
        type: 'search',
        placeholder: 'Search name, storage engine, API, license…',
        'aria-label': 'Search databases',
        value: lst.q,
        oninput: (e) => {
          lst.q = e.target.value;
          renderCatalogueResults();
        },
      });

      const toolbar = h('div', { class: 'learn-toolbar' },
        h('div', { class: 'learn-toolbar-row' },
          ecoSeg,
          layoutSeg,
          tierSel,
          searchInput,
          h('div', { class: 'learn-toolbar-meta', id: 'learnCountWrap' },
            h('span', { class: 'learn-count', id: 'learnCount' }, `${total} ${total === 1 ? 'database' : 'databases'}`),
            h('button', {
              class: 'btn small',
              id: 'learnClearBtn',
              hidden: !hasFilters,
              onclick: () => {
                lst.eco = 'all'; lst.cat = 'all'; lst.tier = 'all'; lst.q = '';
                persist(); renderBody();
              },
            }, 'Clear'))),
        h('div', { class: 'cat-strip', role: 'group', 'aria-label': 'Filter by category' },
          h('button', {
            class: 'cat-chip' + (lst.cat === 'all' ? ' on' : ''),
            'data-cat-filter': 'all',
            onclick: () => { lst.cat = 'all'; persist(); renderBody(); },
          }, 'All categories'),
          D.LEARN_CATS.map((cat) => h('button', {
            class: 'cat-chip' + (lst.cat === cat.id ? ' on' : ''),
            style: `--c:${cat.color}`,
            'data-cat-filter': cat.id,
            onclick: () => { lst.cat = lst.cat === cat.id ? 'all' : cat.id; persist(); renderBody(); },
          }, h('span', { class: 'cat-dot', 'aria-hidden': 'true' }), cat.short))));

      const jumpBar = lst.eco === 'all' && lst.layout === 'stacked' && visibleOss.length && visibleGcp.length
        ? h('div', { class: 'learn-jump' },
          h('span', null, 'Jump to:'),
          h('button', {
            class: 'link-btn',
            onclick: () => {
              const el = document.getElementById('learn-eco-oss');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            },
          }, `01 Open Source (${visibleOss.length})`),
          h('span', { class: 'sep', 'aria-hidden': 'true' }, '·'),
          h('button', {
            class: 'link-btn',
            onclick: () => {
              const el = document.getElementById('learn-eco-gcp');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            },
          }, `02 Google Cloud (${visibleGcp.length})`),
          h('span', { class: 'sep', 'aria-hidden': 'true' }, '·'),
          h('button', {
            class: 'link-btn accent',
            onclick: () => {
              lst.subtab = 'tree';
              shouldCenterNode = true;
              centerSmooth = false;
              persist();
              onSubtabChange('tree');
              render();
            },
          }, 'Unsure which to pick? Open decision tree →'))
        : null;

      const resultsBox = h('div', { id: 'learnResults', class: 'learn-results' });
      populateCatalogueResults(resultsBox, visibleOss, visibleGcp);

      const footnote = h('p', { class: 'learn-footnote' },
        'License labels separate OSI-approved open source from source-available licenses (SSPL, BSL, commercial SLAs). ',
        'Click any database to inspect storage internals, consistency guarantees, trade-offs, and cross-ecosystem counterparts.');

      return h('div', { class: 'learn-cat-wrap' }, toolbar, jumpBar, resultsBox, footnote);
    }

    function populateCatalogueResults(box, visibleOss, visibleGcp) {
      if (!visibleOss.length && !visibleGcp.length) {
        box.replaceChildren(h('div', { class: 'learn-empty panel' },
          h('h4', null, 'No databases match those filters'),
          h('p', null, 'Try widening your search query, or clearing the category and license filters.')));
        return;
      }
      if (lst.eco === 'all' && lst.layout === 'compare') {
        box.replaceChildren(renderCompareView(visibleOss, visibleGcp));
        return;
      }
      const parts = [
        renderEcoSection(
          '01', 'oss', 'Open-Source & Source-Available Databases',
          'Major engines organized by data model. OSI-approved licenses are tagged separately from source-available licenses.',
          visibleOss),
        renderEcoSection(
          '02', 'gcp', 'Google Cloud (GCP) Databases',
          'Managed Google Cloud database services, built-in multi-model engines (such as Spanner Graph and AlloyDB AI), and integrated partner offerings.',
          visibleGcp),
      ].filter(Boolean);
      box.replaceChildren(...parts);
    }

    // Updates only the results + counter so typing in the search input preserves focus/caret.
    function renderCatalogueResults() {
      const box = document.getElementById('learnResults');
      if (!box) return;
      const visibleOss = lst.eco === 'gcp' ? [] : D.LEARN_DBS.filter((d) => matchesFilters(d, 'oss'));
      const visibleGcp = lst.eco === 'oss' ? [] : D.LEARN_DBS.filter((d) => matchesFilters(d, 'gcp'));
      const countEl = document.getElementById('learnCount');
      const total = visibleOss.length + visibleGcp.length;
      if (countEl) countEl.textContent = `${total} ${total === 1 ? 'database' : 'databases'}`;
      const clearBtn = document.getElementById('learnClearBtn');
      if (clearBtn) clearBtn.hidden = !(lst.eco !== 'all' || lst.cat !== 'all' || lst.tier !== 'all' || lst.q.trim() !== '');
      populateCatalogueResults(box, visibleOss, visibleGcp);
    }

    // ── decision tree ─────────────────────────────────────────────────
    function buildRationaleMarkdown(path, node) {
      const steps = path.slice(0, -1).map((id, i) => {
        const qNode = TREE[id];
        const nextId = path[i + 1];
        const opt = qNode.options.find((o) => o.next === nextId);
        return `${i + 1}. **${qNode.short}**: ${opt ? opt.label : nextId}`;
      }).join('\n');
      const fmt = (ids) => ids.map((id) => (DB_BY_ID[id] ? DB_BY_ID[id].n : id)).join(', ') || 'None';
      return [
        `### Database selection: ${node.title}`,
        '',
        node.summary,
        '',
        '**Decision path**',
        steps,
        '',
        `- **Open Source (primary):** ${fmt(node.oss.primary)}${node.oss.alt.length ? ` (alt: ${fmt(node.oss.alt)})` : ''}`,
        `  - ${node.oss.note}`,
        `- **Google Cloud (primary):** ${fmt(node.gcp.primary)}${node.gcp.alt.length ? ` (alt: ${fmt(node.gcp.alt)})` : ''}`,
        `  - ${node.gcp.note}`,
        '',
        '**Why this fits**',
        ...node.why.map((w) => `- ${w}`),
        '',
        '**Trade-offs to watch**',
        ...node.tradeoffs.map((t) => `- ${t}`),
      ].join('\n');
    }

    function renderRecGroup(label, data, emphasized) {
      const primaries = (data.primary || []).map((id) => DB_BY_ID[id]).filter(Boolean);
      const alts = (data.alt || []).map((id) => DB_BY_ID[id]).filter(Boolean);
      const makeChip = (db, isPrimary) => h('button', {
        class: 'rec-chip' + (isPrimary ? ' primary' : ''),
        style: `--c:${CAT_BY_ID[db.cat].color}`,
        onclick: () => openDb(db.id),
      },
      h('span', { class: 'rec-chip-name' }, db.n),
      h('span', { class: 'rec-chip-tier' }, TIER_SHORT[db.tier]),
      h('span', { class: 'rec-chip-arr', 'aria-hidden': 'true' }, '↗'));

      return h('div', { class: 'rec-group' + (emphasized ? ' emph' : '') },
        h('div', { class: 'rec-group-head' }, label),
        h('div', { class: 'rec-chips' },
          primaries.map((d) => makeChip(d, true)),
          alts.map((d) => makeChip(d, false))),
        h('p', { class: 'rec-note' }, data.note));
    }

    let centerSmooth = false;

    function navigateTree(id) {
      if (!TREE[id]) return;
      lst.nodeId = id;
      shouldCenterNode = true;
      centerSmooth = true;
      persist();
      renderBody();
    }

    function renderDecisionCard(path, node) {
      const depth = path.length;
      if (!isLeaf(node)) {
        return h('div', { class: 'panel dt-card', 'data-node': node.id },
          h('div', { class: 'dt-eyebrow' }, `Step ${depth} · Decision`),
          h('h3', { class: 'dt-question' }, node.q),
          h('p', { class: 'dt-hint' }, node.hint),
          h('div', { class: 'dt-options' }, node.options.map((opt, idx) => h('button', {
            class: 'dt-opt',
            'data-next': opt.next,
            onclick: () => navigateTree(opt.next),
          },
          h('span', { class: 'dt-opt-num' }, String(idx + 1)),
          h('span', { class: 'dt-opt-copy' },
            h('strong', null, opt.label),
            h('small', null, opt.detail)),
          h('span', { class: 'dt-opt-arr', 'aria-hidden': 'true' }, '→')))),
          h('div', { class: 'dt-card-foot' },
            depth > 1
              ? h('button', { class: 'btn', onclick: () => navigateTree(path[path.length - 2]) }, '← Back')
              : h('span', { class: 'dt-tip' }, 'Pick an option or click any node in the map.'),
            depth > 1
              ? h('button', { class: 'btn', onclick: () => navigateTree(ROOT) }, 'Start over')
              : null));
      }

      const cat = CAT_BY_ID[node.cat];
      const showOss = lst.track !== 'gcp';
      const showGcp = lst.track !== 'oss';
      const recap = path.slice(0, -1).map((id, i) => {
        const qn = TREE[id];
        const opt = qn.options.find((o) => o.next === path[i + 1]);
        return h('li', null,
          h('span', { class: 'recap-k' }, qn.short),
          h('span', { class: 'recap-v' }, opt ? opt.label : ''));
      });

      return h('div', { class: 'panel dt-card outcome', style: `--mc:${cat.color}`, 'data-node': node.id },
        h('div', { class: 'dt-eyebrow outcome' }, `Recommendation · ${cat.n}`),
        h('h3', { class: 'dt-question' }, node.title),
        h('p', { class: 'dt-hint' }, node.summary),
        h('div', { class: 'rec-stack' },
          showOss ? renderRecGroup('Open source & ecosystem', node.oss, lst.track === 'oss') : null,
          showGcp ? renderRecGroup('Google Cloud (GCP)', node.gcp, lst.track === 'gcp') : null),
        h('div', { class: 'dt-detail-block' },
          h('h5', null, 'Why this fits'),
          h('ul', { class: 'dt-bullets good' }, node.why.map((w) => h('li', null, w)))),
        h('div', { class: 'dt-detail-block' },
          h('h5', null, 'Trade-offs & what would change this'),
          h('ul', { class: 'dt-bullets warn' }, node.tradeoffs.map((t) => h('li', null, t)))),
        h('details', { class: 'dt-recap' },
          h('summary', null, `Your path (${recap.length} ${recap.length === 1 ? 'choice' : 'choices'})`),
          h('ul', null, recap)),
        h('div', { class: 'dt-card-foot wrap' },
          h('button', { class: 'btn', onclick: () => navigateTree(path[path.length - 2] || ROOT) }, '← Back'),
          h('button', { class: 'btn', onclick: () => navigateTree(ROOT) }, 'Start over'),
          h('button', {
            class: 'btn',
            onclick: () => {
              const md = buildRationaleMarkdown(path, node);
              if (navigator.clipboard) {
                navigator.clipboard.writeText(md).then(
                  () => toast('Decision rationale copied (Markdown)'),
                  () => toast('Copy failed — clipboard unavailable'));
              } else {
                toast('Clipboard API unavailable in this context');
              }
            },
          }, 'Copy rationale'),
          node.playground
            ? h('button', {
              class: 'btn primary',
              onclick: () => openInPlayground(node.playground),
            }, 'Try in Playground →')
            : null));
    }

    function renderTreeMap(path, currentNode) {
      const pathSet = new Set(path);
      const nextSet = new Set(isLeaf(currentNode) ? [] : currentNode.options.map((o) => o.next));
      const full = lst.mapMode === 'full';

      // Determine visible hierarchy from ROOT.
      function visibleChildren(id) {
        const node = TREE[id];
        if (!node || isLeaf(node)) return [];
        if (full || pathSet.has(id)) return node.options.map((o) => ({ id: o.next, label: o.label }));
        return [];
      }

      const NODE_W = full ? 174 : 166;
      const NODE_H = full ? 48 : 50;
      const COL_GAP = full ? 44 : 32;
      const ROW_GAP = full ? 8 : 9;
      const PAD_X = 16;
      const PAD_Y = 18;

      const nodes = [];
      const edges = [];
      let nextRow = 0;
      let maxDepth = 0;

      function layout(id, depth, edgeLabel, parentPos) {
        if (depth > maxDepth) maxDepth = depth;
        const kids = visibleChildren(id);
        let y;
        const x = PAD_X + depth * (NODE_W + COL_GAP);
        const pos = { id, x, y: 0, depth, edgeLabel };

        if (!kids.length) {
          y = PAD_Y + nextRow * (NODE_H + ROW_GAP);
          nextRow += 1;
        } else {
          const childYs = kids.map((k) => layout(k.id, depth + 1, k.label, pos));
          y = (childYs[0] + childYs[childYs.length - 1]) / 2;
        }
        pos.y = y;
        nodes.push(pos);
        if (parentPos) {
          edges.push({ from: parentPos, to: pos });
        }
        return y;
      }

      layout(ROOT, 0, null, null);

      const width = PAD_X * 2 + (maxDepth + 1) * NODE_W + maxDepth * COL_GAP;
      const height = Math.max(260, PAD_Y * 2 + nextRow * NODE_H + Math.max(0, nextRow - 1) * ROW_GAP);
      const scale = full ? lst.zoom : 1;

      const svg = svgEl('svg', {
        class: 'tree-edges',
        width,
        height,
        viewBox: `0 0 ${width} ${height}`,
        'aria-hidden': 'true',
      });

      edges.forEach(({ from, to }) => {
        const x1 = from.x + NODE_W;
        const y1 = from.y + NODE_H / 2;
        const x2 = to.x;
        const y2 = to.y + NODE_H / 2;
        const mid = (x1 + x2) / 2;
        const onPath = pathSet.has(from.id) && pathSet.has(to.id);
        const isNextEdge = from.id === currentNode.id && nextSet.has(to.id);
        const cls = 'tree-edge'
          + (onPath ? (isLeaf(TREE[to.id]) && to.id === currentNode.id ? ' done' : ' active') : '')
          + (isNextEdge ? ' next' : '');
        svg.append(svgEl('path', {
          class: cls,
          d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
        }));
      });

      const nodeEls = nodes.map((pos) => {
        const node = TREE[pos.id];
        const leaf = isLeaf(node);
        const isCurrent = pos.id === currentNode.id;
        const isPast = pathSet.has(pos.id) && !isCurrent;
        const isNext = nextSet.has(pos.id);
        const collapsed = !full && !leaf && !pathSet.has(pos.id);
        const dim = !isCurrent && !isPast && !isNext;
        const cat = leaf ? CAT_BY_ID[node.cat] : null;
        const badgeText = leaf
          ? (isCurrent ? 'Selected' : 'Outcome')
          : isCurrent
            ? `Step ${pos.depth + 1}`
            : isPast
              ? `✓ Step ${pos.depth + 1}`
              : collapsed
                ? `+${leafCount[pos.id]} outcomes`
                : `Step ${pos.depth + 1}`;

        const cls = [
          'tnode',
          leaf ? 'is-leaf' : 'is-q',
          isCurrent ? 'is-active' : '',
          isPast ? 'is-past' : '',
          isNext ? 'is-next' : '',
          dim ? 'is-dim' : '',
        ].filter(Boolean).join(' ');

        return h('button', {
          class: cls,
          'data-map-node': pos.id,
          style: `left:${pos.x}px;top:${pos.y}px;width:${NODE_W}px;height:${NODE_H}px;${cat ? `--mc:${cat.color};` : ''}`,
          title: pos.edgeLabel ? `${pos.edgeLabel} → ${leaf ? node.title : node.q}` : node.q,
          'aria-current': isCurrent ? 'step' : null,
          onclick: () => navigateTree(pos.id),
        },
        h('span', { class: 'tnode-top' },
          h('span', { class: 'tnode-k' }, pos.edgeLabel || 'Start'),
          h('span', { class: 'tnode-b' }, badgeText)),
        h('span', { class: 'tnode-t' }, node.short));
      });

      const inner = h('div', {
        class: 'tree-stage-inner',
        style: `width:${width}px;height:${height}px;transform:scale(${scale});transform-origin:0 0;`,
      }, svg, nodeEls);

      const stage = h('div', {
        class: 'tree-stage',
        style: `width:${Math.ceil(width * scale)}px;height:${Math.ceil(height * scale)}px;`,
      }, inner);

      const wrap = h('div', { class: 'tree-stage-wrap', id: 'treeStageWrap' }, stage);

      const modeSeg = h('div', { class: 'seg learn-seg-sm', role: 'tablist', 'aria-label': 'Map display mode' }, [
        ['focus', 'Focus path'],
        ['full', 'Full map'],
      ].map(([id, label]) => h('button', {
        class: lst.mapMode === id ? 'on' : '',
        role: 'tab',
        'aria-selected': String(lst.mapMode === id),
        'data-map-mode': id,
        onclick: () => { lst.mapMode = id; shouldCenterNode = true; centerSmooth = false; persist(); renderBody(); },
      }, label)));

      const zoomControls = full
        ? h('div', { class: 'zoom-ctrl', 'aria-label': 'Zoom map' },
          h('button', {
            class: 'btn small icon-sm',
            title: 'Zoom out',
            'aria-label': 'Zoom out',
            onclick: () => { lst.zoom = Math.max(0.6, +(lst.zoom - 0.1).toFixed(2)); shouldCenterNode = true; centerSmooth = false; persist(); renderBody(); },
          }, '−'),
          h('span', { class: 'zoom-val' }, `${Math.round(lst.zoom * 100)}%`),
          h('button', {
            class: 'btn small icon-sm',
            title: 'Zoom in',
            'aria-label': 'Zoom in',
            onclick: () => { lst.zoom = Math.min(1.25, +(lst.zoom + 0.1).toFixed(2)); shouldCenterNode = true; centerSmooth = false; persist(); renderBody(); },
          }, '+'))
        : null;

      if (shouldCenterNode) {
        shouldCenterNode = false;
        const smooth = centerSmooth;
        centerSmooth = false;
        const activePos = nodes.find((n) => n.id === currentNode.id);
        requestAnimationFrame(() => {
          if (!activePos) return;
          const wrW = wrap.clientWidth;
          const wrH = wrap.clientHeight;
          const ax = activePos.x * scale;
          const ay = activePos.y * scale;
          const aw = NODE_W * scale;
          const ah = NODE_H * scale;
          const targetLeft = isLeaf(currentNode)
            ? ax + aw - wrW + 28
            : ax - wrW * 0.28;
          const targetTop = ay + ah / 2 - wrH * 0.5;
          wrap.scrollTo({
            left: Math.max(0, targetLeft),
            top: Math.max(0, targetTop),
            behavior: smooth ? 'smooth' : 'auto',
          });
        });
      }

      return h('div', { class: 'panel dt-map' },
        h('div', { class: 'dt-map-head' },
          h('div', null,
            h('h4', null, 'Interactive decision map'),
            h('p', null, `${totalQuestions} decision points · ${totalOutcomes} outcomes · click any node to jump`)),
          h('div', { class: 'dt-map-tools' }, zoomControls, modeSeg)),
        wrap,
        h('div', { class: 'dt-map-legend' },
          h('span', null, h('i', { class: 'lg lg-past' }), 'Chosen'),
          h('span', null, h('i', { class: 'lg lg-active' }), 'Current'),
          h('span', null, h('i', { class: 'lg lg-next' }), 'Next choice'),
          h('span', null, h('i', { class: 'lg lg-leaf' }), 'Outcome')));
    }

    function renderTreeView() {
      const path = pathTo(lst.nodeId);
      const currentNode = TREE[lst.nodeId] || TREE[ROOT];

      const crumbs = h('nav', { class: 'dt-crumbs', 'aria-label': 'Decision path' },
        path.flatMap((id, i) => {
          const n = TREE[id];
          const isLast = i === path.length - 1;
          return [
            i > 0 ? h('span', { class: 'dt-sep', 'aria-hidden': 'true' }, '›') : null,
            h('button', {
              class: 'dt-crumb' + (isLast ? ' on' : ''),
              'aria-current': isLast ? 'step' : null,
              onclick: () => navigateTree(id),
            }, `${i + 1}. ${n.short}`),
          ];
        }));

      const trackSeg = h('div', { class: 'seg learn-seg', role: 'tablist', 'aria-label': 'Recommendation focus' }, [
        ['both', 'Both (OSS + GCP)'],
        ['oss', 'Open Source'],
        ['gcp', 'Google Cloud'],
      ].map(([id, label]) => h('button', {
        class: lst.track === id ? 'on' : '',
        role: 'tab',
        'aria-selected': String(lst.track === id),
        'data-track': id,
        onclick: () => { lst.track = id; persist(); renderBody(); },
      }, label)));

      return h('div', { class: 'learn-tree-wrap' },
        h('div', { class: 'dt-topbar' }, crumbs, trackSeg),
        h('div', { class: 'dt-grid' },
          renderDecisionCard(path, currentNode),
          renderTreeMap(path, currentNode)));
    }

    // ── main mount & render ───────────────────────────────────────────
    function renderBody() {
      const body = document.getElementById('learnBody');
      if (!body) return;
      body.replaceChildren(lst.subtab === 'tree' ? renderTreeView() : renderCatalogue());
      mount.querySelectorAll('#learnSubSeg button').forEach((b) => {
        const on = b.dataset.subtab === lst.subtab;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', String(on));
      });
    }

    function render() {
      const subSeg = h('div', { class: 'seg learn-subseg', id: 'learnSubSeg', role: 'tablist', 'aria-label': 'Learn section' }, [
        ['catalogue', 'Database catalogue'],
        ['tree', 'Decision tree'],
      ].map(([id, label]) => h('button', {
        class: lst.subtab === id ? 'on' : '',
        role: 'tab',
        'aria-selected': String(lst.subtab === id),
        'data-subtab': id,
        onclick: () => {
          lst.subtab = id;
          if (id === 'tree') { shouldCenterNode = true; centerSmooth = false; }
          persist();
          onSubtabChange(id);
          renderBody();
        },
      }, label)));

      const hero = h('section', { class: 'learn-hero' },
        h('div', { class: 'learn-hero-copy' },
          h('span', { class: 'eyebrow' }, 'Architecture reference'),
          h('h2', null, 'Database landscape & selection guide'),
          h('p', null,
            `Compare ${ossTotal} major open-source and source-available databases alongside ${gcpTotal} Google Cloud services across ${D.LEARN_CATS.length} categories, or walk the interactive decision tree to match a workload.`)),
        subSeg);

      mount.replaceChildren(
        h('div', { class: 'learn-shell' },
          hero,
          h('div', { id: 'learnBody', class: 'learn-body' })));
      mounted = true;
      renderBody();
    }

    return {
      show(subtab) {
        if (subtab === 'catalogue' || subtab === 'tree') {
          lst.subtab = subtab;
          persist();
        }
        if (!mounted) render();
        else {
          if (lst.subtab === 'tree') { shouldCenterNode = true; centerSmooth = false; }
          renderBody();
        }
      },
      getSubtab: () => lst.subtab,
      isOpenDb: () => activeDialogDb,
    };
  }

  window.DBP = Object.assign(window.DBP || {}, { initLearn });
})();
