/* Focus Forge: dependency-free, fail-closed HOI4 focus patch compiler. */
(function (root, factory) {
  'use strict';
  const api = factory(typeof module === 'object' && module.exports ? require('./native-workspace.js') : root.FocusForgeWorkspace);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FocusForge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Workspace) {
  'use strict';
  const SCHEMA_VERSION = 2;
  const field = (key, label, type, extra) => Object.assign({ key, label, type }, extra || {});
  const OPS = ['>=', '>', '<=', '<', '='];
  const resources = [
    ['oil', '石油'], ['aluminium', '铝'], ['rubber', '橡胶'],
    ['tungsten', '钨'], ['steel', '钢'], ['chromium', '铬']
  ].map(([key, label]) => ({ key, label }));
  const modifiers = [
    ['political_power_gain', '每日政治点数', -2, 5, '/日'],
    ['political_power_factor', '政治点数增长', -0.9, 2, '比例'],
    ['stability_factor', '稳定度', -1, 1, '比例'],
    ['war_support_factor', '战争支持度', -1, 1, '比例'],
    ['research_speed_factor', '科研速度', -0.9, 1, '比例'],
    ['industrial_capacity_factory', '军用工厂产出', -0.9, 1, '比例'],
    ['industrial_capacity_dockyard', '海军船坞产出', -0.9, 1, '比例'],
    ['production_speed_buildings_factor', '建造速度', -0.9, 1, '比例'],
    ['consumer_goods_factor', '生活消费品工厂', -0.5, 0.5, '比例'],
    ['army_org_factor', '陆军组织度', -0.9, 1, '比例'],
    ['army_morale_factor', '陆军组织度恢复', -0.9, 1, '比例'],
    ['army_attack_factor', '陆军攻击', -0.9, 1, '比例'],
    ['army_defence_factor', '陆军防御', -0.9, 1, '比例'],
    ['conscription', '适役人口', -0.1, 0.1, '比例'],
    ['training_time_factor', '训练时间', -0.9, 1, '比例'],
    ['supply_consumption_factor', '补给消耗', -0.9, 1, '比例']
  ].map(([key, label, min, max, unit]) => ({ key, label, min, max, unit }));
  const units = [
    ['infantry', '步兵', 'regiment', 'infantry'],
    ['cavalry', '骑兵', 'regiment', 'mobile'],
    ['motorized', '摩托化步兵', 'regiment', 'mobile'],
    ['artillery_brigade', '炮兵营', 'regiment', 'combat_support'],
    ['anti_tank_brigade', '反坦克营', 'regiment', 'combat_support'],
    ['anti_air_brigade', '防空营', 'regiment', 'combat_support'],
    ['engineer', '工兵连', 'support', 'support'],
    ['recon', '骑兵侦察连', 'support', 'support'],
    ['artillery', '支援炮兵', 'support', 'support'],
    ['anti_tank', '支援反坦克', 'support', 'support'],
    ['anti_air', '支援防空', 'support', 'support'],
    ['field_hospital', '野战医院', 'support', 'support'],
    ['logistics_company', '后勤连', 'support', 'support'],
    ['maintenance_company', '维修连', 'support', 'support'],
    ['signal_company', '通信连', 'support', 'support']
  ].map(([key, label, kind, group]) => ({ key, label, kind, group }));
  const icons = [
    ['GFX_goal_generic_national_unity', '国家团结'],
    ['GFX_goal_generic_political_pressure', '政治行动'],
    ['GFX_goal_generic_construct_civ_factory', '民用工业'],
    ['GFX_goal_generic_construct_mil_factory', '军事工业'],
    ['GFX_goal_generic_army_doctrines', '陆军建设'],
    ['GFX_goal_generic_scientific_exchange', '科研合作'],
    ['GFX_goal_generic_trade', '贸易']
  ].map(([key, label]) => ({ key, label }));
  const effects = [
    { type: 'politicalPower', label: '政治点数', category: '国家', fields: [field('value', '变化量', 'number', { min: -2000, max: 2000 })] },
    { type: 'stability', label: '稳定度', category: '国家', fields: [field('value', '变化比例 (0.1 = 10%)', 'number', { min: -1, max: 1 })] },
    { type: 'warSupport', label: '战争支持度', category: '国家', fields: [field('value', '变化比例 (0.1 = 10%)', 'number', { min: -1, max: 1 })] },
    { type: 'resource', label: '州资源', category: '资源', fields: [field('stateId', '州 ID', 'number', { min: 1, max: 99999 }), field('resource', '资源', 'select', { options: resources.map(x => x.key) }), field('amount', '增加量', 'number', { min: 1, max: 1000 })] },
    { type: 'addIdea', label: '添加国家精神', category: '国家精神', fields: [field('ideaId', '国家精神', 'idea')] },
    { type: 'removeIdea', label: '移除国家精神', category: '国家精神', fields: [field('ideaId', '国家精神', 'idea')] },
    { type: 'swapIdea', label: '替换国家精神', category: '国家精神', fields: [field('fromId', '原精神', 'idea'), field('toId', '新精神', 'idea')] },
    { type: 'createDivision', label: '生成师（非训练）', category: '陆军', fields: [field('templateId', '师编制', 'template'), field('stateId', '州 ID', 'number', { min: 1, max: 99999 }), field('name', '部队名称', 'text')] }
  ];
  const conditions = [
    { type: 'politicalPower', label: '政治点数', category: '国家', fields: [field('op', '比较', 'select', { options: OPS }), field('value', '数值', 'number', { min: -2000, max: 2000 })] },
    { type: 'stability', label: '稳定度', category: '国家', fields: [field('op', '比较', 'select', { options: OPS }), field('value', '比例', 'number', { min: 0, max: 1 })] },
    { type: 'warSupport', label: '战争支持度', category: '国家', fields: [field('op', '比较', 'select', { options: OPS }), field('value', '比例', 'number', { min: 0, max: 1 })] },
    { type: 'date', label: '日期', category: '时间', fields: [field('op', '比较', 'select', { options: OPS }), field('value', '日期 YYYY.M.D', 'text')] },
    { type: 'hasIdea', label: '拥有国家精神', category: '国家精神', fields: [field('ideaId', '国家精神', 'idea')] },
    { type: 'controlsState', label: '控制州', category: '领土', fields: [field('stateId', '州 ID', 'number', { min: 1, max: 99999 })] },
    { type: 'hasWar', label: '处于战争', category: '外交', fields: [field('value', '战争状态', 'boolean')] },
    { type: 'hasCompletedFocus', label: '完成国策', category: '国策', fields: [field('focusId', '国策', 'focus')] }
  ];
  const catalogs = { effects, conditions, modifiers, units, resources, icons };
  function freezeDeep(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freezeDeep);
      Object.freeze(value);
    }
    return value;
  }
  freezeDeep(catalogs);
  const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const copy = value => JSON.parse(JSON.stringify(value));
  const projectKeys = ['schemaVersion', 'id', 'name', 'tag', 'notes', 'trees', 'ideas', 'templates'];
  const nodeKeys = ['id', 'name', 'en', 'description', 'descriptionEn', 'x', 'y', 'cost', 'icon', 'prerequisites', 'exclusive', 'available', 'selectEffects', 'effects', 'notes'];
  function invalid(issues, message) {
    const error = new Error(message || ('Focus Forge: invalid project (' + issues.length + ' issue' + (issues.length === 1 ? '' : 's') + ').'));
    error.issues = issues;
    return error;
  }
  function makeNode(project, partial) {
    const existing = new Set(project.trees[0].nodes.map(n => n.id)), prefix = project.id.slice(0, 52);
    let n = existing.size + 1;
    while (existing.has(prefix + '_focus_' + n)) n++;
    return Object.assign({
      id: prefix + '_focus_' + n, name: '新国策 ' + n, en: '', description: '', descriptionEn: '',
      x: 0, y: 0, cost: 10, icon: 'GFX_goal_generic_national_unity', prerequisites: [], exclusive: [],
      available: [], selectEffects: [], effects: [], notes: ''
    }, partial);
  }
  function createProject(options) {
    if (options === undefined) options = {};
    if (!isObject(options)) throw invalid([{ path: '$', code: 'type', message: 'Project options must be an object.' }]);
    const optionIssues = [];
    for (const key of Reflect.ownKeys(options)) {
      const descriptor = Object.getOwnPropertyDescriptor(options, key);
      if (typeof key !== 'string' || !['id', 'name', 'tag', 'treeId'].includes(key)) optionIssues.push({ path: '$.' + String(key), code: 'unknown', message: 'Unknown project option.' });
      if (descriptor.get || descriptor.set) optionIssues.push({ path: '$.' + String(key), code: 'type', message: 'Accessor properties are not JSON data.' });
    }
    if (optionIssues.length) throw invalid(optionIssues);
    const id = own(options, 'id') ? options.id : 'focus_forge';
    const name = own(options, 'name') ? options.name : '新国策工程';
    const result = {
      schemaVersion: SCHEMA_VERSION, id, name, tag: own(options, 'tag') ? options.tag : 'TAG', notes: '',
      trees: [{ id: own(options, 'treeId') ? options.treeId : (typeof id === 'string' ? id.slice(0, 59) + '_tree' : 'invalid_tree'), name, nodes: [] }], ideas: [], templates: [], nativeFiles: []
    };
    const validation = validateProject(result);
    if (!validation.ok) throw invalid(validation.errors);
    return result;
  }
  function addFocus(project, partialNode) {
    if (partialNode === undefined) partialNode = {};
    if (!isObject(partialNode)) throw invalid([{ path: '$.partialNode', code: 'type', message: 'Focus fields must be an object.' }]);
    const before = validateProject(project);
    if (!before.ok) throw invalid(before.errors);
    const node = makeNode(project, partialNode);
    const draft = Object.assign({}, project, { trees: [Object.assign({}, project.trees[0], { nodes: project.trees[0].nodes.concat([node]) })] });
    const after = validateProject(draft);
    if (!after.ok) throw invalid(after.errors);
    // Detach caller-owned arrays: only the project owns the inserted node.
    const inserted = copy(node);
    project.trees[0].nodes.push(inserted);
    return inserted;
  }
  function validateProject(project) { return validateWithProfile(project, false, false); }
  function validateWithProfile(project, legacyStateVerification, legacyCharacterVerification) {
    const errors = [], warnings = [];
    const issue = (path, code, message) => { if (errors.length < 300) errors.push({ path, code, message }); };
    const warn = (path, code, message) => warnings.push({ path, code, message });
    function object(value, path, keys) {
      if (!isObject(value)) { issue(path, 'type', 'Expected a plain JSON object.'); return false; }
      let dataOnly = true;
      for (const key of Reflect.ownKeys(value)) {
        if (typeof key !== 'string' || !keys.includes(key)) issue(path + '.' + String(key), 'unknown', 'Unknown field; raw script and extensions are not accepted.');
        const d = Object.getOwnPropertyDescriptor(value, key);
        if (d && (d.get || d.set)) { issue(path + '.' + String(key), 'type', 'Accessor properties are not JSON data.'); dataOnly = false; }
      }
      for (const key of keys) if (!own(value, key)) issue(path + '.' + key, 'required', 'Required field is missing.');
      return dataOnly;
    }
    function text(value, path, max, nonempty) {
      if (typeof value !== 'string') { issue(path, 'type', 'Expected a string.'); return false; }
      if (value.length > max || (nonempty && !value.trim())) issue(path, 'range', 'String must be ' + (nonempty ? 'nonempty and ' : '') + 'at most ' + max + ' characters.');
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) issue(path, 'text', 'Control characters are not accepted.');
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff) {
          const next = value.charCodeAt(++i);
          if (!(next >= 0xdc00 && next <= 0xdfff)) { issue(path, 'text', 'Unpaired UTF-16 surrogate.'); break; }
        } else if (c >= 0xdc00 && c <= 0xdfff) { issue(path, 'text', 'Unpaired UTF-16 surrogate.'); break; }
      }
      return true;
    }
    function id(value, path) {
      if (typeof value !== 'string' || !IDENTIFIER.test(value)) issue(path, 'id', 'Use 1–64 ASCII letters, digits or underscores, beginning with a letter.');
    }
    function number(value, path, min, max, integer) {
      if (typeof value !== 'number' || !Number.isFinite(value)) issue(path, 'type', 'Expected a finite number.');
      else if (value < min || value > max || (integer && !Number.isInteger(value))) issue(path, 'range', 'Expected ' + (integer ? 'an integer' : 'a number') + ' in [' + min + ', ' + max + '].');
    }
    function list(value, path, max) {
      if (!Array.isArray(value)) { issue(path, 'type', 'Expected an array.'); return false; }
      if (value.length > max) { issue(path, 'range', 'Array exceeds the limit of ' + max + '.'); return false; }
      for (let i = 0; i < value.length; i++) if (!own(value, i)) issue(path + '[' + i + ']', 'type', 'Sparse arrays are not JSON data.');
      for (const key of Reflect.ownKeys(value)) if (key !== 'length' && (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) issue(path + '.' + String(key), 'unknown', 'Array properties are not allowed.');
      return true;
    }
    const version = Object.getOwnPropertyDescriptor(project || {}, 'schemaVersion');
    const current = version && !version.get && !version.set && version.value === 2;
    if (!object(project, '$', current ? projectKeys.concat('nativeFiles') : projectKeys)) return { ok: false, errors, warnings };
    if (![1, 2].includes(project.schemaVersion)) issue('$.schemaVersion', 'version', 'Only schemaVersion 1 or 2 is accepted.');
    if (current) {
      if (!Workspace) issue('$.nativeFiles', 'native_shape', 'Native workspace module is required.');
      else if (list(project.nativeFiles, '$.nativeFiles', Workspace.limits.files)) {
        const native = Workspace.inspectFiles(project.nativeFiles, { legacyStateVerification, legacyCharacterVerification });
        for (const e of native.errors) issue(e.path, e.code, 'Line ' + e.line + ': ' + e.message);
        warnings.push(...native.warnings, ...(native.stateWarnings || []), ...(native.characterWarnings || []));
      }
    }
    id(project.id, '$.id'); text(project.name, '$.name', 160, true); text(project.notes, '$.notes', 20000);
    if (typeof project.tag !== 'string' || !/^[A-Z][A-Z0-9]{2}$/.test(project.tag)) issue('$.tag', 'tag', 'Country tag must be three uppercase ASCII letters/digits, beginning with a letter.');
    const allIds = new Map(), focusById = new Map(), ideaIds = new Set(), templateIds = new Set(), references = [];
    const addId = (value, path) => { id(value, path); if (typeof value === 'string') { if (allIds.has(value)) issue(path, 'duplicate', 'Identifier already used at ' + allIds.get(value) + '.'); else allIds.set(value, path); } };
    function structured(value, path, catalog) {
      if (!isObject(value)) { issue(path, 'type', 'Expected a structured effect/condition object.'); return; }
      const typeProperty = Object.getOwnPropertyDescriptor(value, 'type');
      if (typeProperty && (typeProperty.get || typeProperty.set)) { issue(path + '.type', 'type', 'Accessor properties are not JSON data.'); return; }
      const spec = catalog.find(item => item.type === value.type);
      if (!spec) { issue(path + '.type', 'unknown_type', 'Unsupported effect or condition type.'); return; }
      if (!object(value, path, ['type'].concat(spec.fields.map(f => f.key)))) return;
      for (const f of spec.fields) {
        const p = path + '.' + f.key, v = value[f.key];
        if (f.type === 'number') number(v, p, f.min, f.max, ['stateId', 'amount'].includes(f.key));
        else if (f.type === 'boolean') { if (typeof v !== 'boolean') issue(p, 'type', 'Expected a boolean.'); }
        else if (f.type === 'select') { if (!f.options.includes(v)) issue(p, 'enum', 'Expected one of: ' + f.options.join(', ') + '.'); }
        else if (['idea', 'template', 'focus'].includes(f.type)) { id(v, p); references.push({ kind: f.type, value: v, path: p }); }
        else text(v, p, f.key === 'name' ? 120 : 100, true);
      }
      if (catalog === conditions && value.type === 'date' && typeof value.value === 'string') {
        const match = /^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(value.value);
        if (!match) issue(path + '.value', 'date', 'Date must be YYYY.M.D.');
        else {
          const y = +match[1], m = +match[2], d = +match[3];
          const days = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
          if (y < 1 || m < 1 || m > 12 || d < 1 || d > days[m - 1]) issue(path + '.value', 'date', 'Date is not a real calendar date.');
        }
      }
      if (value.type === 'swapIdea' && value.fromId === value.toId) issue(path, 'reference', 'Replacement spirit must differ from the original.');
    }
    let nodes = [];
    if (list(project.trees, '$.trees', 1)) {
      if (project.trees.length !== 1) issue('$.trees', 'cardinality', 'Exactly one country focus tree is supported.');
      project.trees.forEach((tree, ti) => {
        const p = '$.trees[' + ti + ']';
        if (!object(tree, p, ['id', 'name', 'nodes'])) return;
        addId(tree.id, p + '.id'); text(tree.name, p + '.name', 160, true);
        if (!list(tree.nodes, p + '.nodes', 500)) return;
        nodes = tree.nodes;
        if (!nodes.length) warn(p + '.nodes', 'empty_tree', 'Empty trees can be saved but cannot be compiled into a playable patch.');
        const positions = new Map();
        nodes.forEach((node, ni) => {
          const np = p + '.nodes[' + ni + ']';
          if (!object(node, np, nodeKeys)) return;
          addId(node.id, np + '.id');
          if (typeof node.id === 'string' && !focusById.has(node.id)) focusById.set(node.id, { node, path: np });
          text(node.name, np + '.name', 160, true); text(node.en, np + '.en', 160); text(node.description, np + '.description', 10000); text(node.descriptionEn, np + '.descriptionEn', 10000); text(node.notes, np + '.notes', 20000);
          number(node.x, np + '.x', -100, 100, true); number(node.y, np + '.y', 0, 100, true); number(node.cost, np + '.cost', 0, 100, false);
          if (!icons.some(x => x.key === node.icon)) issue(np + '.icon', 'enum', 'Unknown icon; select a catalog icon.');
          const pos = node.x + ',' + node.y;
          if (positions.has(pos)) warn(np, 'overlap', 'Focus position overlaps ' + positions.get(pos) + '.'); else positions.set(pos, node.id);
          if (list(node.prerequisites, np + '.prerequisites', 30)) {
            const seen = new Set();
            node.prerequisites.forEach((group, gi) => {
              const gp = np + '.prerequisites[' + gi + ']';
              if (!list(group, gp, 30)) return;
              if (!group.length) issue(gp, 'empty', 'An OR prerequisite group cannot be empty.');
              group.forEach((ref, ri) => {
                id(ref, gp + '[' + ri + ']'); references.push({ kind: 'focus', value: ref, path: gp + '[' + ri + ']' });
                if (seen.has(ref)) issue(gp + '[' + ri + ']', 'duplicate', 'A prerequisite may occur only once on a node.'); seen.add(ref);
                if (ref === node.id) issue(gp + '[' + ri + ']', 'self_reference', 'A focus cannot require itself.');
              });
            });
          }
          if (list(node.exclusive, np + '.exclusive', 100)) {
            const seen = new Set();
            node.exclusive.forEach((ref, ri) => {
              const rp = np + '.exclusive[' + ri + ']'; id(ref, rp); references.push({ kind: 'focus', value: ref, path: rp });
              if (seen.has(ref)) issue(rp, 'duplicate', 'Duplicate mutual exclusion.'); seen.add(ref);
              if (ref === node.id) issue(rp, 'self_reference', 'A focus cannot exclude itself.');
            });
          }
          for (const [key, cat] of [['available', conditions], ['selectEffects', effects], ['effects', effects]]) {
            if (list(node[key], np + '.' + key, 100)) node[key].forEach((row, ri) => structured(row, np + '.' + key + '[' + ri + ']', cat));
          }
        });
      });
    }
    if (list(project.ideas, '$.ideas', 200)) project.ideas.forEach((idea, ii) => {
      const p = '$.ideas[' + ii + ']';
      if (!object(idea, p, ['id', 'name', 'description', 'modifiers'])) return;
      addId(idea.id, p + '.id'); ideaIds.add(idea.id); text(idea.name, p + '.name', 160, true); text(idea.description, p + '.description', 10000);
      if (list(idea.modifiers, p + '.modifiers', modifiers.length)) {
        const seen = new Set();
        idea.modifiers.forEach((modifier, mi) => {
          const mp = p + '.modifiers[' + mi + ']';
          if (!object(modifier, mp, ['key', 'value'])) return;
          const spec = modifiers.find(m => m.key === modifier.key);
          if (!spec) issue(mp + '.key', 'enum', 'Unknown national spirit modifier.');
          else number(modifier.value, mp + '.value', spec.min, spec.max, false);
          if (seen.has(modifier.key)) issue(mp + '.key', 'duplicate', 'Duplicate national spirit modifier.'); seen.add(modifier.key);
        });
      }
    });
    if (list(project.templates, '$.templates', 100)) project.templates.forEach((template, ti) => {
      const p = '$.templates[' + ti + ']';
      if (!object(template, p, ['id', 'name', 'regiments', 'support'])) return;
      addId(template.id, p + '.id'); templateIds.add(template.id); text(template.name, p + '.name', 120, true);
      for (const [key, kind, limit] of [['regiments', 'regiment', 25], ['support', 'support', 5]]) {
        if (!list(template[key], p + '.' + key, limit)) continue;
        if (key === 'regiments' && !template[key].length) issue(p + '.regiments', 'empty', 'A division template needs at least one line battalion.');
        const cells = new Set(), supportTypes = new Set(), columns = new Map();
        template[key].forEach((cell, ci) => {
          const cp = p + '.' + key + '[' + ci + ']';
          if (!object(cell, cp, ['unit', 'x', 'y'])) return;
          const unit = units.find(u => u.key === cell.unit && u.kind === kind);
          if (!unit) issue(cp + '.unit', 'enum', 'Unit is not in the ' + kind + ' catalog.');
          number(cell.x, cp + '.x', 0, kind === 'support' ? 0 : 4, true); number(cell.y, cp + '.y', 0, 4, true);
          const position = cell.x + ',' + cell.y;
          if (cells.has(position)) issue(cp, 'duplicate', 'Two units occupy the same template slot.'); cells.add(position);
          if (kind === 'support') { if (supportTypes.has(cell.unit)) issue(cp + '.unit', 'duplicate', 'A support type can occur only once.'); supportTypes.add(cell.unit); }
          else if (unit) { if (columns.has(cell.x) && columns.get(cell.x) !== unit.group) issue(cp + '.x', 'unit_group', 'Line battalions in one column must share a native regiment group.'); columns.set(cell.x, unit.group); }
        });
      }
    });
    for (const ref of references) {
      const collection = ref.kind === 'focus' ? focusById : ref.kind === 'idea' ? ideaIds : templateIds;
      if (!collection.has(ref.value)) issue(ref.path, 'missing_reference', 'Unknown ' + ref.kind + ' ID: ' + String(ref.value) + '.');
    }
    // Generated localisation keys share one namespace, even across object kinds.
    const locKeys = new Map();
    for (const [identifier, path] of allIds) {
      if (focusById.has(identifier) || ideaIds.has(identifier)) {
        for (const key of [identifier, identifier + '_desc']) {
          if (locKeys.has(key)) issue(path, 'localisation_collision', 'Generated localisation key collides with ' + locKeys.get(key) + '.'); else locKeys.set(key, path);
        }
      }
    }
    // Graph work only consumes structurally valid focus rows, avoiding cascades.
    const graphRows = Array.from(focusById.values()).filter(r => Array.isArray(r.node.prerequisites) && r.node.prerequisites.every(g => Array.isArray(g) && g.every(x => focusById.has(x))) && Array.isArray(r.node.exclusive));
    const graph = new Map(graphRows.map(r => [r.node.id, r]));
    const state = new Map(), order = [];
    function visit(key, stack) {
      if (state.get(key) === 2 || !graph.has(key)) return;
      if (state.get(key) === 1) { issue(graph.get(key).path + '.prerequisites', 'cycle', 'Prerequisite DAG contains a cycle: ' + stack.concat(key).join(' -> ') + '.'); return; }
      state.set(key, 1);
      const row = graph.get(key).node;
      const completed = Array.isArray(row.available) ? row.available.filter(c => c && c.type === 'hasCompletedFocus' && focusById.has(c.focusId)).map(c => c.focusId) : [];
      for (const parent of row.prerequisites.flat().concat(completed)) visit(parent, stack.concat(key));
      state.set(key, 2); order.push(key);
    }
    for (const key of graph.keys()) visit(key, []);
    for (const { node, path } of graphRows) {
      for (const excluded of node.exclusive) {
        const other = focusById.get(excluded);
        if (other && Array.isArray(other.node.exclusive) && !other.node.exclusive.includes(node.id)) issue(path + '.exclusive', 'asymmetric_exclusion', 'Mutual exclusion must also be declared by ' + excluded + '.');
      }
      for (const c of Array.isArray(node.available) ? node.available : []) if (c && c.type === 'hasCompletedFocus' && c.focusId === node.id) issue(path + '.available', 'self_reference', 'A focus cannot require its own completion to become available.');
    }
    if (!errors.some(e => e.code === 'cycle')) {
      const mandatory = new Map();
      for (const key of order) {
        const row = graph.get(key), required = new Set();
        for (const group of row.node.prerequisites) {
          const alternatives = group.map(parent => new Set([parent, ...Array.from(mandatory.get(parent) || [])]));
          if (alternatives.length) for (const parent of alternatives[0]) if (alternatives.every(set => set.has(parent))) required.add(parent);
          if (group.length && group.every(parent => row.node.exclusive.includes(parent))) issue(row.path + '.prerequisites', 'unreachable', 'Every alternative in a prerequisite group is mutually excluded by this focus.');
        }
        mandatory.set(key, required);
        const selected = new Set([key, ...required]);
        for (const parent of selected) {
          const other = focusById.get(parent);
          if (other && Array.isArray(other.node.exclusive) && other.node.exclusive.some(ref => selected.has(ref))) { issue(row.path + '.prerequisites', 'unreachable', 'Mandatory prerequisite chain contains mutually exclusive focuses.'); break; }
        }
      }
    }
    if (errors.length === 0 && graph.size) {
      // Exact bounded SAT search for AND-of-OR prerequisite closure plus symmetric exclusions.
      // A limit is an ERROR (not an optimistic success): imports cannot bypass the fail-closed gate.
      let budget = 2000000;
      const requirements = new Map(graphRows.map(({ node }) => [node.id, node.prerequisites.concat(node.available.filter(c => c.type === 'hasCompletedFocus').map(c => [c.focusId]))]));
      const excludes = new Map(graphRows.map(({ node }) => [node.id, new Set(node.exclusive)]));
      function reachable(target) {
        const failed = new Set();
        function search(selected) {
          if (--budget < 0) return null;
          let changed = true;
          while (changed) {
            changed = false;
            for (const current of selected) {
              if (--budget < 0) return null;
              const forbidden = excludes.get(current);
              if (Array.from(forbidden).some(other => selected.has(other))) return false;
              for (const group of requirements.get(current)) {
                if (group.some(parent => selected.has(parent))) continue;
                const choices = group.filter(parent => !Array.from(excludes.get(parent)).some(other => selected.has(other)));
                if (!choices.length) return false;
                if (choices.length === 1) { selected.add(choices[0]); changed = true; }
              }
            }
          }
          const key = Array.from(selected).sort().join(',');
          if (failed.has(key)) return false;
          let unresolved = null;
          for (const current of selected) for (const group of requirements.get(current)) {
            if (group.some(parent => selected.has(parent))) continue;
            const choices = group.filter(parent => !Array.from(excludes.get(parent)).some(other => selected.has(other)));
            if (!unresolved || choices.length < unresolved.length) unresolved = choices;
          }
          if (!unresolved) return true;
          for (const choice of unresolved) {
            const result = search(new Set([...selected, choice]));
            if (result === true || result === null) return result;
          }
          failed.add(key);
          return false;
        }
        return search(new Set([target]));
      }
      for (const { node, path } of graphRows) {
        const result = reachable(node.id);
        if (result === null) { issue(path + '.prerequisites', 'graph_limit', 'Prerequisite/exclusion satisfiability exceeded the 2000000-step safety budget. Simplify the graph; compilation is refused rather than assuming reachability.'); break; }
        if (!result) issue(path + '.prerequisites', 'unreachable', 'No exclusion-compatible completion path satisfies every prerequisite OR group and completed-focus condition.');
      }
    }
    if (current && Workspace && Array.isArray(project.nativeFiles)) {
      const typed = { tree: new Set(nodes.length ? project.trees.map(t => t.id) : []), focus: new Set(nodes.map(n => n.id)), idea: ideaIds };
      for (const file of project.nativeFiles) {
        if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') continue;
        const collision = (kind, id, line) => { if (typed[kind].has(id)) issue(file.path, 'native_semantic', 'Line ' + line + ': Native ' + kind + ' definition ' + id + ' conflicts with a structured definition. Keep one authoritative definition or rename it explicitly.'); };
        try {
          if (/^common\/national_focus\/.*\.txt$/i.test(file.path)) {
            for (const tree of Workspace.parseScript(file.content, file.path).filter(n => n.key === 'focus_tree' && n.children)) {
              for (const value of tree.children.filter(n => n.key === 'id' && !n.children)) collision('tree', value.value, value.line);
              for (const focus of tree.children.filter(n => ['focus','shared_focus'].includes(n.key) && n.children)) for (const value of focus.children.filter(n => n.key === 'id' && !n.children)) collision('focus', value.value, value.line);
            }
          } else if (/^common\/ideas\/.*\.txt$/i.test(file.path)) {
            for (const root of Workspace.parseScript(file.content, file.path).filter(n => n.key === 'ideas' && n.children)) for (const category of root.children.filter(n => n.children)) for (const idea of category.children.filter(n => n.children)) collision('idea', idea.key, idea.line);
          }
        } catch (error) { /* Native syntax errors are already reported by inspectFiles. */ }
      }
    }
    return { ok: errors.length === 0, errors, warnings };
  }
  const nativeNumber = value => {
    if (Object.is(value, -0)) return '0';
    // Never emit exponent notation: Clausewitz numbers are decimal tokens.
    const s = String(value);
    if (!/[eE]/.test(s)) return s;
    const [mantissa, exponent] = s.toLowerCase().split('e'), exp = Number(exponent);
    const negative = mantissa.startsWith('-'), unsigned = negative ? mantissa.slice(1) : mantissa;
    const parts = unsigned.split('.'), digits = parts.join(''), decimal = parts[0].length + exp;
    return (negative ? '-' : '') + (decimal <= 0 ? '0.' + '0'.repeat(-decimal) + digits : decimal >= digits.length ? digits + '0'.repeat(decimal - digits.length) : digits.slice(0, decimal) + '.' + digits.slice(decimal));
  };
  const quote = value => '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, '\\n').replace(/\t/g, ' ') + '"';
  const singleLine = value => value.replace(/[\r\n\t]/g, ' ');
  function comparison(key, op, value) {
    const v = typeof value === 'number' ? nativeNumber(value) : value;
    if (op === '>=' ) return 'NOT = { ' + key + ' < ' + v + ' }';
    if (op === '<=' ) return 'NOT = { ' + key + ' > ' + v + ' }';
    if (op === '=') return 'AND = { NOT = { ' + key + ' < ' + v + ' } NOT = { ' + key + ' > ' + v + ' } }';
    return key + ' ' + op + ' ' + v;
  }
  function renderCondition(condition) {
    switch (condition.type) {
      case 'politicalPower': return comparison('has_political_power', condition.op, condition.value);
      case 'stability': return comparison('has_stability', condition.op, condition.value);
      case 'warSupport': return comparison('has_war_support', condition.op, condition.value);
      case 'date': return comparison('date', condition.op, condition.value.split('.').map((p, i) => i === 0 ? p : String(Number(p))).join('.'));
      case 'hasIdea': return 'has_idea = ' + condition.ideaId;
      case 'controlsState': return 'controls_state = ' + condition.stateId;
      case 'hasWar': return 'has_war = ' + (condition.value ? 'yes' : 'no');
      case 'hasCompletedFocus': return 'has_completed_focus = ' + condition.focusId;
      default: throw new Error('Internal compiler error: unvalidated condition.');
    }
  }
  function compileProject(project) { return compileWithProfile(project, false, false); }
  // Only the exact embedded-package verifier uses this historical serializer.
  // Current editing, validation and every UI export always use the current profile.
  function legacyPackageForVerification(project) { return compileWithProfile(project, true, true); }
  function statePackageForVerification(project) { return compileWithProfile(project, false, true); }
  function compileWithProfile(project, legacyStateVerification, legacyCharacterVerification) {
    const checked = validateWithProfile(project, legacyStateVerification, legacyCharacterVerification);
    if (!checked.ok) throw invalid(checked.errors);
    const tree = project.trees[0];
    if (!tree.nodes.length && !(project.schemaVersion === 2 && project.nativeFiles.length)) throw invalid([{ path: '$.trees[0].nodes', code: 'empty_tree', message: 'Add at least one focus before exporting a playable patch. Empty projects can still be saved as JSON.' }]);
    const warnings = checked.warnings.slice();
    const warning = (path, code, message) => { if (!warnings.some(w => w.code === code && w.path === path)) warnings.push({ path, code, message }); };
    warning('$', 'engine_unverified', 'Static native syntax adapter only. No game process was launched; engineVerified is false.');
    warning('$.tag', 'existing_country', 'This patch replaces the selected existing country focus tree; it does not create a country, map or scenario. Use a new campaign and load after competing tree mods.');
    const folder = 'focus_forge_' + project.id;
    const stateProfile = !legacyStateVerification && project.schemaVersion === 2 && project.nativeFiles.some(f => /^history\/states\/[^/]+\.txt$/i.test(f.path));
    const characterProfile = !legacyCharacterVerification && project.schemaVersion === 2 && project.nativeFiles.some(f => /^(?:common\/characters\/[^/]+\.txt|history\/countries\/[A-Z][A-Z0-9]{2}(?:\b|[ _-])[^/]*\.txt)$/i.test(f.path));
    const templateName = t => singleLine(t.name) + ' [FF:' + project.id + ':' + t.id + ']';
    const templateEffect = t => 'ff_' + project.id + '_' + t.id + '_ensure_template';
    const templateFlag = t => 'ff_' + project.id + '_' + t.id + '_template_defined';
    const templateById = new Map(project.templates.map(t => [t.id, t]));
    const sourceHeader = '# Generated by Focus Forge, schema ' + project.schemaVersion + '. Static export; NOT engine verified.\n';
    function renderEffect(action, path) {
      switch (action.type) {
        case 'politicalPower': return ['add_political_power = ' + nativeNumber(action.value)];
        case 'stability': return ['add_stability = ' + nativeNumber(action.value)];
        case 'warSupport': return ['add_war_support = ' + nativeNumber(action.value)];
        case 'addIdea': return ['add_ideas = ' + action.ideaId];
        case 'removeIdea': return ['remove_ideas = ' + action.ideaId];
        case 'swapIdea': return ['swap_ideas = { remove_idea = ' + action.fromId + ' add_idea = ' + action.toId + ' }'];
        case 'resource':
          warning(path, 'state_runtime_dependency', 'State ' + action.stateId + ' must exist and still be owned and controlled by ' + project.tag + ' when the effect fires; otherwise this resource effect is skipped.');
          return ['if = {', '  limit = { owns_state = ' + action.stateId + ' controls_state = ' + action.stateId + ' }', '  ' + action.stateId + ' = { add_resource = { type = ' + action.resource + ' amount = ' + action.amount + ' } }', '}'];
        case 'createDivision': {
          const template = templateById.get(action.templateId);
          warning(path, 'spawn_not_training', 'createDivision uses native create_unit (scripted generation, not recruiting or training). State ' + action.stateId + ' must exist and be owned and controlled; units start at experience 0 and equipment 0.');
          const division = 'name = ' + quote(singleLine(action.name)) + ' division_template = ' + quote(templateName(template)) + ' start_experience_factor = 0 start_equipment_factor = 0 start_manpower_factor = 1';
          return ['if = {', '  limit = { owns_state = ' + action.stateId + ' controls_state = ' + action.stateId + ' }', '  ' + templateEffect(template) + ' = yes', '  ' + action.stateId + ' = {', '    create_unit = {', '      division = ' + quote(division), '      owner = ROOT', '    }', '  }', '}'];
        }
        default: throw new Error('Internal compiler error: unvalidated effect.');
      }
    }
    const focus = [sourceHeader.trimEnd(), 'focus_tree = {', '  id = ' + tree.id, '  country = {', '    factor = 10', '    modifier = { add = 100 tag = ' + project.tag + ' }', '    modifier = { factor = 0 NOT = { tag = ' + project.tag + ' } }', '  }', '  default = no', '  reset_on_civilwar = no', '  initial_show_position = { focus = ' + (tree.nodes[0]?.id || tree.id) + ' }'];
    for (let ni = 0; ni < tree.nodes.length; ni++) {
      const node = tree.nodes[ni], path = '$.trees[0].nodes[' + ni + ']';
      focus.push('', '  focus = {', '    id = ' + node.id, '    icon = ' + node.icon, '    x = ' + node.x, '    y = ' + node.y, '    cost = ' + nativeNumber(node.cost));
      for (const group of node.prerequisites) focus.push('    prerequisite = { ' + group.map(ref => 'focus = ' + ref).join(' ') + ' }');
      if (node.exclusive.length) focus.push('    mutually_exclusive = { ' + node.exclusive.map(ref => 'focus = ' + ref).join(' ') + ' }');
      const available = node.available.map(renderCondition);
      if (available.length) { focus.push('    available = {'); available.forEach(line => focus.push('      ' + line)); focus.push('    }'); }
      // Native select_effect runs on every selection; a country flag makes author-defined startup effects once-only, including after cancellation/reselection.
      if (node.selectEffects.length) {
        const flag = 'ff_' + project.id + '_' + node.id + '_selected';
        warning(path + '.selectEffects', 'selection_once', 'Selection effects fire once per country for this focus, not again after cancel/reselect. They are not refunded when a focus is cancelled.');
        focus.push('    select_effect = {', '      if = {', '        limit = { NOT = { has_country_flag = ' + flag + ' } }', '        set_country_flag = ' + flag);
        node.selectEffects.forEach((action, i) => renderEffect(action, path + '.selectEffects[' + i + ']').forEach(line => focus.push('        ' + line)));
        focus.push('      }', '    }');
      }
      focus.push('    completion_reward = {');
      node.effects.forEach((action, i) => renderEffect(action, path + '.effects[' + i + ']').forEach(line => focus.push('      ' + line)));
      focus.push('    }', '    ai_will_do = { factor = 1 }', '  }');
    }
    focus.push('}', '');
    const files = {};
    const add = (relative, text) => { const path = folder + '/' + relative; if (Object.keys(files).some(p => p.toLowerCase() === path.toLowerCase())) throw invalid([{ path: relative, code: 'native_path', message: 'Native path collides with a generated file.' }]); files[path] = text; };
    const descriptor = 'version="1.0.0"\ntags={ "National Focuses" }\nname=' + quote(singleLine(project.name)) + '\nsupported_version="1.20.*"\n';
    add('descriptor.mod', descriptor);
    files[folder + '.mod'] = descriptor + 'path="mod/' + folder + '"\n';
    if (tree.nodes.length) add('common/national_focus/' + folder + '.txt', focus.join('\n'));
    if (project.ideas.length) {
      const ideaLines = [sourceHeader.trimEnd(), 'ideas = {', '  country = {'];
      for (const idea of project.ideas) {
        ideaLines.push('    ' + idea.id + ' = {', '      allowed = { tag = ' + project.tag + ' }', '      allowed_civil_war = { always = yes }', '      removal_cost = -1', '      modifier = {');
        for (const modifier of idea.modifiers) ideaLines.push('        ' + modifier.key + ' = ' + nativeNumber(modifier.value));
        ideaLines.push('      }', '    }');
      }
      ideaLines.push('  }', '}', '');
      add('common/ideas/' + folder + '.txt', ideaLines.join('\n'));
    }
    if (project.templates.length) {
      const templates = [sourceHeader.trimEnd(), '# Country-scope scripted effects. Each template is defined once per country before any create_unit call.'];
      for (const template of project.templates) {
        templates.push(templateEffect(template) + ' = {', '  if = {', '    limit = { NOT = { has_country_flag = ' + templateFlag(template) + ' } }', '    division_template = {', '      name = ' + quote(templateName(template)), '      is_locked = no', '      regiments = {');
        for (const cell of template.regiments) templates.push('        ' + cell.unit + ' = { x = ' + cell.x + ' y = ' + cell.y + ' }');
        templates.push('      }');
        if (template.support.length) {
          templates.push('      support = {');
          for (const cell of template.support) templates.push('        ' + cell.unit + ' = { x = ' + cell.x + ' y = ' + cell.y + ' }');
          templates.push('      }');
        }
        templates.push('    }', '    set_country_flag = ' + templateFlag(template), '  }', '}', '');
      }
      add('common/scripted_effects/' + folder + '_templates.txt', templates.join('\n'));
      warning('$.templates', 'template_dependency', 'Unit keys and their equipment/technologies must exist in the target game/mod. Export does not grant research, equipment, manpower or train units; unused templates are definitions only. Internal names receive a project/ID suffix to prevent accidental template reuse.');
    }
    for (const language of ['simp_chinese', 'english']) {
      const rows = ['\ufeffl_' + language + ':'];
      function loc(key, value) { rows.push(' ' + key + ':0 ' + quote(value)); }
      for (const node of tree.nodes) {
        const english = language === 'english';
        loc(node.id, english ? (node.en || node.name) : node.name);
        loc(node.id + '_desc', english ? (node.descriptionEn || node.description) : node.description);
      }
      for (const idea of project.ideas) { loc(idea.id, idea.name); loc(idea.id + '_desc', idea.description); }
      add('localisation/' + language + '/' + folder + '_l_' + language + '.yml', rows.join('\n') + '\n');
    }
    if (project.schemaVersion === 2) {
      for (const file of project.nativeFiles) {
        if (file.path === 'descriptor.mod') {
          files[folder + '/descriptor.mod'] = file.content;
          const paths = Workspace.parseScript(file.content, file.path).map((node, index) => ({ node, index })).filter(x => x.node.key === 'path');
          if (paths.length > 1) throw invalid([{ path: file.path, code: 'native_semantic', message: 'Descriptor has multiple root path fields; choose the intended one in the AST before exporting.' }]);
          files[folder + '.mod'] = paths.length ? Workspace.setValue(file.content, [paths[0].index], quote('mod/' + folder)) : Workspace.addStatement(file.content, [], 'path', quote('mod/' + folder));
        }
        else add(file.path, file.content);
      }
      if (project.nativeFiles.length) warning('$.nativeFiles', 'native_workspace', 'Imported native UTF-8 files are emitted at their original paths without removing unknown content. Country history and OOB files must be complete target-environment baselines. Only text/finite static checks; no claim of complete MOD or game verification.');
    }
    if (stateProfile) add('focus-forge-state-workspace.json', JSON.stringify({ format: 'focus-forge-state-workspace', formatVersion: 1, validationProfile: 'state-territory-v1', engineVerified: false, files: project.nativeFiles.filter(f => /^history\/states\/[^/]+\.txt$/i.test(f.path)).map(f => ({ id: f.id, path: f.path })) }, null, 2) + '\n');
    if (characterProfile) add('focus-forge-character-workspace.json', JSON.stringify({ format: 'focus-forge-character-workspace', formatVersion: 1, validationProfile: 'character-role-v1', engineVerified: false, files: project.nativeFiles.filter(f => /^(?:common\/characters\/[^/]+\.txt|history\/countries\/[A-Z][A-Z0-9]{2}(?:\b|[ _-])[^/]*\.txt)$/i.test(f.path)).map(f => ({ id: f.id, path: f.path })) }, null, 2) + '\n');
    add('focus-forge-project.json', JSON.stringify(project, null, 2) + '\n');
    const dependencies = {
      schemaVersion: project.schemaVersion, engineVerified: false, countryTag: project.tag, focusTree: tree.id,
      declaredIdeas: project.ideas.map(i => i.id), declaredTemplates: project.templates.map(t => ({ id: t.id, nativeName: templateName(t), initializer: templateEffect(t) })),
      stateIds: Array.from(new Set(tree.nodes.flatMap(n => n.selectEffects.concat(n.effects, n.available).filter(a => own(a, 'stateId')).map(a => a.stateId)))).sort((a, b) => a - b),
      unitKeys: Array.from(new Set(project.templates.flatMap(t => t.regiments.concat(t.support).map(c => c.unit)))).sort(),
      icons: Array.from(new Set(tree.nodes.map(n => n.icon))).sort(), warnings
    };
    if (project.schemaVersion === 2) {
      dependencies.nativeFiles = project.nativeFiles.map(f => ({ id: f.id, path: f.path }));
      const native = Workspace.inspectFiles(project.nativeFiles, { legacyStateVerification, legacyCharacterVerification });
      dependencies.countryHistory = native.countries;
      if (stateProfile) { dependencies.stateValidationProfile = 'state-territory-v1'; dependencies.stateHistory = native.states; }
      if (characterProfile) { dependencies.characterValidationProfile = 'character-role-v1'; dependencies.characters = native.characters; dependencies.characterReferences = native.characterReferences; }
    }
    add('focus-forge-dependencies.json', JSON.stringify(dependencies, null, 2) + '\n');
    files['README-focus-forge.txt'] = [
      'Focus Forge playable patch / 静态国策补丁',
      '工程：' + singleLine(project.name) + '；国家：' + project.tag,
      '', '安装（本工具不会安装或写入游戏）：',
      '1. 将 ZIP 中 ' + folder + '/ 文件夹及相邻 ' + folder + '.mod 一起解压到用户文档的 Hearts of Iron IV/mod/。',
      '2. 不要把整个 ZIP 或额外一层 ZIP 文件夹放进 mod。外置 .mod 的 path="mod/' + folder + '" 指向同级目录。',
      '3. 启动器加入播放集，按目标游戏/主 MOD 配置依赖与加载顺序；建议新开局验证 ' + project.tag + '。',
      '4. 如已有 MOD 为同国选择更高权重国策树，本补丁可能不能胜出；不要把静态导出理解为引擎验证。',
      '', '边界 / Dependencies:',
      ...(project.schemaVersion === 1 ? ['- Only one EXISTING country and one tree. No country/map/history/scenario creation; target tag and state IDs must exist.'] : ['- The structured focus model targets one EXISTING country/tree. Native workspace can contain multiple countries and game text files at their original paths.', '- Native history is complete-file replacement, not a merge with installed game data. Preserve full baselines; all required tags, states, characters, unit keys, technologies, assets and DLC must exist in the target environment.']),
      ...(project.schemaVersion === 1 ? ['- No replace_path and no base-game content or images are bundled. Icons, units, equipment and technologies come from the target game/mod.'] : ['- No base-game content or images are bundled. Original user-imported descriptor fields, including dependencies/replace_path if present, are preserved. Review them before installing.']),
      '- prerequisite outer groups are AND; focus entries inside one group are OR. All available conditions are AND.',
      '- Idea definitions and guarded country-scope template initializers are bundled; all object references resolve within this project.',
      '- Resource additions and create_unit require the country to own AND control the requested state at execution time; otherwise skip.',
      '- createDivision is scripted generation, NOT real recruitment/training. It starts with 0 experience, 0 equipment and full scripted manpower factor; no claim that it consumes national manpower or stockpiles.',
      '- Template battalions/support may require research/equipment. No free research, equipment grant or automatic training is implemented.',
      '- Selection effects are once-only country-flag guarded and not refunded on cancel. Do not use them as a recurring cost.',
      '- English focus fields fall back to Chinese when blank; national spirit names/descriptions use the same text in both languages.',
      '- Notes are preserved in focus-forge-project.json and deliberately never executed or interpreted as scripts.',
      '- Static checks only. engineVerified=false. Test in a separate new campaign and inspect the game error log yourself.',
      ...(stateProfile ? ['- State/territory files under history/states retain their exact paths and complete source. State IDs and provinces remain unchanged by the forms; this does not create or edit map topology.', '- State owner/controller, core/claim and buildings are source-scope statements, not computed final ownership. Date/conditional branches and target definitions must be reviewed.', '- focus-forge-state-workspace.json selects the versioned state validation profile for exact reimport; do not edit or remove this generated sidecar.'] : []),
      ...(characterProfile ? ['- Character definitions and country appointment statements retain complete source and original paths. Character IDs and advisor idea_token are distinct identities; portraits, traits, ideologies and conditions depend on the target environment.', '- Repeated instance branches and roles are edited separately; no active branch or effective appointment is inferred. Multiple leader ideologies need an explicit country-scope promotion choice.', '- focus-forge-character-workspace.json selects the character-role-v1 validation profile for exact reimport; do not edit or remove this generated sidecar.'] : []),
      '', 'Warnings:', ...warnings.map(w => '- ' + w.path + ' [' + w.code + '] ' + w.message), ''
    ].join('\n');
    return { files, warnings, engineVerified: false };
  }
  function utf8(value) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value);
    const bytes = [];
    for (const character of value) {
      let cp = character.codePointAt(0);
      if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
      if (cp <= 0x7f) bytes.push(cp);
      else if (cp <= 0x7ff) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      else if (cp <= 0xffff) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
    return Uint8Array.from(bytes);
  }
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function zipStore(files) {
    if (!isObject(files)) throw new TypeError('ZIP files must be a plain object mapping safe relative paths to strings or Uint8Array.');
    const names = Reflect.ownKeys(files);
    if (names.some(name => typeof name !== 'string')) throw new Error('Unsafe ZIP path: symbol keys are not allowed.');
    if (names.length > 65535) throw new RangeError('ZIP32 supports at most 65535 files.');
    const seen = new Set(), entries = [];
    let offset = 0, centralSize = 0;
    for (const name of names.sort()) {
      if (typeof name !== 'string' || !name || /[\\:\u0000-\u001f\u007f<>"|?*]/.test(name) || name.startsWith('/')) throw new Error('Unsafe ZIP path: ' + String(name));
      const segments = name.split('/');
      if (segments.some(s => !s || s === '.' || s === '..' || /[. ]$/.test(s) || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s))) throw new Error('Unsafe ZIP path: ' + name);
      if (seen.has(name.toLowerCase())) throw new Error('Duplicate case-insensitive ZIP path: ' + name);
      seen.add(name.toLowerCase());
      const property = Object.getOwnPropertyDescriptor(files, name);
      if (property.get || property.set) throw new TypeError('ZIP values cannot be accessor properties.');
      const value = property.value;
      if (typeof value !== 'string' && !(value instanceof Uint8Array)) throw new TypeError('ZIP value must be text or Uint8Array: ' + name);
      const encodedName = utf8(name), bytes = typeof value === 'string' ? utf8(value) : value;
      if (encodedName.length > 65535) throw new RangeError('ZIP filename exceeds ZIP32 length: ' + name);
      const entry = { name: encodedName, bytes, crc: crc32(bytes), offset };
      entries.push(entry);
      offset += 30 + encodedName.length + bytes.length;
      centralSize += 46 + encodedName.length;
      if (offset + centralSize + 22 > 268435456) throw new RangeError('ZIP export exceeds the 256 MiB safety limit.');
    }
    const archive = new Uint8Array(offset + centralSize + 22), view = new DataView(archive.buffer);
    function u16(at, value) { view.setUint16(at, value, true); }
    function u32(at, value) { view.setUint32(at, value, true); }
    for (const entry of entries) {
      const at = entry.offset;
      u32(at, 0x04034b50); u16(at + 4, 20); u16(at + 6, 0x0800); u16(at + 8, 0);
      u16(at + 10, 0); u16(at + 12, 33); u32(at + 14, entry.crc);
      u32(at + 18, entry.bytes.length); u32(at + 22, entry.bytes.length); u16(at + 26, entry.name.length); u16(at + 28, 0);
      archive.set(entry.name, at + 30); archive.set(entry.bytes, at + 30 + entry.name.length);
    }
    let centralOffset = offset;
    for (const entry of entries) {
      const at = centralOffset;
      u32(at, 0x02014b50); u16(at + 4, 20); u16(at + 6, 20); u16(at + 8, 0x0800); u16(at + 10, 0);
      u16(at + 12, 0); u16(at + 14, 33); u32(at + 16, entry.crc);
      u32(at + 20, entry.bytes.length); u32(at + 24, entry.bytes.length); u16(at + 28, entry.name.length);
      u16(at + 30, 0); u16(at + 32, 0); u16(at + 34, 0); u16(at + 36, 0); u32(at + 38, 0); u32(at + 42, entry.offset);
      archive.set(entry.name, at + 46); centralOffset += 46 + entry.name.length;
    }
    u32(centralOffset, 0x06054b50); u16(centralOffset + 4, 0); u16(centralOffset + 6, 0);
    u16(centralOffset + 8, entries.length); u16(centralOffset + 10, entries.length);
    u32(centralOffset + 12, centralSize); u32(centralOffset + 16, offset); u16(centralOffset + 20, 0);
    return archive;
  }
  function migrateProject(value) {
    const checked = validateProject(value);
    const hard = checked.errors.filter(e => ['type','unknown','unknown_type','required','version','range','id','tag','cardinality','duplicate','enum','text','native_shape','native_path'].includes(e.code));
    if (hard.length) throw invalid(hard);
    const result = copy(value); if (result.schemaVersion === 1) { result.schemaVersion = 2; result.nativeFiles = []; } return result;
  }
  return Object.freeze({ schemaVersion: SCHEMA_VERSION, migrateProject, createProject, addFocus, validateProject, compileProject, legacyPackageForVerification, statePackageForVerification, zipStore, catalogs, effects, conditions, modifiers, units, resources, icons });
});
