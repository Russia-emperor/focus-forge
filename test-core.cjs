'use strict';
// Zero-package Node test runner. No game writes, network, engine or UI required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const F = require('./core.js');
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('PASS ' + name); } catch (error) { console.error('FAIL ' + name); throw error; } }
const clone = value => JSON.parse(JSON.stringify(value));
function base() {
  const p = F.createProject({ id: 'demo', name: '中文工程 "测试"', tag: 'GER', treeId: 'demo_tree' });
  F.addFocus(p, { id: 'demo_root', name: '统一', en: 'Unity', description: '第一行\n第二行 "引号" \\ 路径', descriptionEn: 'One\nTwo', x: 0, y: 0 });
  F.addFocus(p, { id: 'demo_a', name: '路线甲', x: -1, y: 1, prerequisites: [['demo_root']] });
  F.addFocus(p, { id: 'demo_b', name: '路线乙', x: 1, y: 1, prerequisites: [['demo_root']] });
  return p;
}
function reject(mutator, code) {
  const p = base(); mutator(p);
  const result = F.validateProject(p);
  assert.equal(result.ok, false, JSON.stringify(p));
  assert.ok(result.errors.length);
  assert.ok(result.errors.every(e => typeof e.path === 'string' && typeof e.code === 'string' && typeof e.message === 'string'));
  if (code) assert.ok(result.errors.some(e => e.code === code), JSON.stringify(result.errors));
  assert.throws(() => F.compileProject(p), e => e instanceof Error && Array.isArray(e.issues) && e.issues.length > 0);
}
function fixture() {
  const p = base();
  p.notes = '工程备注不得作为脚本执行';
  p.ideas = [
    { id: 'demo_spirit', name: '协作精神', description: '精神说明', modifiers: [{ key: 'political_power_gain', value: 0.5 }, { key: 'research_speed_factor', value: 0.1 }] },
    { id: 'demo_spirit_2', name: '改进精神', description: '', modifiers: [{ key: 'stability_factor', value: 0.05 }] }
  ];
  p.templates = [{ id: 'demo_division', name: '步兵 "编制" \\ 一', regiments: [{ unit: 'infantry', x: 0, y: 0 }, { unit: 'infantry', x: 0, y: 1 }, { unit: 'artillery_brigade', x: 1, y: 0 }], support: [{ unit: 'engineer', x: 0, y: 0 }] }];
  p.trees[0].nodes[0].selectEffects = [{ type: 'politicalPower', value: -25 }];
  p.trees[0].nodes[0].notes = 'NOT_SCRIPT = { add_political_power = 999999 }';
  p.trees[0].nodes[1].available = [
    { type: 'politicalPower', op: '>=', value: 50 }, { type: 'stability', op: '<=', value: 0.9 },
    { type: 'warSupport', op: '=', value: 0.5 }, { type: 'date', op: '>=', value: '1936.1.1' },
    { type: 'hasIdea', ideaId: 'demo_spirit' }, { type: 'controlsState', stateId: 64 },
    { type: 'hasWar', value: false }, { type: 'hasCompletedFocus', focusId: 'demo_root' }
  ];
  p.trees[0].nodes[1].effects = [
    { type: 'politicalPower', value: 125 }, { type: 'stability', value: 0.05 }, { type: 'warSupport', value: 0.03 },
    { type: 'resource', stateId: 64, resource: 'steel', amount: 12 },
    { type: 'addIdea', ideaId: 'demo_spirit' }, { type: 'removeIdea', ideaId: 'demo_spirit' },
    { type: 'swapIdea', fromId: 'demo_spirit', toId: 'demo_spirit_2' },
    { type: 'createDivision', templateId: 'demo_division', stateId: 64, name: '第一 "志愿" 师 \\ 中文' }
  ];
  p.trees[0].nodes[2].effects = [{ type: 'createDivision', templateId: 'demo_division', stateId: 65, name: '第二师' }];
  return p;
}
// Independent structural Clausewitz subset reader, not a game parser or engine verifier.
function parse(text) {
  let index = 0;
  const tokens = [];
  while (index < text.length) {
    const c = text[index];
    if (/\s/.test(c) || c === '\ufeff') { index++; continue; }
    if (c === '#') { while (index < text.length && text[index] !== '\n') index++; continue; }
    if (c === '"') {
      index++; let value = '', ended = false;
      while (index < text.length) {
        const ch = text[index++];
        if (ch === '"') { ended = true; break; }
        if (ch === '\\') { const escaped = text[index++]; assert.notEqual(escaped, undefined); value += escaped === 'n' ? '\n' : escaped; }
        else value += ch;
      }
      assert.ok(ended, 'unclosed quoted string'); tokens.push({ value, quoted: true }); continue;
    }
    if ('{}=<>'.includes(c)) { tokens.push({ value: c }); index++; continue; }
    const start = index;
    while (index < text.length && !/[\s{}=<>"#]/.test(text[index])) index++;
    assert.ok(index > start, 'unexpected token'); tokens.push({ value: text.slice(start, index) });
  }
  let ti = 0;
  function entries(nested) {
    const result = [];
    while (ti < tokens.length && tokens[ti].value !== '}') {
      const key = tokens[ti++].value, op = tokens[ti++]?.value;
      assert.ok(['=', '<', '>'].includes(op), 'bad operator after ' + key + ': ' + op);
      const value = tokens[ti++]; assert.ok(value, 'missing value');
      result.push({ key, op, value: value.value === '{' && !value.quoted ? entries(true) : value.value });
    }
    if (nested) assert.equal(tokens[ti++]?.value, '}', 'missing closing brace');
    return result;
  }
  const result = entries(false); assert.equal(ti, tokens.length, 'trailing close brace'); return result;
}
const all = (entries, key) => entries.filter(e => e.key === key);
const one = (entries, key) => { const found = all(entries, key); assert.equal(found.length, 1, key + ' cardinality'); return found[0].value; };
const find = (entries, key) => entries.find(e => e.key === key)?.value;
function descend(entries, key) { return entries.flatMap(e => (e.key === key ? [e] : []).concat(Array.isArray(e.value) ? descend(e.value, key) : [])); }
function unzip(bytes) {
  const b = Buffer.from(bytes);
  const end = b.length - 22; assert.equal(b.readUInt32LE(end), 0x06054b50);
  assert.equal(b.readUInt16LE(end + 4), 0); assert.equal(b.readUInt16LE(end + 6), 0);
  const count = b.readUInt16LE(end + 10); assert.equal(count, b.readUInt16LE(end + 8));
  const centralStart = b.readUInt32LE(end + 16), centralSize = b.readUInt32LE(end + 12);
  assert.equal(centralStart + centralSize, end); assert.equal(b.readUInt16LE(end + 20), 0);
  let at = centralStart, localEnd = 0;
  const files = Object.create(null), decoder = new TextDecoder('utf-8', { fatal: true });
  function crc32Independent(data) {
    let crc = -1;
    for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; }
    return (crc ^ -1) >>> 0;
  }
  for (let i = 0; i < count; i++) {
    assert.equal(b.readUInt32LE(at), 0x02014b50); assert.equal(b.readUInt16LE(at + 8), 0x0800); assert.equal(b.readUInt16LE(at + 10), 0);
    const crc = b.readUInt32LE(at + 16), size = b.readUInt32LE(at + 24), nameSize = b.readUInt16LE(at + 28), local = b.readUInt32LE(at + 42);
    assert.equal(b.readUInt32LE(at + 20), size); assert.equal(b.readUInt16LE(at + 30), 0); assert.equal(b.readUInt16LE(at + 32), 0);
    const nameBytes = b.subarray(at + 46, at + 46 + nameSize), name = decoder.decode(nameBytes);
    assert.equal(local, localEnd); assert.equal(b.readUInt32LE(local), 0x04034b50);
    assert.equal(b.readUInt16LE(local + 6), 0x0800); assert.equal(b.readUInt16LE(local + 8), 0);
    assert.equal(b.readUInt32LE(local + 14), crc); assert.equal(b.readUInt32LE(local + 18), size); assert.equal(b.readUInt32LE(local + 22), size);
    assert.equal(b.readUInt16LE(local + 26), nameSize); assert.equal(b.readUInt16LE(local + 28), 0);
    assert.deepEqual(b.subarray(local + 30, local + 30 + nameSize), nameBytes);
    const content = b.subarray(local + 30 + nameSize, local + 30 + nameSize + size);
    assert.equal(crc32Independent(content), crc, 'CRC: ' + name);
    assert.ok(!Object.hasOwn(files, name)); files[name] = content;
    localEnd = local + 30 + nameSize + size; at += 46 + nameSize;
  }
  assert.equal(at, end); assert.equal(localEnd, centralStart); return files;
}

test('browser global + CommonJS share the same frozen API', () => {
  assert.equal(globalThis.FocusForge, F); assert.ok(Object.isFrozen(F)); assert.ok(Object.isFrozen(F.catalogs.effects[0].fields));
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'native-workspace.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8'), sandbox);
  assert.equal(typeof sandbox.FocusForge.compileProject, 'function');
  const result = vm.runInNewContext("(() => { const p=FocusForge.createProject({id:'browser',name:'浏览器',tag:'USA'}); FocusForge.addFocus(p); return {ok:FocusForge.validateProject(p).ok, zip:Array.from(FocusForge.zipStore({'中文.txt':'你好🧭'}))}; })()", sandbox);
  assert.equal(result.ok, true); assert.equal(unzip(Uint8Array.from(result.zip))['中文.txt'].toString('utf8'), '你好🧭');
});
test('exact default project and detached mutable addFocus', () => {
  const p = F.createProject({ id: 'demo', name: '工程', tag: 'U05', treeId: 'my_tree' });
  assert.deepEqual(p, { schemaVersion: 2, id: 'demo', name: '工程', tag: 'U05', notes: '', trees: [{ id: 'my_tree', name: '工程', nodes: [] }], ideas: [], templates: [], nativeFiles: [] });
  const effects = [], node = F.addFocus(p, { effects }); effects.push({ type: 'politicalPower', value: 5 });
  assert.equal(node, p.trees[0].nodes[0]); assert.equal(node.effects.length, 0); assert.equal(node.cost, 10); assert.equal(node.icon, 'GFX_goal_generic_national_unity');
  assert.deepEqual(Object.keys(node).sort(), ['id', 'name', 'en', 'description', 'descriptionEn', 'x', 'y', 'cost', 'icon', 'prerequisites', 'exclusive', 'available', 'selectEffects', 'effects', 'notes'].sort());
});
test('empty tree saves with warning but compilation gives actionable issues', () => {
  const p = F.createProject(); const checked = F.validateProject(p); assert.equal(checked.ok, true); assert.ok(checked.warnings.some(w => w.code === 'empty_tree'));
  assert.throws(() => F.compileProject(p), e => e.issues[0].code === 'empty_tree' && /Add at least one/.test(e.issues[0].message));
});
test('full typed fixture is valid and compiler does not mutate it', () => {
  const p = fixture(), before = clone(p); assert.deepEqual(F.validateProject(p).errors, []); const c = F.compileProject(p); assert.deepEqual(p, before); assert.equal(c.engineVerified, false); assert.ok(c.warnings.some(w => w.code === 'spawn_not_training'));
});
test('finite exact field sets reject unknown fields at every depth', () => {
  for (const mutate of [p => p.raw = 'evil', p => p.trees[0].raw = {}, p => p.trees[0].nodes[0].script = 'evil', p => p.trees[0].nodes[0].effects.push({ type: 'politicalPower', value: 1, script: 'evil' }), p => p.ideas.push({ id: 'idea', name: 'I', description: '', modifiers: [], raw: '' }), p => p.templates.push({ id: 't', name: 'T', regiments: [{ unit: 'infantry', x: 0, y: 0, raw: 'x' }], support: [] })]) reject(mutate, 'unknown');
  assert.throws(() => F.createProject({ raw: '' }), e => e.issues[0].code === 'unknown');
});
test('unknown action/condition/modifier/unit/icon/resource are refused', () => {
  reject(p => p.trees[0].nodes[0].effects.push({ type: 'raw', value: 'add_stability=9' }), 'unknown_type');
  reject(p => p.trees[0].nodes[0].available.push({ type: 'eval', value: 'yes' }), 'unknown_type');
  reject(p => p.ideas.push({ id: 'idea', name: 'I', description: '', modifiers: [{ key: 'unknown', value: 1 }] }), 'enum');
  reject(p => p.templates.push({ id: 't', name: 'T', regiments: [{ unit: 'raw', x: 0, y: 0 }], support: [] }), 'enum');
  reject(p => p.trees[0].nodes[0].icon = 'GFX_unreviewed', 'enum');
  reject(p => p.trees[0].nodes[0].effects.push({ type: 'resource', stateId: 1, resource: 'money', amount: 2 }), 'enum');
});
test('numbers are finite typed bounded and integer where needed', () => {
  for (const value of [NaN, Infinity, -Infinity, '10', null, 101]) reject(p => p.trees[0].nodes[0].cost = value);
  for (const value of [0, -1, 1.2, 100000, '64']) reject(p => p.trees[0].nodes[0].effects.push({ type: 'resource', stateId: value, resource: 'steel', amount: 1 }));
  reject(p => p.trees[0].nodes[0].effects.push({ type: 'stability', value: 1.1 }), 'range');
  const p = base(); p.trees[0].nodes[0].cost = 0; assert.equal(F.validateProject(p).ok, true);
});
test('wrong shapes missing fields versions tags IDs controls and surrogates fail closed', () => {
  for (const value of [null, [], '', 1]) assert.equal(F.validateProject(value).ok, false);
  reject(p => delete p.notes, 'required'); reject(p => p.schemaVersion = 3, 'version');
  for (const tag of ['ger', 'G', 'GERR', '../', '中US']) reject(p => p.tag = tag, 'tag');
  for (const id of ['1bad', '../bad', 'a} b', 'a'.repeat(65)]) reject(p => p.trees[0].nodes[0].id = id, 'id');
  reject(p => p.name = '\u0000', 'text'); reject(p => p.name = '\ud800', 'text'); reject(p => p.trees = [], 'cardinality');
  reject(p => p.trees.push(clone(p.trees[0])), 'range'); reject(p => p.trees[0].nodes[0].available.push({ type: 'hasWar', value: 'yes' }), 'type');
});
test('valid dates and comparison enums only', () => {
  for (const date of ['1936.2.30', '1935.2.29', '0000.1.1', '1936.13.1', '1936.1.0', '1936.1.1.1', '1936.1.1 }']) reject(p => p.trees[0].nodes[0].available.push({ type: 'date', op: '>=', value: date }), 'date');
  const p = base(); p.trees[0].nodes[0].available.push({ type: 'date', op: '<', value: '1936.2.29' }); assert.equal(F.validateProject(p).ok, true);
  reject(p => p.trees[0].nodes[0].available.push({ type: 'date', op: '!=', value: '1936.1.1' }), 'enum');
});
test('duplicate IDs and generated localisation key collisions fail', () => {
  reject(p => p.trees[0].nodes[1].id = 'demo_root', 'duplicate');
  reject(p => p.ideas.push({ id: 'demo_root_desc', name: 'I', description: '', modifiers: [] }), 'localisation_collision');
});
test('all focus idea and template references are closed', () => {
  for (const effect of [{ type: 'addIdea', ideaId: 'missing' }, { type: 'removeIdea', ideaId: 'missing' }, { type: 'swapIdea', fromId: 'missing', toId: 'missing2' }, { type: 'createDivision', templateId: 'missing', stateId: 1, name: 'A' }]) reject(p => p.trees[0].nodes[0].effects.push(effect), 'missing_reference');
  reject(p => p.trees[0].nodes[1].prerequisites = [['missing']], 'missing_reference');
  reject(p => p.trees[0].nodes[1].available = [{ type: 'hasCompletedFocus', focusId: 'missing' }], 'missing_reference');
  reject(p => p.trees[0].nodes[1].available = [{ type: 'hasIdea', ideaId: 'missing' }], 'missing_reference');
  reject(p => p.trees[0].nodes[0].exclusive = ['missing'], 'missing_reference');
});
test('DAG cycle self dependencies empty OR and duplicate refs fail', () => {
  reject(p => p.trees[0].nodes[0].prerequisites = [['demo_a']], 'cycle');
  reject(p => p.trees[0].nodes[0].prerequisites = [['demo_root']], 'self_reference');
  reject(p => p.trees[0].nodes[0].available = [{ type: 'hasCompletedFocus', focusId: 'demo_root' }], 'self_reference');
  reject(p => p.trees[0].nodes[1].prerequisites = [[]], 'empty');
  reject(p => p.trees[0].nodes[1].prerequisites = [['demo_root', 'demo_root']], 'duplicate');
});
test('exclusion symmetry and impossible mandatory prerequisite paths fail', () => {
  reject(p => p.trees[0].nodes[1].exclusive = ['demo_b'], 'asymmetric_exclusion');
  reject(p => { p.trees[0].nodes[0].exclusive = ['demo_a']; p.trees[0].nodes[1].exclusive = ['demo_root']; }, 'unreachable');
});
test('AND-of-OR solver rejects incompatible choices and accepts viable alternatives', () => {
  const p = base(); F.addFocus(p, { id: 'demo_c', x: 3, y: 0 }); F.addFocus(p, { id: 'demo_target', prerequisites: [['demo_a', 'demo_b'], ['demo_c']], x: 0, y: 3 });
  p.trees[0].nodes[1].exclusive = ['demo_c']; p.trees[0].nodes[2].exclusive = ['demo_c']; p.trees[0].nodes[3].exclusive = ['demo_a', 'demo_b'];
  assert.ok(F.validateProject(p).errors.some(e => e.code === 'unreachable'));
  p.trees[0].nodes[2].exclusive = []; p.trees[0].nodes[3].exclusive = ['demo_a']; assert.equal(F.validateProject(p).ok, true);
  const output = F.compileProject(p).files['focus_forge_demo/common/national_focus/focus_forge_demo.txt'];
  const target = all(one(parse(output), 'focus_tree'), 'focus').map(e => e.value).find(e => one(e, 'id') === 'demo_target');
  assert.deepEqual(all(target, 'prerequisite').map(e => all(e.value, 'focus').map(f => f.value)), [['demo_a', 'demo_b'], ['demo_c']]);
});
test('template slot kinds groups duplicates and support bounds fail closed', () => {
  const p = fixture(); assert.equal(F.validateProject(p).ok, true);
  for (const mutate of [t => t.regiments = [], t => t.regiments[0].unit = 'engineer', t => t.support[0].unit = 'infantry', t => t.regiments[0].x = 5, t => t.support[0].x = 1, t => t.regiments.push({ unit: 'infantry', x: 0, y: 0 }), t => t.regiments.push({ unit: 'cavalry', x: 0, y: 2 }), t => t.support.push({ unit: 'engineer', x: 0, y: 1 })]) {
    const draft = clone(p); mutate(draft.templates[0]); assert.equal(F.validateProject(draft).ok, false);
  }
});
test('failed addFocus is atomic and invalid preexisting drafts are refused', () => {
  const p = base(), before = clone(p); assert.throws(() => F.addFocus(p, { id: 'demo_root' })); assert.deepEqual(p, before);
  p.templates.push({ id: 'empty', name: 'Empty', regiments: [], support: [] }); assert.throws(() => F.addFocus(p));
});
test('accessor and sparse array data fail without invoking accessors', () => {
  const p = base(); let invoked = 0; Object.defineProperty(p, 'name', { get() { invoked++; return 'BAD'; }, enumerable: true });
  assert.equal(F.validateProject(p).ok, false); assert.equal(invoked, 0);
  reject(p => { p.trees[0].nodes[0].effects.length = 1; }, 'type');
});
test('native country selector cannot select an unrelated country', () => {
  const c = F.compileProject(fixture()), focus = one(parse(c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt']), 'focus_tree');
  const country = one(focus, 'country'); assert.equal(one(country, 'factor'), '10');
  const modifiers = all(country, 'modifier').map(e => e.value);
  assert.ok(modifiers.some(m => find(m, 'add') === '100' && find(m, 'tag') === 'GER'));
  assert.ok(modifiers.some(m => find(m, 'factor') === '0' && find(one(m, 'NOT'), 'tag') === 'GER'));
  assert.equal(one(focus, 'default'), 'no'); assert.equal(one(focus, 'reset_on_civilwar'), 'no');
});
test('native trigger comparison names and inclusive/equality lowering are structural', () => {
  const c = F.compileProject(fixture()), tree = one(parse(c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt']), 'focus_tree');
  const node = all(tree, 'focus').map(e => e.value).find(e => one(e, 'id') === 'demo_a'), available = one(node, 'available');
  const pp = descend(available, 'has_political_power'); assert.equal(pp.length, 1); assert.equal(pp[0].op, '<'); assert.equal(pp[0].value, '50');
  assert.ok(descend(available, 'has_stability').some(e => e.op === '>' && e.value === '0.9'));
  assert.equal(descend(available, 'has_war_support').length, 2); assert.ok(descend(available, 'date').some(e => e.op === '<' && e.value === '1936.1.1'));
  assert.equal(one(available, 'has_war'), 'no'); assert.equal(one(available, 'controls_state'), '64');
  assert.equal(descend(available, 'political_power').length, 0); assert.equal(descend(available, 'stability').length, 0);
});
test('native national spirits are country idea definitions with reviewed modifiers', () => {
  const c = F.compileProject(fixture()), country = one(one(parse(c.files['focus_forge_demo/common/ideas/focus_forge_demo.txt']), 'ideas'), 'country');
  const spirit = one(country, 'demo_spirit'); assert.equal(one(one(spirit, 'allowed'), 'tag'), 'GER'); assert.equal(one(spirit, 'removal_cost'), '-1');
  assert.equal(one(one(spirit, 'modifier'), 'political_power_gain'), '0.5'); assert.equal(one(one(spirit, 'modifier'), 'research_speed_factor'), '0.1');
  const focus = parse(c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt']); const swap = descend(focus, 'swap_ideas')[0].value;
  assert.equal(one(swap, 'remove_idea'), 'demo_spirit'); assert.equal(one(swap, 'add_idea'), 'demo_spirit_2');
});
test('native state resource and division effects have owned+controlled guards and scoped owners', () => {
  const p = fixture(), c = F.compileProject(p), ast = parse(c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt']);
  const guarded = descend(ast, 'if').map(e => e.value).filter(e => descend(e, 'create_unit').length || descend(e, 'add_resource').length);
  assert.equal(guarded.length, 3);
  for (const block of guarded) { const limit = one(block, 'limit'); assert.equal(one(limit, 'owns_state'), one(limit, 'controls_state')); }
  const resource = descend(ast, 'add_resource')[0].value; assert.equal(one(resource, 'type'), 'steel'); assert.equal(one(resource, 'amount'), '12');
  const units = descend(ast, 'create_unit').map(e => e.value); assert.equal(units.length, 2);
  for (const unit of units) { assert.equal(one(unit, 'owner'), 'ROOT'); const embedded = parse(one(unit, 'division')); assert.equal(one(embedded, 'start_equipment_factor'), '0'); assert.equal(one(embedded, 'start_experience_factor'), '0'); assert.ok(one(embedded, 'division_template').endsWith('[FF:demo:demo_division]')); }
  assert.equal(one(parse(one(units[0], 'division')), 'name'), p.trees[0].nodes[1].effects.at(-1).name);
});
test('template defined exactly once in flagged initializer before every generated create_unit', () => {
  const c = F.compileProject(fixture()), ast = parse(c.files['focus_forge_demo/common/scripted_effects/focus_forge_demo_templates.txt']);
  const init = one(ast, 'ff_demo_demo_division_ensure_template'), guard = one(init, 'if');
  assert.equal(one(one(one(guard, 'limit'), 'NOT'), 'has_country_flag'), 'ff_demo_demo_division_template_defined');
  assert.equal(descend(ast, 'division_template').length, 1); assert.ok(guard.findIndex(e => e.key === 'division_template') < guard.findIndex(e => e.key === 'set_country_flag'));
  const template = one(guard, 'division_template'); assert.equal(one(template, 'is_locked'), 'no'); assert.equal(all(one(template, 'regiments'), 'infantry').length, 2); assert.equal(all(one(template, 'support'), 'engineer').length, 1);
  const focus = parse(c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt']);
  for (const e of descend(focus, 'if').filter(e => descend(e.value, 'create_unit').length)) assert.ok(e.value.findIndex(e => e.key === 'ff_demo_demo_division_ensure_template') < e.value.findIndex(e => /^\d+$/.test(e.key)));
});
test('selection effects are once flagged and notes are not raw scripts', () => {
  const c = F.compileProject(fixture()), text = c.files['focus_forge_demo/common/national_focus/focus_forge_demo.txt'], ast = parse(text);
  assert.equal(descend(ast, 'NOT_SCRIPT').length, 0); assert.equal(descend(ast, 'add_political_power').some(e => e.value === '999999'), false);
  const select = one(descend(ast, 'select_effect')[0].value, 'if'); assert.equal(one(one(one(select, 'limit'), 'NOT'), 'has_country_flag'), 'ff_demo_demo_root_selected'); assert.equal(one(select, 'set_country_flag'), 'ff_demo_demo_root_selected');
  assert.ok(c.files['focus_forge_demo/focus-forge-project.json'].includes('NOT_SCRIPT'));
});
test('localisation has UTF-8 BOM both languages escaped quotes and no raw newlines', () => {
  const p = fixture(), c = F.compileProject(p);
  for (const language of ['simp_chinese', 'english']) {
    const s = c.files['focus_forge_demo/localisation/' + language + '/focus_forge_demo_l_' + language + '.yml'];
    assert.ok(s.startsWith('\ufeffl_' + language + ':\n')); assert.equal(Buffer.from(s).subarray(0, 3).toString('hex'), 'efbbbf');
    for (const line of s.trimEnd().split('\n').slice(1)) assert.match(line, /^ [A-Za-z][A-Za-z0-9_]*:0 "(?:[^"\\]|\\.)*"$/u);
    assert.ok(s.includes('demo_root:0 "' + (language === 'english' ? 'Unity' : '统一') + '"'));
  }
  assert.ok(c.files['focus_forge_demo/localisation/simp_chinese/focus_forge_demo_l_simp_chinese.yml'].includes('第一行\\n第二行 \\"引号\\" \\\\ 路径'));
});
test('safe folder wrapper descriptors dependency manifest README and project save all included', () => {
  const p = fixture(), c = F.compileProject(p), external = c.files['focus_forge_demo.mod'], internal = c.files['focus_forge_demo/descriptor.mod'];
  assert.ok(external.endsWith('path="mod/focus_forge_demo"\n')); assert.equal(internal.includes('path='), false); assert.ok(internal.includes('supported_version="1.20.*"'));
  assert.equal(Object.keys(c.files).some(k => k.startsWith('common/')), false);
  assert.deepEqual(JSON.parse(c.files['focus_forge_demo/focus-forge-project.json']), p);
  const d = JSON.parse(c.files['focus_forge_demo/focus-forge-dependencies.json']); assert.equal(d.engineVerified, false); assert.deepEqual(d.stateIds, [64, 65]); assert.ok(d.unitKeys.includes('infantry'));
  assert.match(c.files['README-focus-forge.txt'], /NOT real recruitment\/training/); assert.match(c.files['README-focus-forge.txt'], /engineVerified=false/);
});
test('UTF-8 stored ZIP central/local CRC and every exported byte round trip', () => {
  const c = F.compileProject(fixture()), bytes = F.zipStore(c.files); assert.ok(bytes instanceof Uint8Array);
  const parsed = unzip(bytes); assert.deepEqual(Object.keys(parsed).sort(), Object.keys(c.files).sort());
  for (const [name, value] of Object.entries(c.files)) assert.deepEqual(parsed[name], Buffer.from(value, 'utf8'), name);
  assert.deepEqual(F.zipStore(c.files), bytes, 'deterministic archive');
  const special = unzip(F.zipStore({ '中文/🧭.txt': '你好 🧭', 'crc.txt': '123456789', 'binary.dat': Uint8Array.from([0, 255, 128, 42]), 'empty.txt': '' }));
  assert.equal(special['中文/🧭.txt'].toString('utf8'), '你好 🧭'); assert.deepEqual(special['binary.dat'], Buffer.from([0, 255, 128, 42]));
  assert.equal(unzip(F.zipStore({})).constructor, undefined);
});
test('ZIP refuses traversal absolute Windows unsafe paths case collisions and nonbytes', () => {
  for (const key of ['../evil', '/absolute', 'C:/drive', 'x\\y', 'a/../../x', 'a//x', 'a/./x', 'trailing/', 'nul.txt', 'a/CON', 'a /x', 'a./x', 'x:stream', 'a\u0000b']) assert.throws(() => F.zipStore({ [key]: 'x' }), /Unsafe ZIP path/);
  assert.throws(() => F.zipStore({ A: 'a', a: 'b' }), /Duplicate/); assert.throws(() => F.zipStore({ a: 1 }), /ZIP value/);
  assert.throws(() => F.zipStore([]), /plain object/);
});
test('catalog uses native conscription and factory IDs fit their maximum length', () => {
  assert.ok(F.modifiers.some(m => m.key === 'conscription'));
  assert.equal(F.modifiers.some(m => m.key === 'recruitable_population'), false);
  const p = base(); p.ideas.push({ id: 'population_spirit', name: 'P', description: '', modifiers: [{ key: 'conscription', value: 0.01 }] });
  const c = F.compileProject(p); assert.equal(one(one(one(one(parse(c.files['focus_forge_demo/common/ideas/focus_forge_demo.txt']), 'ideas'), 'country'), 'population_spirit'), 'modifier')[0].key, 'conscription');
  reject(p => p.ideas.push({ id: 'bad_population', name: 'P', description: '', modifiers: [{ key: 'recruitable_population', value: 0.01 }] }), 'enum');
  const long = F.createProject({ id: 'a'.repeat(64), tag: 'USA' }); const node = F.addFocus(long); assert.ok(long.trees[0].id.length <= 64); assert.ok(node.id.length <= 64); assert.equal(F.validateProject(long).ok, true);
});
test('native numbers never use scientific notation', () => {
  const p = base(); p.trees[0].nodes[0].effects = [{ type: 'stability', value: 1e-7 }]; const s = F.compileProject(p).files['focus_forge_demo/common/national_focus/focus_forge_demo.txt'];
  assert.ok(s.includes('add_stability = 0.0000001')); assert.equal(s.includes('1e-7'), false);
});
// These hashes were independently generated by the schema 1 compiler from
// v0.2.0-alpha commit 1cddd7253cc84829c29654d1999219a6787da713, using the
// handwritten fixture() above. Baseline core.js SHA-256:
// 53956a8e25c1e0fc710343fa1e8428df7db34a8cde83f2147a4836c4cd9fb005.
// Fixed values keep release tests dependency-free and detect changes to strict
// embedded-package verification without requiring Git or historical source.
test('legacy schema 1 compilation remains byte-identical to v0.2.0-alpha', () => {
  const p = fixture(); p.schemaVersion = 1; delete p.nativeFiles;
  assert.equal(F.validateProject(p).ok, true);
  const expected = {
    'focus_forge_demo/descriptor.mod': 'f712f8c3f8524ed481b64192fdf9ef63cf71b8de9fab49b4a7edbcf29549014d',
    'focus_forge_demo.mod': 'cc9964de539875efa84b1d223e4f99f31b2d7b7adfc59e5660fe5e7ac16ad079',
    'focus_forge_demo/common/national_focus/focus_forge_demo.txt': '6e9b38381884a3f6775de782f300c273cf279d3f494259542df44ad26ec46e3a',
    'focus_forge_demo/common/ideas/focus_forge_demo.txt': '98996a5570fd10a4553b20c0da62fd4033328920d952dd3d870cdbf27bc20777',
    'focus_forge_demo/common/scripted_effects/focus_forge_demo_templates.txt': 'fee877bcf621031d6327c29019d9d3c7c51b488f1922834814ea9cc21e620656',
    'focus_forge_demo/localisation/simp_chinese/focus_forge_demo_l_simp_chinese.yml': '51034986ff35410bf5722a808e19a60becca646bbd2a9817a9b32bf28c617a64',
    'focus_forge_demo/localisation/english/focus_forge_demo_l_english.yml': '6a0e560caa72969447948d5e68dbc2e6b31ac2a4c12c379e753b7638a66946a4',
    'focus_forge_demo/focus-forge-project.json': '2569ab73d44ee37956983a04b9da692e773fd2fcffa07468333bd21ce351753f',
    'focus_forge_demo/focus-forge-dependencies.json': '154714ae97f62332f0f9d60c220b7554ed0c3a10e43272cb2b4cc2813e45bb3a',
    'README-focus-forge.txt': 'a613807a03d8f5f7339972db319239e697bf0cb26f5e483ee8f7472ef946eb2f'
  };
  const compiled = F.compileProject(p), sha = value => crypto.createHash('sha256').update(value).digest('hex');
  assert.deepEqual(Object.fromEntries(Object.entries(compiled.files).map(([name, text]) => [name, sha(Buffer.from(text, 'utf8'))])), expected);
  assert.equal(sha(Buffer.from(F.zipStore(compiled.files))), 'abb9b4e1c4b09e4c5660358af9f3454270246e995dab1ab53edc4edc2ffacd49');
  assert.equal(compiled.engineVerified, false);
  const extra = clone(p); extra.nativeFiles = [];
  assert.ok(F.validateProject(extra).errors.some(e => e.code === 'unknown' && e.path === '$.nativeFiles'));
});
console.log('\nFocus Forge core: ' + passed + ' tests passed. Static native/ZIP checks only; engineVerified=false.');
