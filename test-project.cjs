'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Core = require('./core.js');
const Project = require('./project.js');
const clone = value => JSON.parse(JSON.stringify(value));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function makeBase() {
  const p = Core.createProject({ id: 'merge_demo', name: 'Merge demo', tag: 'GER', treeId: 'merge_tree' });
  Core.addFocus(p, { id: 'root_focus', name: 'Root' });
  Core.addFocus(p, { id: 'left_path', name: 'Left path', x: 2, y: 1, prerequisites: [['root_focus']] });
  Core.addFocus(p, { id: 'right_path', name: 'Right path', x: 4, y: 1, prerequisites: [['root_focus']] });
  p.ideas.push({ id: 'idea_base', name: 'Base spirit', description: '', modifiers: [] });
  p.templates.push({ id: 'template_base', name: 'Base template', regiments: [{ unit: 'infantry', x: 0, y: 0 }], support: [] });
  p.trees[0].nodes[0].effects.push({ type: 'addIdea', ideaId: 'idea_base' });
  p.trees[0].nodes[0].effects.push({ type: 'createDivision', templateId: 'template_base', stateId: 1, name: 'Test division' });
  assert.equal(Core.validateProject(p).ok, true);
  return Project.newDocument(p);
}
function branch(base, change, renames) {
  const p = clone(base.project); change(p);
  return Project.reconcileDocument(base, p, renames ? { renames } : undefined);
}
function node(project, id) { const n = project.trees[0].nodes.find(x => x.id === id); assert.ok(n, id); return n; }
function plan(base, local, incoming) { return Project.planMerge(base, local, incoming); }
function selections(p, choose = 'local') { return Object.fromEntries(p.conflicts.map(c => [c.id, choose])); }

test('revision uses a standard SHA-256 content fingerprint over canonical wrapper data', () => {
  const b = makeBase(), fingerprint = b.revision.slice(b.revision.lastIndexOf('_') + 1);
  const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' : value && Object.getPrototypeOf(value) === Object.prototype ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}' : JSON.stringify(value);
  const expected = crypto.createHash('sha256').update(canonical({ lineage: b.lineage, project: b.project, identities: b.identities, ancestors: b.ancestors }), 'utf8').digest('hex');
  assert.equal(fingerprint, expected);
});
test('v3 wrapper keeps core schema 2 and assigns stable UIDs to every entity', () => {
  const b = makeBase();
  assert.equal(b.format, 'focus-forge-document'); assert.equal(b.formatVersion, 3); assert.equal(b.project.schemaVersion, 2);
  assert.equal(b.identities.trees.length, 1); assert.equal(b.identities.focuses.length, 3); assert.equal(b.identities.ideas.length, 1); assert.equal(b.identities.templates.length, 1); assert.deepEqual(b.identities.nativeFiles, []);
  assert.equal(new Set(Object.values(b.identities).flat().map(x => x.uid)).size, 6);
  assert.deepEqual(Project.importDocument(b), b);
});
test('legacy v1 migration is independent and never infers a shared lineage from IDs', () => {
  const b = makeBase(), v1 = clone(b.project); v1.schemaVersion = 1; delete v1.nativeFiles;
  const a = Project.importDocument(v1), c = Project.importDocument(v1);
  assert.equal(a.formatVersion, 3); assert.equal(a.project.schemaVersion, 2); assert.deepEqual(a.project.nativeFiles, []);
  assert.equal(a.project.trees[0].nodes[0].id, c.project.trees[0].nodes[0].id);
  assert.notEqual(a.lineage.id, c.lineage.id);
  assert.throws(() => plan(b, a, c), e => e.code === 'wronglineage');
});
test('identity maps require exact full cardinality and UID-to-entity coverage', () => {
  const b = makeBase(), bad = clone(b); bad.identities.focuses.pop();
  assert.throws(() => Project.importDocument(bad), e => e.code === 'identity');
  const wrong = clone(b); wrong.identities.focuses[0].id = 'not_present';
  assert.throws(() => Project.importDocument(wrong), e => e.code === 'identity');
});
test('explicit rename preserves focus UID and updates graph references', () => {
  const b = makeBase(), oldUid = b.identities.focuses.find(x => x.id === 'root_focus').uid;
  const renamed = branch(b, p => { node(p, 'root_focus').id = 'root_renamed'; for (const n of p.trees[0].nodes) n.prerequisites = n.prerequisites.map(g => g.map(id => id === 'root_focus' ? 'root_renamed' : id)); }, [{ kind: 'focus', from: 'root_focus', to: 'root_renamed' }]);
  assert.equal(renamed.identities.focuses.find(x => x.id === 'root_renamed').uid, oldUid);
  assert.deepEqual(node(renamed.project, 'left_path').prerequisites, [['root_renamed']]);
  const also = branch(b, p => { node(p, 'root_focus').id = 'root_renamed'; for (const n of p.trees[0].nodes) n.prerequisites = n.prerequisites.map(g => g.map(id => id === 'root_focus' ? 'root_renamed' : id)); }, [{ kind: 'focus', fromUid: oldUid, to: 'root_renamed' }]);
  assert.equal(also.identities.focuses.find(x => x.id === 'root_renamed').uid, oldUid);
});
test('same raw ID without explicit hint is a new identity after delete/recreate lineage migration', () => {
  const b = makeBase(), old = b.identities.focuses.find(x => x.id === 'right_path').uid;
  const p = clone(b.project); p.trees[0].nodes = p.trees[0].nodes.filter(x => x.id !== 'right_path');
  const deleted = Project.reconcileDocument(b, p);
  const recreatedProject = clone(deleted.project); Core.addFocus(recreatedProject, { id: 'right_path', name: 'Recreated', x: 5, y: 4 });
  const recreated = Project.reconcileDocument(deleted, recreatedProject);
  assert.notEqual(recreated.identities.focuses.find(x => x.id === 'right_path').uid, old);
});
test('independent edits merge field-by-field and retain every focus', () => {
  const b = makeBase();
  const l = branch(b, p => { p.name = 'Local title'; node(p, 'left_path').notes = 'local note'; });
  const i = branch(b, p => { p.notes = 'incoming project note'; node(p, 'right_path').description = 'incoming description'; });
  const m = plan(b, l, i); assert.equal(m.conflicts.length, 0);
  const result = Project.applyMerge(m, {});
  assert.equal(result.project.name, 'Local title'); assert.equal(result.project.notes, 'incoming project note');
  assert.equal(node(result.project, 'left_path').notes, 'local note'); assert.equal(node(result.project, 'right_path').description, 'incoming description');
  assert.equal(result.project.trees[0].nodes.length, 3); assert.equal(Core.validateProject(result.project).ok, true);
});
test('two-sided scalar conflict requires a branch choice and applies selected side', () => {
  const b = makeBase(), l = branch(b, p => { p.name = 'Local'; }), i = branch(b, p => { p.name = 'Incoming'; });
  const m = plan(b, l, i); const c = m.conflicts.find(x => x.kind === 'project' && x.path === 'name'); assert.ok(c);
  assert.throws(() => Project.applyMerge(m, {}), e => e.code === 'conflict');
  assert.equal(Project.applyMerge(m, { [c.id]: 'incoming' }).project.name, 'Incoming');
  assert.equal(Project.applyMerge(m, { [c.id]: 'local' }).project.name, 'Local');
});
test('arrays are atomic merge units and require explicit resolution when both sides edit', () => {
  const b = makeBase();
  const l = branch(b, p => { node(p, 'left_path').prerequisites = [['root_focus', 'right_path']]; });
  const i = branch(b, p => { node(p, 'left_path').prerequisites = [['root_focus'], ['right_path']]; });
  const m = plan(b, l, i), c = m.conflicts.find(x => x.kind === 'focus' && x.path === 'prerequisites'); assert.ok(c);
  const merged = Project.applyMerge(m, { [c.id]: 'incoming' }); assert.deepEqual(node(merged.project, 'left_path').prerequisites, [['root_focus'], ['right_path']]);
});
test('delete-versus-modify is explicit; choosing deletion is honored', () => {
  const b = makeBase();
  const l = branch(b, p => { p.trees[0].nodes = p.trees[0].nodes.filter(x => x.id !== 'right_path'); });
  const i = branch(b, p => { node(p, 'right_path').description = 'modified'; });
  const m = plan(b, l, i), c = m.conflicts.find(x => x.kind === 'focus' && x.path === '$delete'); assert.ok(c && c.reason === 'delete_modify');
  assert.throws(() => Project.applyMerge(m, {}), e => e.code === 'conflict');
  const merged = Project.applyMerge(m, { [c.id]: 'local' }); assert.equal(merged.project.trees[0].nodes.some(x => x.id === 'right_path'), false);
  const kept = Project.applyMerge(m, { [c.id]: 'incoming' }); assert.equal(node(kept.project, 'right_path').description, 'modified');
});
test('independent same-ID additions surface collision and do not collapse silently', () => {
  const b = makeBase();
  const l = branch(b, p => Core.addFocus(p, { id: 'shared_new', name: 'Local new', x: 10, y: 8 }));
  const i = branch(b, p => Core.addFocus(p, { id: 'shared_new', name: 'Incoming new', x: 12, y: 8 }));
  const m = plan(b, l, i), c = m.conflicts.find(x => x.reason === 'same_id_add_collision'); assert.ok(c);
  assert.throws(() => Project.applyMerge(m, {}), e => e.code === 'conflict');
  const result = Project.applyMerge(m, { [c.id]: 'incoming', [m.conflicts.find(x => x.path === '$order' && x.kind === 'focus')?.id]: 'incoming' });
  assert.equal(result.project.trees[0].nodes.filter(x => x.id === 'shared_new').length, 1);
  assert.equal(node(result.project, 'shared_new').name, 'Incoming new');
});
test('rename on one branch and content edit on the other follow the same stable identity', () => {
  const b = makeBase();
  const l = branch(b, p => { node(p, 'root_focus').id = 'renamed_root'; for (const n of p.trees[0].nodes) n.prerequisites = n.prerequisites.map(g => g.map(id => id === 'root_focus' ? 'renamed_root' : id)); }, [{ kind: 'focus', from: 'root_focus', to: 'renamed_root' }]);
  const i = branch(b, p => { node(p, 'root_focus').description = 'incoming edit'; });
  const m = plan(b, l, i); assert.equal(m.conflicts.length, 0);
  const merged = Project.applyMerge(m, {});
  assert.equal(node(merged.project, 'renamed_root').description, 'incoming edit');
  assert.deepEqual(node(merged.project, 'left_path').prerequisites, [['renamed_root']]);
});
test('a supplied base must be current or an ancestor on both branches', () => {
  const b = makeBase(), l1 = branch(b, p => { p.name = 'first local'; }), l2 = branch(l1, p => { p.notes = 'second local'; });
  const incomingFromB = branch(b, p => { p.tag = 'FRA'; });
  assert.throws(() => plan(l1, l2, incomingFromB), e => e.code === 'missingbase');
  assert.doesNotThrow(() => plan(b, l2, incomingFromB));
});
test('tree metadata and concurrent order edits produce explicit resolvable conflicts', () => {
  const b = makeBase(), l = branch(b, p => { p.trees[0].name = 'Local tree'; p.trees[0].nodes.reverse(); }), i = branch(b, p => { p.trees[0].name = 'Incoming tree'; p.trees[0].nodes = [p.trees[0].nodes[0], p.trees[0].nodes[2], p.trees[0].nodes[1]]; });
  const m = plan(b, l, i), meta = m.conflicts.find(x => x.kind === 'tree' && x.path === 'name'), order = m.conflicts.find(x => x.kind === 'focus' && x.path === '$order');
  assert.ok(meta && order); const result = Project.applyMerge(m, { [meta.id]: 'incoming', [order.id]: 'local' });
  assert.equal(result.project.trees[0].name, 'Incoming tree'); assert.deepEqual(result.project.trees[0].nodes.map(x => x.id), ['right_path', 'left_path', 'root_focus']);
});
test('focus, idea and template renames preserve identity and rewrite all references', () => {
  const b = makeBase(), before = clone(b.project), renamed = clone(b.project);
  const oldFocus = b.identities.focuses.find(x => x.id === 'left_path').uid, oldIdea = b.identities.ideas[0].uid, oldTemplate = b.identities.templates[0].uid;
  renamed.trees[0].nodes.find(x => x.id === 'left_path').id = 'left_renamed'; renamed.trees[0].nodes.find(x => x.id === 'right_path').prerequisites = [['root_focus', 'left_renamed']];
  renamed.ideas[0].id = 'idea_renamed'; renamed.templates[0].id = 'template_renamed';
  for (const list of [renamed.trees[0].nodes[0].effects, renamed.trees[0].nodes[0].selectEffects]) for (const action of list) { if (action.ideaId === 'idea_base') action.ideaId = 'idea_renamed'; if (action.templateId === 'template_base') action.templateId = 'template_renamed'; }
  const next = Project.reconcileDocument(b, renamed, { renames: [
    { kind: 'focus', from: 'left_path', to: 'left_renamed' },
    { kind: 'idea', fromUid: oldIdea, to: 'idea_renamed' },
    { kind: 'template', fromUid: oldTemplate, to: 'template_renamed' }
  ] });
  assert.equal(next.identities.focuses.find(x => x.id === 'left_renamed').uid, oldFocus);
  assert.equal(next.identities.ideas.find(x => x.id === 'idea_renamed').uid, oldIdea);
  assert.equal(next.identities.templates.find(x => x.id === 'template_renamed').uid, oldTemplate);
  assert.deepEqual(next.project.trees[0].nodes[0].effects[0], { type: 'addIdea', ideaId: 'idea_renamed' });
  assert.deepEqual(next.project.trees[0].nodes[0].effects[1], { type: 'createDivision', templateId: 'template_renamed', stateId: 1, name: 'Test division' });
  assert.deepEqual(next.project.trees[0].nodes.find(x => x.id === 'right_path').prerequisites, [['root_focus', 'left_renamed']]);
  assert.deepEqual(b.project, before);
});
test('oversized documents and non-JSON values are rejected before merge', () => {
  const b = makeBase(), huge = clone(b.project); huge.notes = 'x'.repeat(100001);
  assert.throws(() => Project.newDocument(huge), e => e.code === 'budget');
  const nonJson = clone(b.project); nonJson.unknown = undefined;
  assert.throws(() => Project.newDocument(nonJson), e => e.code === 'type' || e.code === 'shape');
});
test('entity additions and deletions update only affected stable identities', () => {
  const b = makeBase(), oldFocus = b.identities.focuses.find(x => x.id === 'left_path').uid, oldIdea = b.identities.ideas[0].uid, oldTemplate = b.identities.templates[0].uid;
  const p = clone(b.project); p.trees[0].nodes = p.trees[0].nodes.filter(x => x.id !== 'right_path');
  Core.addFocus(p, { id: 'new_focus', name: 'New focus', x: 7, y: 3 });
  p.ideas.push({ id: 'idea_new', name: 'New spirit', description: '', modifiers: [] });
  p.templates.push({ id: 'template_new', name: 'New template', regiments: [{ unit: 'infantry', x: 0, y: 0 }], support: [] });
  const next = Project.reconcileDocument(b, p);
  assert.equal(next.identities.focuses.find(x => x.id === 'left_path').uid, oldFocus);
  assert.equal(next.identities.ideas.find(x => x.id === 'idea_base').uid, oldIdea);
  assert.equal(next.identities.templates.find(x => x.id === 'template_base').uid, oldTemplate);
  assert.equal(next.identities.focuses.some(x => x.id === 'right_path'), false);
  assert.notEqual(next.identities.focuses.find(x => x.id === 'new_focus').uid, oldFocus);
  assert.ok(next.identities.ideas.some(x => x.id === 'idea_new'));
  assert.ok(next.identities.templates.some(x => x.id === 'template_new'));
  assert.deepEqual(Project.importDocument(next), next);
});
test('ancestry history is globally bounded', () => {
  const b = makeBase(), forged = clone(b);
  forged.ancestors = Array.from({ length: 513 }, (_, i) => ({ lineageId: b.lineage.id, revision: 'ff_rev_x_' + String(i).padStart(2, '0') + '_' + 'a'.repeat(64), fingerprint: 'ff_rev_x_' + String(i).padStart(2, '0') + '_' + 'a'.repeat(64) }));
  assert.throws(() => Project.importDocument(forged), e => e.code === 'budget');
});
test('rolling ancestry permits long editing while expiring only old merge bases', () => {
  const b = makeBase(), history = [b]; let current = b;
  for (let i = 1; i <= 600; i++) { const p = clone(current.project); p.notes = 'continuous_edit_' + i; current = Project.reconcileDocument(current, p); history.push(current); }
  assert.equal(current.ancestors.length, Project.limits.ancestors);
  const oldIncoming = branch(history[20], p => { p.notes = 'old-base incoming'; });
  assert.throws(() => plan(history[20], current, oldIncoming), e => e.code === 'missingbase');
  const recentBase = history[400], recentIncoming = branch(recentBase, p => { p.notes = 'recent-base incoming'; });
  assert.doesNotThrow(() => plan(recentBase, current, recentIncoming));
});
test('merging long branch histories retains both heads and stays reopenable and editable', () => {
  const b = makeBase(); let local = b, incoming = b;
  for (let i = 1; i <= 300; i++) {
    local = branch(local, p => { p.notes = 'local_history_' + i; });
    incoming = branch(incoming, p => { node(p, 'right_path').description = 'incoming_history_' + i; });
  }
  const before = [clone(b), clone(local), clone(incoming)], m = plan(b, local, incoming);
  assert.equal(m.conflicts.length, 0);
  const result = Project.applyMerge(m, {});
  assert.equal(result.ancestors.length, Project.limits.ancestors);
  for (const source of [b, local, incoming]) assert.ok(result.ancestors.some(a => a.revision === source.revision));
  assert.equal(result.project.notes, 'local_history_300');
  assert.equal(node(result.project, 'right_path').description, 'incoming_history_300');
  assert.deepEqual(result.identities, b.identities);
  const reopened = Project.importDocument(JSON.parse(JSON.stringify(result)));
  assert.deepEqual(reopened, result);
  const continued = branch(reopened, p => { p.name = 'Still editable after long merge'; });
  assert.equal(continued.ancestors.length, Project.limits.ancestors);
  assert.equal(continued.project.name, 'Still editable after long merge');
  assert.doesNotThrow(() => plan(local, continued, branch(local, p => { p.tag = 'FRA'; })));
  assert.doesNotThrow(() => plan(incoming, continued, branch(incoming, p => { p.tag = 'FRA'; })));
  assert.deepEqual([b, local, incoming], before);
});
test('wrong lineage and unrelated/missing base snapshots are rejected', () => {
  const b = makeBase(), l = branch(b, p => { p.name = 'local'; }), i = branch(b, p => { p.notes = 'incoming'; });
  assert.throws(() => plan(b, l, Project.newDocument(i.project)), e => e.code === 'wronglineage');
  const unrelated = Project.reconcileDocument(b, (() => { const p = clone(b.project); p.name = 'different snapshot'; return p; })());
  assert.throws(() => plan(unrelated, l, i), e => e.code === 'missingbase');
  const tampered = clone(b); tampered.project.name = 'forged base';
  assert.throws(() => Project.importDocument(tampered), e => e.code === 'revision');
});
test('resulting semantic graph is always revalidated and cannot be forced through', () => {
  const b = makeBase();
  const l = branch(b, p => { node(p, 'left_path').prerequisites = [['right_path']]; });
  const i = branch(b, p => { node(p, 'left_path').exclusive = ['right_path']; node(p, 'right_path').exclusive = ['left_path']; });
  const m = plan(b, l, i); assert.equal(m.conflicts.length, 0);
  assert.throws(() => Project.applyMerge(m, {}), e => e.code === 'semantic');
});
test('plan and preview are deeply immutable and copied plans cannot be applied', () => {
  const b = makeBase(), l = branch(b, p => { p.name = 'local'; }), i = branch(b, p => { p.notes = 'incoming'; }), m = plan(b, l, i);
  assert.equal(Object.isFrozen(m), true); assert.equal(Object.isFrozen(m.preview), true);
  assert.throws(() => Project.applyMerge(JSON.parse(JSON.stringify(m)), {}), e => e.code === 'plan');
  const before = clone(m.preview); try { m.preview.name = 'polluted'; } catch (_) {} assert.deepEqual(m.preview, before);
  assert.equal(Project.applyMerge(m, {}).project.name, 'local');
});
test('caller documents are never mutated by plan, apply, or reconcile', () => {
  const b = makeBase(), l = branch(b, p => { p.name = 'local'; }), i = branch(b, p => { p.notes = 'incoming'; });
  const before = [clone(b), clone(l), clone(i)]; const m = plan(b, l, i); Project.applyMerge(m, {});
  assert.deepEqual([b, l, i], before);
});
test('accessor properties are rejected before their getter executes', () => {
  const p = Core.createProject({ id: 'safe', name: 'Safe', tag: 'GER', treeId: 'safe_tree' }); let hits = 0;
  Object.defineProperty(p, 'name', { enumerable: true, get() { hits++; return 'no'; } });
  assert.throws(() => Project.newDocument(p), e => e.code === 'accessor'); assert.equal(hits, 0);
  const b = makeBase(); let optHits = 0; const options = {}; Object.defineProperty(options, 'renames', { enumerable: true, get() { optHits++; return []; } });
  assert.throws(() => Project.reconcileDocument(b, b.project, options), e => e.code === 'accessor'); assert.equal(optHits, 0);
});
test('prototype pollution, forged lineage ancestry, and malformed identity maps fail closed', () => {
  const b = makeBase(), bad = clone(b); bad.identities.focuses = [];
  assert.throws(() => Project.importDocument(bad), e => e.code === 'identity');
  const forged = clone(b); forged.ancestors.push({ lineageId: b.lineage.id, revision: 'ff_rev_fake_a_b', fingerprint: 'ff_rev_fake_a_b' });
  assert.throws(() => Project.importDocument(forged), e => e.code === 'revision');
  const proto = clone(b); proto.project.extra = { constructor: { prototype: { polluted: true } } };
  assert.throws(() => Project.importDocument(proto), e => e.code === 'prototype');
});
test('draft semantic errors may be saved, but semantically invalid branches cannot merge', () => {
  const b = makeBase(), p = clone(b.project); node(p, 'left_path').prerequisites = [[]];
  const draft = Project.reconcileDocument(b, p); assert.equal(Project.importDocument(draft).project.trees[0].nodes.length, 3);
  assert.throws(() => plan(b, draft, b), e => e.code === 'semantic');
});
test('legacy wrapper 2 validates its original fingerprint before deterministic v3 migration', () => {
  const b = makeBase(), legacy = clone(b);
  legacy.formatVersion = 2; legacy.project.schemaVersion = 1;
  delete legacy.project.nativeFiles; delete legacy.identities.nativeFiles;
  legacy.ancestors = [];
  const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' : value && Object.getPrototypeOf(value) === Object.prototype ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}' : JSON.stringify(value);
  const fingerprint = doc => crypto.createHash('sha256').update(canonical({ lineage: doc.lineage, project: doc.project, identities: doc.identities, ancestors: doc.ancestors }), 'utf8').digest('hex');
  legacy.revision = 'ff_rev_legacy_fixture_' + fingerprint(legacy);
  const before = clone(legacy), migrated = Project.importDocument(legacy), reopened = Project.importDocument(clone(legacy));
  assert.deepEqual(migrated, reopened); assert.deepEqual(legacy, before);
  assert.equal(migrated.formatVersion, 3); assert.equal(migrated.project.schemaVersion, 2);
  assert.deepEqual(migrated.lineage, legacy.lineage); assert.deepEqual(migrated.project.nativeFiles, []);
  for (const kind of ['trees', 'focuses', 'ideas', 'templates']) assert.deepEqual(migrated.identities[kind], legacy.identities[kind]);
  assert.deepEqual(migrated.identities.nativeFiles, []);
  assert.ok(migrated.ancestors.some(a => a.revision === legacy.revision && a.fingerprint === legacy.revision));
  const changed = clone(legacy); changed.project.name = 'tampered legacy payload';
  assert.throws(() => Project.importDocument(changed), e => e.code === 'revision');
  const invalidIdentity = clone(legacy); invalidIdentity.identities.focuses[0].id = 'missing';
  assert.throws(() => Project.importDocument(invalidIdentity), e => e.code === 'identity');
  function legacyBranch(change, token) {
    const doc = clone(legacy); change(doc.project);
    doc.ancestors.push({ lineageId: legacy.lineage.id, revision: legacy.revision, fingerprint: legacy.revision });
    doc.revision = 'ff_rev_legacy_' + token + '_' + fingerprint(doc); return doc;
  }
  const local = legacyBranch(p => { p.name = 'Legacy local'; }, 'local');
  const incoming = legacyBranch(p => { p.notes = 'Legacy incoming'; }, 'incoming');
  const m = plan(legacy, local, incoming); assert.equal(m.conflicts.length, 0);
  const result = Project.applyMerge(m, {});
  assert.equal(result.project.name, 'Legacy local'); assert.equal(result.project.notes, 'Legacy incoming');
  assert.equal(result.formatVersion, 3); assert.deepEqual(result.lineage, legacy.lineage);
  assert.deepEqual(Project.importDocument(result), result);
});
console.log('\nFocus Forge project wrapper: ' + passed + ' tests passed.');
