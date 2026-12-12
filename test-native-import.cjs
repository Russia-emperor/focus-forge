'use strict';
// Zero-package native importer tests. These are handwritten fixtures and malformed-input probes;
// no game process, browser, network, or project files are written.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const F = require('./core.js');
const N = require('./native-import.js');
const root = __dirname;
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('PASS ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }
function fixture() {
  return {
    'common/national_focus/sample.txt': fs.readFileSync(path.join(root, 'examples/import-hand-authored.focus.txt'), 'utf8'),
    'common/ideas/sample.txt': fs.readFileSync(path.join(root, 'examples/import-hand-authored-ideas.txt'), 'utf8'),
    'localisation/simp_chinese/sample_l_simp_chinese.yml': fs.readFileSync(path.join(root, 'examples/import-l_simp_chinese.yml'), 'utf8'),
    'localisation/english/sample_l_english.yml': fs.readFileSync(path.join(root, 'examples/import-l_english.yml'), 'utf8')
  };
}
function reject(files, code, setup) {
  if (setup) setup(files);
  const result = N.inspectNativeFiles(files);
  assert.equal(result.ok, false, JSON.stringify(result));
  assert.equal(result.project, null);
  assert.equal(result.engineVerified, false);
  assert.ok(result.errors.length || result.unsupported.length, JSON.stringify(result));
  if (code) assert.ok([...result.errors, ...result.unsupported].some(x => x.code === code), JSON.stringify([...result.errors, ...result.unsupported]));
  return result;
}
function valid() { const r = N.inspectNativeFiles(fixture()); assert.equal(r.ok, true, JSON.stringify(r)); return r; }

test('hand-authored native tree, ideas and bilingual localization import', () => {
  const r = valid(), p = r.project;
  assert.equal(p.tag, 'GER'); assert.equal(p.trees[0].id, 'sample_tree');
  assert.equal(p.trees[0].nodes.length, 3); assert.equal(p.trees[0].nodes[2].prerequisites[0].join(','), 'sample_a,sample_b');
  assert.deepEqual(p.trees[0].nodes[0].exclusive, ['sample_b']);
  assert.deepEqual(p.trees[0].nodes[0].effects.map(x => x.type), ['politicalPower','stability','addIdea','resource']);
  assert.deepEqual(p.ideas.map(x => x.id), ['sample_spirit','sample_spirit_2']);
  assert.equal(r.engineVerified, false);
});
test('round trip compiler output through parser preserves project semantics', () => {
  const original = valid().project, generated = F.compileProject(original);
  const imported = N.inspectNativeFiles(generated.files);
  assert.equal(imported.ok, true, JSON.stringify(imported));
  assert.deepEqual(imported.project, original);
});
test('browser UMD consumes same-realm core without CommonJS', () => {
  const context = { console }; context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'native-workspace.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'core.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'native-import.js'), 'utf8'), context);
  const r = context.FocusForgeNative.inspectNativeFiles(fixture());
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.project.tag, 'GER');
});
test('BOM and comments accepted on valid localization/script files', () => {
  const files = fixture(); files['localisation/english/sample_l_english.yml'] = '\ufeff' + files['localisation/english/sample_l_english.yml'].replace('l_english:', 'l_english: # header');
  assert.equal(N.inspectNativeFiles(files).ok, true);
});
test('truncated block rejected with line-aware diagnostic', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace(/\}\s*$/, ''); const r = reject(f, 'truncated_block'); assert.ok(r.errors[0].line > 0); });
test('malformed operator/value rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('cost = 10', 'cost = = 10'); reject(f, 'syntax'); });
test('unknown native file rejected instead of silently dropped', () => reject({ ...fixture(), 'common/events/sample.txt': 'add_political_power = 1' }, 'unsupported_file'));
test('unknown focus field rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('id = sample_a', 'id = sample_a\nraw_script = { add_ideas = sample_spirit }'); reject(f, 'unsupported_field'); });
test('unknown effect rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('add_stability = 0.1', 'damage_building = { type = industrial_complex }'); reject(f, 'unsupported_effect'); });
test('non-tool selector is refused', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('factor = 10', 'factor = 20'); reject(f, 'selector'); });
test('second selector tree is refused', () => { const f = fixture(); f['common/national_focus/second.txt'] = f['common/national_focus/sample.txt']; reject(f, 'tree_count'); });
test('duplicate native scalar rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('x = 0\n    y = 0', 'x = 0\n    x = 1\n    y = 0'); reject(f, 'duplicate_field'); });
test('duplicate localization key across files rejected', () => { const f = fixture(); f['localisation/simp_chinese/another.yml'] = 'l_simp_chinese:\n sample_a:0 "重复"\n'; reject(f, 'duplicate_localisation'); });
test('unowned localization key rejected', () => { const f = fixture(); f['localisation/english/sample_l_english.yml'] += 'orphan:0 "Orphan"\n'; reject(f, 'unowned_localisation'); });
test('localization escape refused, not normalized', () => { const f = fixture(); f['localisation/english/sample_l_english.yml'] = f['localisation/english/sample_l_english.yml'].replace('Civic Agreement', 'Civic\\q'); reject(f, 'localisation_escape'); });
test('dangling prerequisite fails core graph validation', () => { const f = fixture(); const key='common/national_focus/sample.txt', before=f[key]; f[key]=before.replace('prerequisite = { focus = sample_a focus = sample_b }', 'prerequisite = { focus = sample_a focus = missing_focus }'); assert.notEqual(f[key],before); reject(f, 'core_validation'); });
test('unknown idea modifier rejected', () => { const f = fixture(); f['common/ideas/sample.txt'] = f['common/ideas/sample.txt'].replace('stability_factor = 0.1', 'fake_modifier = 0.1'); reject(f, 'unsupported_field'); });
test('unmatched resource state ownership guard rejected', () => { const f = fixture(), key = 'common/national_focus/sample.txt', before = f[key]; f[key] = before.replace('owns_state = 1 controls_state = 1', 'owns_state = 1 controls_state = 2'); assert.notEqual(f[key], before); reject(f, 'resource_guard'); });
test('unmatched selection marker/ID rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] = f['common/national_focus/sample.txt'].replace('has_country_flag = ff_demo_sample_a_selected', 'has_country_flag = ff_other_sample_a_selected'); reject(f, 'selection_guard'); });
test('tampered embedded compiler file rejected', () => { const g = F.compileProject(valid().project), f = { ...g.files }; const key = Object.keys(f).find(k => k.endsWith('.txt') && k.includes('/national_focus/')); f[key] += '\n# tampered\n'; reject(f, 'package_mismatch'); });
test('embedded package refuses extra file', () => { const f = { ...F.compileProject(valid().project).files, 'README-user.txt': 'not generated' }; reject(f, 'package_extra'); });
test('project options cannot override identity on embedded import', () => { const f = F.compileProject(valid().project).files; const r = N.inspectNativeFiles(f, { id: 'other_project' }); assert.equal(r.ok, false); assert.equal(r.errors[0].code, 'id_mismatch'); });
test('path traversal rejected', () => reject({ ...fixture(), '../outside.txt': 'x' }, 'unsafe_path'));
test('absolute path and Windows-only syntax rejected', () => { reject({ ...fixture(), 'C:/escape.txt': 'x' }, 'unsafe_path'); reject({ ...fixture(), 'common\\events.txt': 'x' }, 'unsafe_path'); });
test('prototype path and dangerous identifier rejected', () => { const f = fixture(); Object.defineProperty(f, '__proto__', { value: 'bad', enumerable: true }); reject(f, 'unsafe_path'); const g=fixture(); g['common/national_focus/sample.txt']=g['common/national_focus/sample.txt'].replace('id = sample_a','id = constructor'); reject(g,'identifier'); });
test('accessor file entries rejected without invoking getter', () => { const f = fixture(), p = 'common/events/lazy.txt'; let hit = false; Object.defineProperty(f, p, { enumerable: true, get() { hit = true; throw Error('getter called'); } }); reject(f, 'accessor'); assert.equal(hit, false); });
test('non-text file values rejected', () => reject({ ...fixture(), 'localisation/english/extra.yml': new Uint8Array([1,2]) }, 'file_type'));
test('unknown and accessor option fields rejected', () => { const p = Object.defineProperty({}, 'tag', { enumerable:true, get(){ throw Error('getter called'); } }); assert.equal(N.inspectNativeFiles(fixture(), p).ok, false); assert.equal(N.inspectNativeFiles(fixture(), { overwrite:true }).ok, false); });
test('unclosed quoted string rejected', () => { const f = fixture(); f['common/national_focus/sample.txt'] += '\nlabel = "unterminated'; reject(f, 'truncated_string'); });
test('32-level block boundary parsed, 33-level rejected', () => {
  const nested=depth=>'x = { '.repeat(depth)+'a = yes'+' }'.repeat(depth);
  const files=depth=>({'common/national_focus/a.txt':nested(depth), 'localisation/english/a.yml':'l_english:\n', 'localisation/simp_chinese/a.yml':'l_simp_chinese:\n'});
  reject(files(32),'unsupported_root');
  reject(files(33),'limit_depth');
});
test('file-count limit is enforced before parsing', () => { const f=fixture(); for(let i=0;i<125;i++)f[`x${i}.txt`]='x'; const r=reject(f,'limit_files'); assert.equal(r.sourceFiles.length,0); });
test('single-file size limit is enforced', () => { const f=fixture(); f['common/national_focus/sample.txt']='x'.repeat(N.limits.perFile+1); reject(f,'limit_file'); });
test('legacy schema 1 embedded package imports exactly and still rejects tampering', () => {
  const original = valid().project; original.schemaVersion = 1; delete original.nativeFiles;
  const generated = F.compileProject(original), imported = N.inspectNativeFiles(generated.files);
  assert.equal(imported.ok, true, JSON.stringify(imported));
  assert.deepEqual(imported.project, original); assert.equal(imported.project.schemaVersion, 1);
  assert.equal(Object.hasOwn(imported.project, 'nativeFiles'), false);
  const key = Object.keys(generated.files).find(k => k.includes('/national_focus/'));
  reject({ ...generated.files, [key]: generated.files[key] + '\n# changed legacy package\n' }, 'package_mismatch');
  reject({ ...generated.files, 'events/unaccounted.txt': 'country_event = { id = demo.1 }' }, 'package_extra');
});
console.log(`PASS ${passed} native-import tests; engineVerified=false`);
