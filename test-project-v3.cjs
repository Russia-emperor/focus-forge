'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Core = require('./core.js');
const Project = require('./project.js');
const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' : value !== null && typeof value === 'object' ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}' : JSON.stringify(value);
const hash = text => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const fingerprint = doc => hash(canonical({ lineage: doc.lineage, project: doc.project, identities: doc.identities, ancestors: doc.ancestors }));
const header = doc => ({ lineageId: doc.lineage.id, revision: doc.revision, fingerprint: doc.revision });
let passed = 0, fixtureSequence = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function project2(nativeFiles = []) {
  const p = Core.createProject({ id: 'v3_project', name: 'V3 project', tag: 'GER', treeId: 'v3_tree' });
  Core.addFocus(p, { id: 'v3_root', name: 'Root' });
  p.schemaVersion = 2; p.nativeFiles = clone(nativeFiles);
  return p;
}
function record(id = 'country_source', path = 'history/countries/GER - Germany.txt', content = '# complete imported baseline\r\ncapital = 64\r\npolitical_power = 10\r\n') { return { id, path, content }; }
function base(files = [record()]) { return Project.newDocument(project2(files)); }
function branch(doc, change, renames) { const p = clone(doc.project); change(p); return Project.reconcileDocument(doc, p, renames ? { renames } : undefined); }
function choices(plan, side = 'local') { return Object.fromEntries(plan.conflicts.map(c => [c.id, side])); }
function legacyDocument(project, identities, lineage, ancestors = []) {
  const p = clone(project); p.schemaVersion = 1; delete p.nativeFiles;
  const ids = identities ? clone(identities) : {
    trees: p.trees.map(x => ({ uid: 'ff_tree_legacy_' + x.id, id: x.id })),
    focuses: p.trees[0].nodes.map(x => ({ uid: 'ff_focus_legacy_' + x.id, id: x.id, treeUid: 'ff_tree_legacy_' + p.trees[0].id })),
    ideas: p.ideas.map(x => ({ uid: 'ff_idea_legacy_' + x.id, id: x.id })),
    templates: p.templates.map(x => ({ uid: 'ff_template_legacy_' + x.id, id: x.id }))
  };
  delete ids.nativeFiles;
  const doc = { format: 'focus-forge-document', formatVersion: 2, lineage: clone(lineage || { id: 'ff_lineage_legacy', root: 'ff_root_legacy' }), revision: '', ancestors: clone(ancestors), identities: ids, project: p };
  doc.revision = 'ff_rev_fixture_' + (++fixtureSequence) + '_' + fingerprint(doc);
  return doc;
}
function legacyBase(ancestors = []) { return legacyDocument(project2(), null, null, ancestors); }
function legacyBranch(doc, change) { const p = clone(doc.project); change(p); return legacyDocument(p, doc.identities, doc.lineage, doc.ancestors.concat([header(doc)]).slice(-Project.limits.ancestors)); }
function native(doc, id = 'country_source') { const f = doc.project.nativeFiles.find(x => x.id === id); assert.ok(f, id); return f; }
function assertReopen(doc) { assert.deepEqual(Project.importDocument(clone(doc)), doc); }

test('new and raw schema2 documents use wrapper3 with nativeFile identities', () => {
  const b = base();
  assert.equal(Project.formatVersion, 3); assert.equal(b.formatVersion, 3); assert.equal(b.project.schemaVersion, 2);
  assert.deepEqual(Object.keys(b.identities).sort(), ['focuses', 'ideas', 'nativeFiles', 'templates', 'trees']);
  assert.match(b.identities.nativeFiles[0].uid, /^ff_nativeFile_[A-Za-z0-9_]+$/);
  assert.deepEqual(b.identities.nativeFiles.map(x => x.id), ['country_source']);
  assert.equal(new Set(Object.values(b.identities).flat().map(x => x.uid)).size, 3);
  assert.equal(b.revision.slice(-64), fingerprint(b)); assertReopen(b);
  const imported = Project.importDocument(b.project); assert.equal(imported.formatVersion, 3); assert.notEqual(imported.lineage.id, b.lineage.id);
});
test('legacy v2 authenticates original schema1 and identity fingerprint before migration', () => {
  const old = legacyBase(), before = clone(old);
  assert.equal(Core.validateProject(old.project).ok, true);
  const migrated = Project.importDocument(old);
  assert.equal(migrated.formatVersion, 3); assert.equal(migrated.project.schemaVersion, 2);
  assert.deepEqual(migrated.lineage, old.lineage); assert.deepEqual(migrated.project.nativeFiles, []);
  assert.deepEqual(migrated.identities, { ...old.identities, nativeFiles: [] });
  assert.deepEqual(migrated.ancestors.at(-1), header(old));
  assert.equal(migrated.revision.slice(-64), fingerprint(migrated)); assert.notEqual(migrated.revision, old.revision);
  assert.deepEqual(old, before); assertReopen(migrated);
  const tampered = clone(old); tampered.project.name = 'tampered';
  assert.throws(() => Project.importDocument(tampered), e => e.code === 'revision');
  const editedIds = clone(old); editedIds.identities.focuses[0].uid = 'ff_focus_changed';
  assert.throws(() => Project.importDocument(editedIds), e => e.code === 'revision');
  const malformed = clone(old); malformed.identities.nativeFiles = [];
  assert.throws(() => Project.importDocument(malformed), e => e.code === 'shape');
  const premature = clone(old); premature.project.schemaVersion = 2; premature.project.nativeFiles = [];
  assert.throws(() => Project.importDocument(premature), e => e.code === 'shape');
});
test('same wrapper2 input produces deterministic, reopenable wrapper3 migration', () => {
  const old = legacyBase(), first = Project.importDocument(old), second = Project.importDocument(clone(old));
  assert.deepEqual(first, second); assert.deepEqual(Project.importDocument(first), first);
  const changed = legacyBranch(old, p => { p.notes = 'later v2 edit'; });
  assert.notEqual(Project.importDocument(changed).revision, first.revision);
});
test('raw schema1 migrations always start independent lineages and preserve source', () => {
  const raw = legacyBase().project, before = clone(raw), a = Project.importDocument(raw), b = Project.importDocument(raw), n = Project.newDocument(raw);
  assert.equal(a.project.schemaVersion, 2); assert.deepEqual(a.project.nativeFiles, []);
  assert.notEqual(a.lineage.id, b.lineage.id); assert.notEqual(a.lineage.id, n.lineage.id);
  assert.deepEqual(raw, before);
  assert.throws(() => Project.planMerge(a, a, b), e => e.code === 'wronglineage');
});
test('old base/local/incoming merge after independent deterministic migrations', () => {
  const old = legacyBase(), l = legacyBranch(old, p => { p.name = 'Local v2 title'; }), i = legacyBranch(old, p => { p.notes = 'Incoming v2 note'; });
  const originals = clone([old, l, i]);
  const plan = Project.planMerge(old, l, i); assert.equal(plan.conflicts.length, 0);
  const merged = Project.applyMerge(plan, {});
  assert.equal(merged.project.name, 'Local v2 title'); assert.equal(merged.project.notes, 'Incoming v2 note');
  assert.deepEqual(merged.identities, { ...old.identities, nativeFiles: [] });
  for (const d of [old, l, i]) assert.ok(merged.ancestors.some(a => a.revision === d.revision));
  assert.deepEqual([old, l, i], originals); assertReopen(merged);
});
test('serialized migrated base interoperates with old branches and a native schema2 branch', () => {
  const old = legacyBase(), migrated = Project.importDocument(old), oldIncoming = legacyBranch(old, p => { p.notes = 'legacy edit'; });
  const local = branch(migrated, p => { p.nativeFiles.push(record()); });
  for (const b of [old, clone(migrated)]) {
    const plan = Project.planMerge(b, local, oldIncoming); assert.equal(plan.conflicts.length, 0);
    const result = Project.applyMerge(plan, {}); assert.equal(result.project.notes, 'legacy edit');
    assert.deepEqual(native(result), record()); assert.equal(result.identities.nativeFiles[0].uid, local.identities.nativeFiles[0].uid); assertReopen(result);
  }
});
test('a later schema2 edit cannot masquerade as its migration base', () => {
  const old = legacyBase(), migrated = Project.importDocument(old), later = branch(migrated, p => { p.name = 'A later base'; });
  const descendant = branch(later, p => { p.notes = 'local descendant'; }), oldIncoming = legacyBranch(old, p => { p.tag = 'FRA'; });
  assert.throws(() => Project.planMerge(later, descendant, oldIncoming), e => e.code === 'missingbase');
  const unrelated = legacyBranch(old, p => { p.name = 'unrelated'; });
  assert.throws(() => Project.planMerge(unrelated, later, oldIncoming), e => e.code === 'missingbase');
});
test('legacy renamed UIDs stay stable while migrating and merging reference edits', () => {
  const old = legacyBase(), p = clone(old.project); p.trees[0].nodes[0].id = 'renamed_root';
  const ids = clone(old.identities); ids.focuses[0].id = 'renamed_root';
  const renamed = legacyDocument(p, ids, old.lineage, [header(old)]), incoming = legacyBranch(old, q => { q.trees[0].nodes[0].description = 'Incoming description'; });
  const plan = Project.planMerge(old, renamed, incoming); assert.equal(plan.conflicts.length, 0);
  const merged = Project.applyMerge(plan, {});
  assert.equal(merged.identities.focuses[0].uid, old.identities.focuses[0].uid);
  assert.equal(merged.project.trees[0].nodes[0].id, 'renamed_root'); assert.equal(merged.project.trees[0].nodes[0].description, 'Incoming description');
});
test('native content and original BOM/CRLF/Unicode survive save and fingerprint checks', () => {
  const content = '\ufeff# 文本 😀 \\"\r\ncapital = 64\r\nunknown_block = { unknown_field = "原样保留" }\r\n', b = base([record(undefined, undefined, content)]);
  assert.equal(native(b).content, content); assert.equal(b.revision.slice(-64), fingerprint(b)); assertReopen(b);
  const bad = clone(b); native(bad).content += '# changed\n';
  assert.throws(() => Project.importDocument(bad), e => e.code === 'revision');
});
test('native path rename automatically preserves UID and merges independent content edit', () => {
  const b = base(), uid = b.identities.nativeFiles[0].uid;
  const local = branch(b, p => { p.nativeFiles[0].path = 'history/countries/GER - Renamed.txt'; });
  const incoming = branch(b, p => { p.nativeFiles[0].content += 'stability = 0.8\n'; });
  assert.equal(local.identities.nativeFiles[0].uid, uid);
  const plan = Project.planMerge(b, local, incoming); assert.equal(plan.conflicts.length, 0);
  const merged = Project.applyMerge(plan, {});
  assert.equal(native(merged).path, 'history/countries/GER - Renamed.txt'); assert.match(native(merged).content, /stability = 0\.8/);
  assert.equal(merged.identities.nativeFiles[0].uid, uid); assertReopen(merged);
});
test('native ID rename hints preserve UID for both from and fromUid forms', () => {
  const b = base(), uid = b.identities.nativeFiles[0].uid;
  const renamed = branch(b, () => {}, [{ kind: 'nativeFile', from: 'country_source', to: 'renamed_source' }]);
  assert.equal(renamed.identities.nativeFiles[0].uid, uid); assert.equal(native(renamed, 'renamed_source').id, 'renamed_source');
  const edited = branch(b, p => { p.nativeFiles[0].id = 'renamed_source'; }, [{ kind: 'nativeFile', fromUid: uid, to: 'renamed_source' }]);
  assert.equal(edited.identities.nativeFiles[0].uid, uid);
  const incoming = branch(b, p => { p.nativeFiles[0].content += 'war_support = 0.5\n'; });
  const merged = Project.applyMerge(Project.planMerge(b, renamed, incoming), {});
  assert.equal(merged.identities.nativeFiles[0].uid, uid); assert.match(native(merged, 'renamed_source').content, /war_support/);
});
test('native two-sided content changes are atomic explicit conflicts even for disjoint lines', () => {
  const b = base(), local = branch(b, p => { p.nativeFiles[0].content += 'stability = 0.5\n'; }), incoming = branch(b, p => { p.nativeFiles[0].content += 'war_support = 0.8\n'; });
  const plan = Project.planMerge(b, local, incoming), c = plan.conflicts.find(x => x.kind === 'nativeFile' && x.path === 'content');
  assert.ok(c); assert.equal(c.reason, 'both_changed'); assert.equal(c.uid, b.identities.nativeFiles[0].uid);
  assert.equal(c.base, native(b).content); assert.equal(c.local, native(local).content); assert.equal(c.incoming, native(incoming).content);
  assert.throws(() => Project.applyMerge(plan, {}), e => e.code === 'conflict');
  assert.equal(native(Project.applyMerge(plan, { [c.id]: 'local' })).content, native(local).content);
  assert.equal(native(Project.applyMerge(plan, { [c.id]: 'incoming' })).content, native(incoming).content);
});
test('native two-sided path renames require an explicit path choice', () => {
  const b = base(), local = branch(b, p => { p.nativeFiles[0].path = 'history/countries/GER - Local.txt'; }), incoming = branch(b, p => { p.nativeFiles[0].path = 'history/countries/GER - Incoming.txt'; });
  const plan = Project.planMerge(b, local, incoming), c = plan.conflicts.find(x => x.kind === 'nativeFile' && x.path === 'path'); assert.ok(c);
  assert.throws(() => Project.applyMerge(plan, {}), e => e.code === 'conflict');
  assert.equal(native(Project.applyMerge(plan, { [c.id]: 'incoming' })).path, native(incoming).path);
});
test('native delete versus edit requires resolution and recreating an ID gets a new UID', () => {
  const b = base(), uid = b.identities.nativeFiles[0].uid, deleted = branch(b, p => { p.nativeFiles = []; }), edited = branch(b, p => { p.nativeFiles[0].content += 'stability = 0.5\n'; });
  const plan = Project.planMerge(b, deleted, edited), c = plan.conflicts.find(x => x.kind === 'nativeFile' && x.path === '$delete'); assert.ok(c && c.reason === 'delete_modify');
  assert.deepEqual(Project.applyMerge(plan, { [c.id]: 'local' }).project.nativeFiles, []);
  assert.equal(native(Project.applyMerge(plan, { [c.id]: 'incoming' })).content, native(edited).content);
  const recreated = branch(deleted, p => { p.nativeFiles.push(record()); });
  assert.notEqual(recreated.identities.nativeFiles[0].uid, uid);
});
test('incoming native additions retain their own stable UID through merge', () => {
  const b = base([]), local = branch(b, p => { p.name = 'local title'; }), incoming = branch(b, p => { p.nativeFiles.push(record()); });
  const plan = Project.planMerge(b, local, incoming); assert.equal(plan.conflicts.length, 0);
  const merged = Project.applyMerge(plan, {}); assert.deepEqual(merged.identities.nativeFiles, incoming.identities.nativeFiles); assert.equal(native(merged).content, native(incoming).content);
});
test('independent same-ID native additions conflict and keep selected UID', () => {
  const b = base([]), local = branch(b, p => { p.nativeFiles.push(record('shared_source', 'events/local.txt', 'local_event = yes\n')); }), incoming = branch(b, p => { p.nativeFiles.push(record('shared_source', 'events/incoming.txt', 'incoming_event = yes\n')); });
  const plan = Project.planMerge(b, local, incoming), c = plan.conflicts.find(x => x.kind === 'nativeFile' && x.reason === 'same_id_add_collision'); assert.ok(c);
  assert.throws(() => Project.applyMerge(plan, {}), e => e.code === 'conflict');
  const merged = Project.applyMerge(plan, choices(plan, 'incoming'));
  assert.equal(merged.project.nativeFiles.length, 1); assert.equal(native(merged, 'shared_source').path, 'events/incoming.txt');
  assert.deepEqual(merged.identities.nativeFiles, incoming.identities.nativeFiles);
});
for (const incomingPath of ['events/new.txt', 'events/NEW.TXT']) test('native path collision is explicitly resolvable for ' + incomingPath, () => {
  const b = base(), local = branch(b, p => { p.nativeFiles.push(record('local_source', 'events/new.txt', 'local_event = yes\n')); }), incoming = branch(b, p => { p.nativeFiles.push(record('incoming_source', incomingPath, 'incoming_event = yes\n')); });
  const before = clone([b, local, incoming]), plan = Project.planMerge(b, local, incoming);
  const c = plan.conflicts.find(x => x.kind === 'nativeFile' && x.path === '$path_collision');
  assert.ok(c); assert.equal(c.reason, 'path_collision'); assert.equal(c.nativePath, 'events/new.txt');
  assert.deepEqual(c.local.map(x => x.uid), [local.identities.nativeFiles.find(x => x.id === 'local_source').uid]);
  assert.deepEqual(c.incoming.map(x => x.uid), [incoming.identities.nativeFiles.find(x => x.id === 'incoming_source').uid]);
  const unresolved = choices(plan); delete unresolved[c.id];
  assert.throws(() => Project.applyMerge(plan, unresolved), e => e.code === 'conflict');
  for (const side of ['local', 'incoming']) {
    // The path choice is independent of the order choice.
    const selected = { ...choices(plan, side === 'local' ? 'incoming' : 'local'), [c.id]: side };
    const merged = Project.applyMerge(plan, selected), source = side === 'local' ? local : incoming, id = side + '_source';
    assert.equal(merged.project.nativeFiles.length, 2); assert.deepEqual(native(merged, id), native(source, id));
    assert.deepEqual(merged.identities.nativeFiles.find(x => x.id === id), source.identities.nativeFiles.find(x => x.id === id));
    assert.equal(merged.project.nativeFiles.some(x => x.id === (side === 'local' ? 'incoming_source' : 'local_source')), false);
    assert.equal(merged.identities.nativeFiles.find(x => x.id === 'country_source').uid, b.identities.nativeFiles[0].uid);
    assert.equal(Core.validateProject(merged.project).ok, true); assertReopen(merged);
  }
  assert.deepEqual([b, local, incoming], before);
});
test('native rename versus addition resolves to the path owner and preserves graph identities', () => {
  const b = base([record('old_source', 'events/old.txt', 'original_event = yes\n')]);
  const local = branch(b, p => { p.nativeFiles[0].path = 'events/new.txt'; p.trees[0].nodes[0].id = 'renamed_root'; }, [{ kind: 'focus', from: 'v3_root', to: 'renamed_root' }]);
  const incomingProject = clone(b.project);
  incomingProject.nativeFiles.push(record('new_source', 'events/NEW.TXT', 'incoming_event = yes\n'));
  incomingProject.trees[0].nodes[0].description = 'incoming content';
  Core.addFocus(incomingProject, { id: 'dependent_focus', name: 'Dependent', x: 1, y: 1, prerequisites: [['v3_root']] });
  const incoming = Project.reconcileDocument(b, incomingProject);
  for (const [left, right] of [[local, incoming], [incoming, local]]) {
    const plan = Project.planMerge(b, left, right), c = plan.conflicts.find(x => x.reason === 'path_collision'); assert.ok(c);
    for (const [side, source] of [['local', left], ['incoming', right]]) {
      const selected = source.project.nativeFiles.find(x => x.path.toLowerCase() === 'events/new.txt');
      const merged = Project.applyMerge(plan, { ...choices(plan), [c.id]: side });
      assert.equal(merged.project.nativeFiles.length, 1); assert.deepEqual(merged.project.nativeFiles[0], selected);
      assert.deepEqual(merged.identities.nativeFiles[0], source.identities.nativeFiles.find(x => x.id === selected.id));
      const root = merged.project.trees[0].nodes.find(x => x.id === 'renamed_root'); assert.ok(root);
      assert.equal(root.description, 'incoming content'); assert.equal(merged.identities.focuses.find(x => x.id === 'renamed_root').uid, b.identities.focuses[0].uid);
      assert.deepEqual(merged.project.trees[0].nodes.find(x => x.id === 'dependent_focus').prerequisites, [['renamed_root']]);
      assert.equal(merged.identities.focuses.find(x => x.id === 'dependent_focus').uid, incoming.identities.focuses.find(x => x.id === 'dependent_focus').uid);
      assert.equal(Core.validateProject(merged.project).ok, true); assertReopen(merged);
    }
  }
});
test('native same-ID and path collisions remain resolvable together', () => {
  const b = base(), local = branch(b, p => { p.nativeFiles.push(record('shared_source', 'events/new.txt', 'local_event = yes\n')); }), incoming = branch(b, p => { p.nativeFiles.push(record('shared_source', 'events/NEW.TXT', 'incoming_event = yes\n')); });
  const plan = Project.planMerge(b, local, incoming);
  assert.ok(plan.conflicts.some(c => c.reason === 'same_id_add_collision'));
  for (const side of ['local', 'incoming']) {
    const merged = Project.applyMerge(plan, choices(plan, side)), source = side === 'local' ? local : incoming;
    assert.deepEqual(native(merged, 'shared_source'), native(source, 'shared_source'));
    assert.deepEqual(merged.identities.nativeFiles.find(x => x.id === 'shared_source'), source.identities.nativeFiles.find(x => x.id === 'shared_source'));
    assert.equal(Core.validateProject(merged.project).ok, true); assertReopen(merged);
  }
});
test('native path collision choices cover alternate scalar rename outcomes', () => {
  const b = base([record('old_source', 'events/old.txt', 'original_event = yes\n')]);
  const local = branch(b, p => { p.nativeFiles[0].path = 'events/local.txt'; p.nativeFiles.push(record('new_source', 'events/incoming.txt', 'new_event = yes\n')); });
  const incoming = branch(b, p => { p.nativeFiles[0].path = 'events/incoming.txt'; });
  const plan = Project.planMerge(b, local, incoming), path = plan.conflicts.find(c => c.kind === 'nativeFile' && c.path === 'path'), collision = plan.conflicts.find(c => c.reason === 'path_collision');
  assert.ok(path && collision);
  for (const side of ['local', 'incoming']) {
    const merged = Project.applyMerge(plan, { ...choices(plan, side), [path.id]: 'incoming' });
    const id = side === 'local' ? 'new_source' : 'old_source', source = side === 'local' ? local : incoming;
    assert.equal(merged.project.nativeFiles.length, 1); assert.deepEqual(native(merged, id), native(source, id));
    assert.equal(merged.identities.nativeFiles[0].uid, source.identities.nativeFiles.find(x => x.id === id).uid);
    assert.equal(Core.validateProject(merged.project).ok, true);
  }
  const independent = Project.applyMerge(plan, { ...choices(plan), [path.id]: 'local' });
  assert.equal(independent.project.nativeFiles.length, 2); assert.equal(Core.validateProject(independent.project).ok, true);
});
test('native identity coverage, nativeFile prefixes, and global UID uniqueness fail closed', () => {
  const b = base(), missing = clone(b); missing.identities.nativeFiles = [];
  assert.throws(() => Project.importDocument(missing), e => e.code === 'identity');
  const wrong = clone(b); wrong.identities.nativeFiles[0].id = 'absent';
  assert.throws(() => Project.importDocument(wrong), e => e.code === 'identity');
  const prefix = clone(b); prefix.identities.nativeFiles[0].uid = 'ff_focus_wrong_kind';
  assert.throws(() => Project.importDocument(prefix), e => e.code === 'identity');
  const duplicate = clone(b); duplicate.identities.nativeFiles[0].uid = duplicate.identities.focuses[0].uid;
  assert.throws(() => Project.importDocument(duplicate), e => e.code === 'identity');
  const absent = clone(b); delete absent.identities.nativeFiles;
  assert.throws(() => Project.importDocument(absent), e => e.code === 'shape');
});
test('native shape and path errors are rejected structurally, without invoking accessors', () => {
  const missing = project2([record()]); delete missing.nativeFiles[0].content;
  assert.throws(() => Project.newDocument(missing), e => e.code === 'shape');
  for (const path of ['../escape.txt', '/absolute.txt', 'history/../escape.txt', 'history\\countries\\bad.txt']) {
    assert.throws(() => Project.newDocument(project2([record(undefined, path)])), e => e.code === 'shape');
  }
  const unsafe = project2([record()]); let hits = 0;
  Object.defineProperty(unsafe.nativeFiles[0], 'content', { enumerable: true, get() { hits++; return 'capital = 64'; } });
  assert.throws(() => Project.newDocument(unsafe), e => e.code === 'accessor'); assert.equal(hits, 0);
  const duplicate = project2([record(), record('second', 'history/countries/GER - Germany.txt')]);
  assert.throws(() => Project.newDocument(duplicate), e => e.code === 'shape');
});
test('native syntax and semantic errors persist as drafts but cannot merge or compile', () => {
  const b = base();
  for (const content of ['unclosed = {', 'capital = -1\n']) {
    const draft = branch(b, p => { p.nativeFiles[0].content = content; }); assertReopen(draft);
    assert.equal(Core.validateProject(draft.project).ok, false);
    assert.throws(() => Project.planMerge(b, draft, b), e => e.code === 'semantic');
    assert.throws(() => Core.compileProject(draft.project));
  }
});
test('native content larger than old 100k string limit merges and fingerprints exactly', () => {
  const content = '#' + '文😀'.repeat(20000) + '\n', b = base([record('large_source', 'common/docs/large.md', content)]);
  assert.ok(Buffer.byteLength(content, 'utf8') > 100000); assert.equal(b.revision.slice(-64), fingerprint(b));
  const local = branch(b, p => { p.nativeFiles[0].path = 'common/docs/renamed.md'; }), incoming = branch(b, p => { p.nativeFiles[0].content += 'incoming text\n'; });
  const merged = Project.applyMerge(Project.planMerge(b, local, incoming), {});
  assert.equal(native(merged, 'large_source').content, content + 'incoming text\n'); assert.equal(merged.revision.slice(-64), fingerprint(merged)); assertReopen(merged);
});
test('native single-file budget counts UTF-8 bytes, not UTF-16 code units', () => {
  assert.equal(Project.limits.nativeFileBytes, 4 * 1024 * 1024); assert.equal(Project.limits.nativeBytes, 16 * 1024 * 1024);
  const tooLarge = '😀'.repeat(Project.limits.nativeFileBytes / 4 + 1);
  assert.ok(tooLarge.length < Project.limits.nativeFileBytes);
  assert.throws(() => Project.newDocument(project2([record('large_source', 'common/docs/large.md', tooLarge)])), e => e.code === 'budget');
  const notes = project2(); notes.notes = 'x'.repeat(100001);
  assert.throws(() => Project.newDocument(notes), e => e.code === 'budget');
});
test('native 16MiB content budget accepts its exact boundary and rejects one extra byte', () => {
  const content = 'x'.repeat(Project.limits.nativeFileBytes), files = Array.from({ length: 4 }, (_, i) => record('large_' + i, 'common/docs/large_' + i + '.md', content));
  const b = base(files); assert.equal(b.project.nativeFiles.reduce((sum, x) => sum + Buffer.byteLength(x.content), 0), Project.limits.nativeBytes);
  assert.equal(b.revision.slice(-64), fingerprint(b)); assertReopen(b);
  b.ancestors = Array.from({ length: 512 }, (_, i) => { const revision = 'ff_rev_full_history_' + i + '_' + hash('full native history ' + i); return { lineageId: b.lineage.id, revision, fingerprint: revision }; });
  b.revision = 'ff_rev_full_native_history_' + fingerprint(b); assertReopen(b);
  const saved = branch(b, p => { p.notes = 'Still editable with 16MiB text and 512 ancestors'; });
  assert.equal(saved.ancestors.length, 512); assert.deepEqual(saved.ancestors.at(-1), header(b)); assertReopen(saved);
  const over = project2(files.concat(record('one_extra', 'common/docs/extra.md', 'x')));
  assert.throws(() => Project.newDocument(over), e => e.code === 'budget');
});
test('native 1024-file limit accepts complete identities and rejects 1025 files', () => {
  const files = Array.from({ length: 1024 }, (_, i) => record('native_' + i, 'common/docs/file_' + i + '.md', '# baseline\n'));
  const b = base(files); assert.equal(b.identities.nativeFiles.length, 1024); assertReopen(b);
  assert.throws(() => Project.newDocument(project2(files.concat(record('too_many', 'common/docs/extra.md', 'x')))), e => ['budget', 'shape'].includes(e.code));
});
test('migrating 512 ancestors rolls only oldest entry and preserves recent old merge bases', () => {
  const lineageId = 'ff_lineage_legacy', ancestors = Array.from({ length: 512 }, (_, i) => { const revision = 'ff_rev_history_' + i + '_' + hash('old history ' + i); return { lineageId, revision, fingerprint: revision }; });
  const old = legacyBase(ancestors), migrated = Project.importDocument(old);
  assert.equal(migrated.ancestors.length, 512); assert.deepEqual(migrated.ancestors, ancestors.slice(1).concat(header(old)));
  const incoming = legacyBranch(old, p => { p.notes = 'incoming'; }), local = branch(migrated, p => { p.nativeFiles.push(record()); });
  const result = Project.applyMerge(Project.planMerge(clone(migrated), local, incoming), {});
  assert.equal(result.ancestors.length, 512);
  for (const source of [migrated, local, Project.importDocument(incoming)]) assert.ok(result.ancestors.some(a => a.revision === source.revision));
  assertReopen(result);
  const continued = branch(result, p => { p.name = 'After merge'; }); assert.equal(continued.ancestors.length, 512); assertReopen(continued);
  assert.doesNotThrow(() => Project.planMerge(local, continued, branch(local, p => { p.tag = 'FRA'; })));
  const tooMany = legacyBase(ancestors.concat(ancestors[0]));
  assert.throws(() => Project.importDocument(tooMany), e => e.code === 'budget');
});
test('native plans stay immutable and merging never mutates caller documents', () => {
  const b = base(), local = branch(b, p => { p.nativeFiles[0].path = 'history/countries/GER - Local.txt'; }), incoming = branch(b, p => { p.nativeFiles[0].content += 'stability = 0.8\n'; });
  const before = clone([b, local, incoming]), plan = Project.planMerge(b, local, incoming);
  assert.equal(Object.isFrozen(plan), true); assert.equal(Object.isFrozen(plan.project.nativeFiles[0]), true);
  assert.throws(() => Project.applyMerge(clone(plan), {}), e => e.code === 'plan');
  Project.applyMerge(plan, {}); assert.deepEqual([b, local, incoming], before);
});
console.log('\nFocus Forge document v3: ' + passed + ' tests passed.');
