/**
 * @license
 * Copyright 2027 AnikethSD
 * SPDX-License-Identifier: Apache-2.0
 */
'use strict';

// Integrity tests for the Learn tab database catalogue and decision tree.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadDBP } = require('./helpers/load-dbp');

const D = loadDBP();
const CAT_IDS = new Set(D.LEARN_CATS.map((c) => c.id));
const DB_IDS = new Set(D.LEARN_DBS.map((d) => d.id));

test('Learn categories have unique ids, hex colours, summaries, and GCP notes', () => {
  assert.ok(D.LEARN_CATS.length >= 10, `expected >= 10 categories, got ${D.LEARN_CATS.length}`);
  assert.equal(CAT_IDS.size, D.LEARN_CATS.length, 'duplicate category id');
  for (const c of D.LEARN_CATS) {
    assert.ok(c.id && c.n && c.short && c.summary && c.gcpNote, `category ${c.id} missing fields`);
    assert.match(c.color, /^#[0-9a-f]{6}$/i, `category ${c.id} colour`);
  }
});

test('Learn databases have unique ids, valid ecosystems/tiers/categories, and rich fields', () => {
  assert.equal(DB_IDS.size, D.LEARN_DBS.length, 'duplicate database id');
  const oss = D.LEARN_DBS.filter((d) => d.eco === 'oss');
  const gcp = D.LEARN_DBS.filter((d) => d.eco === 'gcp');
  assert.ok(oss.length >= 35, `expected >= 35 OSS entries, got ${oss.length}`);
  assert.ok(gcp.length >= 18, `expected >= 18 GCP entries, got ${gcp.length}`);

  for (const db of D.LEARN_DBS) {
    assert.ok(['oss', 'gcp'].includes(db.eco), `${db.id} eco`);
    assert.ok(CAT_IDS.has(db.cat), `${db.id} unknown category ${db.cat}`);
    if (db.eco === 'oss') {
      assert.ok(['osi', 'sa'].includes(db.tier), `${db.id} OSS tier ${db.tier}`);
      assert.ok(db.license, `${db.id} missing license`);
    } else {
      assert.ok(['managed', 'capability', 'partner'].includes(db.tier), `${db.id} GCP tier ${db.tier}`);
      assert.ok(db.edition, `${db.id} missing edition`);
    }
    for (const k of ['n', 'tagline', 'engine', 'consistency', 'scale', 'api']) {
      assert.ok(db[k] && typeof db[k] === 'string', `${db.id} missing ${k}`);
      assert.ok(!db[k].includes('`'), `${db.id}.${k} should not contain raw markdown backticks`);
    }
    assert.ok(Array.isArray(db.bestFor) && db.bestFor.length >= 2, `${db.id} bestFor`);
    assert.ok(Array.isArray(db.watchOut) && db.watchOut.length >= 2, `${db.id} watchOut`);
    for (const eid of db.equiv || []) {
      const target = D.LEARN_DB_BY_ID[eid];
      assert.ok(target, `${db.id} equiv references unknown ${eid}`);
      assert.notEqual(target.eco, db.eco, `${db.id} equiv ${eid} should point to the other ecosystem`);
    }
    if (db.playground) {
      assert.ok(['pg', 'my'].includes(db.playground.base), `${db.id} playground base`);
      if (db.playground.preset) {
        const match = D.PRESETS[db.playground.base].find((p) =>
          p.n.toLowerCase().includes(db.playground.preset.toLowerCase()));
        assert.ok(match, `${db.id} playground preset "${db.playground.preset}" not found`);
      }
    }
  }
});

test('every Learn category contains at least one OSS and one GCP entry', () => {
  for (const c of D.LEARN_CATS) {
    const oss = D.LEARN_DBS.filter((d) => d.cat === c.id && d.eco === 'oss');
    const gcp = D.LEARN_DBS.filter((d) => d.cat === c.id && d.eco === 'gcp');
    assert.ok(oss.length >= 1, `category ${c.id} has no OSS databases`);
    assert.ok(gcp.length >= 1, `category ${c.id} has no GCP databases`);
  }
});

test('decision tree is acyclic, every node is reachable, and every outcome references valid DBs', () => {
  const tree = D.LEARN_TREE;
  const root = D.LEARN_TREE_ROOT;
  assert.ok(tree[root], 'missing tree root');

  const visited = new Set();
  const stack = new Set();
  const outcomes = [];

  function walk(id) {
    assert.ok(!stack.has(id), `cycle detected at ${id}`);
    const node = tree[id];
    assert.ok(node, `dangling reference to ${id}`);
    assert.equal(node.id, id, `mismatched id on ${id}`);
    assert.ok(node.short, `${id} missing short label`);

    if (visited.has(id)) return;
    visited.add(id);

    if (node.options && node.options.length) {
      assert.ok(node.options.length >= 2, `question ${id} needs >= 2 options`);
      assert.ok(node.q && node.hint, `question ${id} missing q/hint`);
      stack.add(id);
      for (const opt of node.options) {
        assert.ok(opt.label && opt.detail && opt.next, `option on ${id} missing fields`);
        assert.ok(tree[opt.next], `option "${opt.label}" on ${id} points to unknown ${opt.next}`);
        walk(opt.next);
      }
      stack.delete(id);
    } else {
      outcomes.push(node);
      assert.ok(CAT_IDS.has(node.cat), `outcome ${id} unknown cat ${node.cat}`);
      assert.ok(node.title && node.summary, `outcome ${id} missing title/summary`);
      assert.ok(node.why && node.why.length >= 2, `outcome ${id} why`);
      assert.ok(node.tradeoffs && node.tradeoffs.length >= 2, `outcome ${id} tradeoffs`);
      for (const eco of ['oss', 'gcp']) {
        const block = node[eco];
        assert.ok(block && block.note, `outcome ${id}.${eco} missing note`);
        assert.ok(!block.note.includes('`'), `outcome ${id}.${eco}.note contains raw backticks`);
        assert.ok(block.primary.length >= 1, `outcome ${id}.${eco} needs >= 1 primary DB`);
        for (const did of [...block.primary, ...block.alt]) {
          assert.ok(DB_IDS.has(did), `outcome ${id}.${eco} unknown DB ${did}`);
        }
      }
      if (node.playground) {
        assert.ok(['pg', 'my'].includes(node.playground.base), `outcome ${id} playground base`);
      }
    }
  }

  walk(root);
  const allIds = Object.keys(tree);
  assert.equal(visited.size, allIds.length, `unreachable tree nodes: ${allIds.filter((x) => !visited.has(x)).join(', ')}`);
  assert.ok(outcomes.length >= 18, `expected >= 18 outcomes, got ${outcomes.length}`);
});
