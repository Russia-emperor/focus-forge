/* Focus Forge native workspace UI. DOM text only; edits preserve unselected source spans. */
(function () {
  'use strict';
  const A = window.FocusForgeApp, W = window.FocusForgeWorkspace, N = window.FocusForgeNative, S = window.FocusForgeStates, X = window.FocusForgeCharacters;
  const $ = id => document.getElementById(id), dialog = $('workspaceDialog'), root = $('workspaceRoot'), opener = $('openNativeWorkspace');
  if (!A || !W || !N || !dialog || !root || !opener) return;
  const state = { id: null, tab: 'politics', scope: [], stateHistory: [], province: '', template: 0, character: null, characterAt: [], characterBranch: [], characterRole: [], characterHistory: [], rawDirty: false, rawBase: '', rawExact: '', pending: null, epoch: 0 };
  const ID = /^[A-Za-z][A-Za-z0-9_]{0,127}$/, TAG = /^[A-Z][A-Z0-9]{2}$/;
  const e = (tag, text, attrs = {}) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = String(text); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') el.className = v; else if (k in el) el[k] = v; else el.setAttribute(k, v); } return el; };
  const button = (label, id, fn, cls) => { const b = e('button', label, { type: 'button', id, class: cls || '' }); b.onclick = () => protect(fn); return b; };
  const input = (id, value = '', type = 'text', extra = {}) => e('input', undefined, Object.assign({ id, value: String(value), type }, extra));
  const label = (caption, field) => { const l = e('label', caption); l.append(field); return l; };
  const hint = text => e('p', text, { class: 'hint' });
  const row = (...items) => { const el = e('div', undefined, { class: 'nw-row' }); el.append(...items); return el; };
  const group = (title, ...items) => { const box = e('fieldset'); box.append(e('legend', title), ...items); return box; };
  const select = (id, rows, value) => { const el = e('select', undefined, { id }); for (const r of rows) { const o = e('option', r.label, { value: String(r.value) }); o.selected = String(r.value) === String(value); el.append(o); } return el; };
  const quote = value => '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, '\\n').replace(/\t/g, '\\t') + '"';
  const files = () => A.snapshot().nativeFiles || [];
  const current = () => files().find(f => f.id === state.id);
  const isScript = path => /\.(txt|gfx|gui|asset|mod)$/i.test(path);
  const parse = file => W.parseScript(file.content, file.path);
  const children = (text, indices) => indices.length ? W.getNode(text, indices).children : W.parseScript(text);
  const valueText = (source, node) => source.slice(node.valueStart, node.valueEnd);
  const scalar = node => node && !node.children ? String(node.value) : '';
  const decimal = value => { const s = String(value); if (!/[eE]/.test(s)) return Object.is(value, -0) ? '0' : s; const [mantissa, exponent] = s.toLowerCase().split('e'), negative = mantissa.startsWith('-'), parts = (negative ? mantissa.slice(1) : mantissa).split('.'), digits = parts.join(''), point = parts[0].length + Number(exponent); return (negative ? '-' : '') + (point <= 0 ? '0.' + '0'.repeat(-point) + digits : point >= digits.length ? digits + '0'.repeat(point - digits.length) : digits.slice(0, point) + '.' + digits.slice(point)); };
  const nativeNumber = (value, min, max, integer = false) => { const s = String(value).trim(), n = Number(s); if (!s || !Number.isFinite(n) || n < min || n > max || integer && !Number.isInteger(n)) throw Error('数值必须为 ' + min + ' 至 ' + max + (integer ? ' 的整数。' : '。')); return decimal(n); };
  const token = value => { const s = String(value).trim(); if (!ID.test(s) || ['__proto__', 'prototype', 'constructor'].includes(s)) throw Error('ID 需要字母开头的 ASCII 字母、数字和下划线。'); return s; };
  const booleanToken = value => { if (!['yes', 'no'].includes(value)) throw Error('请选择 yes 或 no。'); return value; };
  const countryTag = value => { const s = String(value).trim(); if (!TAG.test(s)) throw Error('国家 TAG 需要三位大写字母/数字，且字母开头。'); return s; };
  function protect(fn) { try { return fn(); } catch (error) { status(error.message, true); return false; } }
  function status(message, bad = false) { $('nwStatus').textContent = message; $('nwStatus').classList.toggle('error', bad); A.say(message, bad); }
  function freshId(rows) { let i = 1; while (rows.some(f => f.id === 'native_file_' + i)) i++; return 'native_file_' + i; }
  function editFiles(fn, message) { if (typeof A.editNative !== 'function') throw Error('当前应用缺少原生文件编辑接口，请重新解压全部新版文件。'); const ok = A.editNative(fn); if (ok === false) { status('修改未提交；请查看工程状态并先处理恢复副本或修复结构。', true); return false; } state.rawDirty = false; refresh(); if (message) status(message); return true; }
  function change(transform, message) { const f = current(); if (!f) throw Error('请先选择文件。'); if (state.rawDirty) throw Error('原生全文有未应用修改；先点击“应用全文”再使用结构化表单。'); const content = transform(f.content); return editFiles(rows => { const target = rows.find(x => x.id === f.id); if (!target || target.content !== f.content) throw Error('文件已变化，请刷新后重试。'); target.content = content; }, message || '原生文件已修改；保存工程和导出会包含该修改。'); }
  function findUnique(source, scope, key) { const rows = children(source, scope), matches = rows.map((node, index) => ({ node, index })).filter(x => x.node.key === key); if (matches.length > 1) throw Error(key + ' 在当前作用域重复；请用 AST 选择明确的条目编辑。'); return matches[0] ? scope.concat(matches[0].index) : null; }
  function ensureBlock(source, scope, key) { let at = findUnique(source, scope, key); if (at) { if (!W.getNode(source, at).children) throw Error(key + ' 当前不是代码块；请在 AST 中核查。'); return { source, at }; } source = W.addStatement(source, scope, key, '{}'); at = findUnique(source, scope, key); return { source, at }; }
  function setNested(source, scope, block, key, value) { const b = ensureBlock(source, scope, block); return W.setField(b.source, b.at, key, value); }
  function scopeRows(source, indices = [], rows = null, out = []) { rows = rows || W.parseScript(source); for (const [index, n] of rows.entries()) if (n.children) { const at = indices.concat(index); out.push({ value: at.join('.'), label: '  '.repeat(indices.length) + n.key + ' · 行 ' + n.line }); if (at.length < 6) scopeRows(source, at, n.children, out); } return out; }
  function build() {
    const style = e('style', '#workspaceDialog{max-width:98vw;max-height:96vh;padding:0;border:0;background:transparent}#workspaceRoot{width:min(1220px,97vw);max-height:94vh}#workspaceRoot input,#workspaceRoot select,#workspaceRoot textarea{max-width:100%;width:100%}.nw-row{display:flex;flex-wrap:wrap;gap:9px;align-items:end}.nw-row>label{flex:1;min-width:130px}.nw-row>button{flex:0 0 auto}.nw-layout{display:grid;grid-template-columns:245px minmax(0,1fr);gap:14px}.nw-files{max-height:66vh;overflow:auto}.nw-files button{display:block;width:100%;text-align:left;overflow-wrap:anywhere;margin:5px 0}.nw-files button.selected{border-color:#d8bc6b;background:#304459}.nw-main{min-width:0}.nw-tabs{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0}.nw-tabs button.active{border-color:#d8bc6b}.nw-panels fieldset{margin:12px 0}.nw-panels textarea{font:12px/1.5 Consolas,monospace;min-height:80px}.nw-ast{width:100%;height:240px;font:12px Consolas,monospace}.nw-table{width:100%;border-collapse:collapse}.nw-table td,.nw-table th{padding:5px;border-bottom:1px solid #4a596c;text-align:left}.nw-table input{min-width:70px}.nw-table button{white-space:nowrap}.nw-status{padding:9px;background:#20313c;white-space:pre-wrap;overflow-wrap:anywhere}.nw-import-report{max-height:180px;overflow:auto;white-space:pre-wrap}#nwRaw{min-height:340px}#nwRawPending{color:#e9cf8a}@media(max-width:850px){.nw-layout{grid-template-columns:1fr}.nw-files{max-height:160px}}');
    root.append(style, row(e('h2', '国家与原生工作区'), button('关闭工作区', 'nwClose', () => { if (commitPending()) dialog.close(); })), hint('原生文件按原路径保存和导出。政治、外交、初始陆军、科技、州领土与人物角色表单直接修改原生脚本；其它字段可用 AST／全文编辑。未选中的字段和注释保留。仅静态检查，engineVerified=false。'));
    const picker = input('nwDirectory', '', 'file'); picker.multiple = true; picker.setAttribute('webkitdirectory', ''); picker.onchange = previewDirectory;
    root.append(group('加入已解压原生目录', label('选择原生内容根目录（如包含 common、history 的文件夹）', picker), hint('现有工程内容保留；重复路径拒绝。原版或 MOD 历史应导入完整原文件，避免用残缺 history 覆盖开局配置。直接 ZIP 与二进制素材不支持。'), e('pre', '', { id: 'nwImportReport', class: 'nw-import-report' }), button('加入预览文件', 'nwImportApply', applyDirectory)));
    $('nwImportApply').disabled = true;
    const side = e('div'); side.append(label('筛选路径 / 国家 TAG', input('nwFilter')), e('div', '', { id: 'nwFiles', class: 'nw-files' }), group('新增原生文本文件', label('原生相对路径', input('nwNewPath', 'history/countries/GER - Germany.txt')), button('新建空白文件', 'nwNewFile', () => { const path = $('nwNewPath').value.trim(); if (!commitPending()) return; if (!path) throw Error('请填写原生路径。'); editFiles(rows => { if (rows.some(x => x.path.toLowerCase() === path.toLowerCase())) throw Error('该路径已存在。'); const id = freshId(rows); rows.push({ id, path, content: '' }); state.id = id; }, '已新建原生文件；已有国家历史请优先导入完整基底。'); })));
    const main = e('div', '', { class: 'nw-main' }); main.append(e('strong', '', { id: 'nwFileTitle' }), row(label('导出相对路径（重命名保留文件身份）', input('nwPath')), button('应用路径', 'nwRenameFile', () => { const f = current(), path = $('nwPath').value.trim(); if (!f || !commitPending()) return; editFiles(rows => { if (rows.some(x => x.id !== f.id && x.path.toLowerCase() === path.toLowerCase())) throw Error('路径已存在。'); rows.find(x => x.id === f.id).path = path; }, '路径已更改，稳定文件身份保留。'); }), button('删除文件', 'nwDeleteFile', () => { const f = current(); if (!f || !commitPending()) return; editFiles(rows => { const i = rows.findIndex(x => x.id === f.id); rows.splice(i, 1); state.id = null; }, '文件已从工程移除；可在顶部撤销。'); }, 'danger')));
    const scope = select('nwScope', [{ value: '', label: '文件根作用域' }], ''); scope.onchange = () => { if (!commitPending()) return; state.scope = scope.value ? scope.value.split('.').map(Number) : []; renderPanel(); };
    main.append(label('结构化编辑目标作用域（开局通常为根；日期块仅影响该历史日期）', scope), e('div', '', { id: 'nwTabs', class: 'nw-tabs' }), e('div', '', { id: 'nwPanel', class: 'nw-panels' }));
    const tabs = main.querySelector('#nwTabs');
    for (const [key, title] of [['politics', '国家政治'], ['diplomacy', '外交关系'], ['technology', '初始科技'], ['army', '初始军队'], ['states', '州与领土'], ['characters', '人物与任用'], ['ast', 'AST 字段'], ['source', '原生全文']]) tabs.append(button(title, 'nwTab_' + key, () => { if (!commitPending()) return; state.tab = key; renderPanel(); }));
    const layout = e('div', '', { class: 'nw-layout' }); layout.append(side, main); root.append(layout, row(button('校验原生工作区', 'nwCheck', showDiagnostics), button('保存工程 JSON', 'nwSave', () => { if (commitPending()) $('saveProject').click(); }), button('导出 MOD ZIP', 'nwExport', () => { if (commitPending()) $('exportProject').click(); })), e('p', '', { id: 'nwStatus', class: 'nw-status', role: 'status' }));
    $('nwFilter').oninput = renderFiles;
  }
  function renderFiles() { const all = files(), query = $('nwFilter').value.trim().toLowerCase(), target = $('nwFiles'); target.replaceChildren(); for (const f of all.filter(f => !query || f.path.toLowerCase().includes(query))) { const b = button(f.path, '', () => { if (!commitPending()) return; state.id = f.id; state.scope = []; state.stateHistory = []; state.province = ''; state.template = 0; state.character = null; state.characterAt = []; state.characterBranch = []; state.characterRole = []; state.characterHistory = []; if (S?.isStatePath(f.path)) state.tab = 'states'; else if (X?.isCharacterPath(f.path)) state.tab = 'characters'; refresh(); }, state.id === f.id ? 'selected' : ''); b.dataset.fileId = f.id; b.title = f.path; target.append(b); } if (!all.length) target.append(hint('尚未加入原生文件。选择目录或新建文件。')); }
  function refresh() {
    if (!root.childElementCount) return;
    const all = files(); if (!all.some(f => f.id === state.id)) { state.id = all[0]?.id || null; state.scope = []; state.stateHistory = []; state.province = ''; state.rawDirty = false; state.character = null; state.characterAt = []; state.characterBranch = []; state.characterRole = []; state.characterHistory = []; if (S?.isStatePath(all[0]?.path || '')) state.tab = 'states'; else if (X?.isCharacterPath(all[0]?.path || '')) state.tab = 'characters'; }
    renderFiles(); const f = current(); $('nwFileTitle').textContent = f?.path || '请选择原生文件'; $('nwPath').value = f?.path || '';
    for (const id of ['nwRenameFile', 'nwDeleteFile']) $(id).disabled = !f;
    let scopes = [{ value: '', label: '文件根作用域' }];
    if (f && isScript(f.path)) try { scopes = scopes.concat(scopeRows(f.content)); } catch (_) { /* Text view remains available for repair. */ }
    const old = state.scope.join('.'); if (!scopes.some(x => x.value === old)) state.scope = [];
    const s = select('nwScope', scopes, state.scope.join('.')); s.onchange = () => { if (!commitPending()) return; state.scope = s.value ? s.value.split('.').map(Number) : []; renderPanel(); }; $('nwScope').replaceWith(s);
    renderPanel();
  }
  function renderPanel() {
    const target = $('nwPanel'); target.replaceChildren(); for (const b of $('nwTabs').children) b.classList.toggle('active', b.id === 'nwTab_' + state.tab);
    const f = current(); if (!f) { target.append(hint('选择原生文件后可编辑。')); return; }
    if (state.tab === 'source') { renderSource(target, f); return; }
    if (!isScript(f.path)) { target.append(hint('此文本格式使用“原生全文”编辑；编码、路径和字节在工程与导出中保留。')); return; }
    try { const ast = parse(f); const scope = state.scope.length ? W.getNode(f.content, state.scope).children : ast; if (!scope) throw Error('选择的作用域不是代码块。'); ({ politics: renderPolitics, diplomacy: renderDiplomacy, technology: renderTechnology, army: renderArmy, states: renderStates, characters: renderCharacters, ast: renderAst })[state.tab](target, f, scope); }
    catch (error) { target.append(e('p', error.message, { class: 'error' }), hint('可切换“原生全文”修复语法；原文未被删除。')); }
  }
  function renderCharacters(target, f) {
    if (!X) { target.append(hint('人物适配器未加载，请重新解压完整程序。')); return; }
    if (X.isCountryPath(f.path)) { renderAppointments(target, f); return; }
    if (!X.isCharacterPath(f.path)) { target.append(hint('请选择 common/characters/*.txt 编辑人物定义，或 history/countries/*.txt 编辑国家任用。其它文本继续使用 AST／全文。')); return; }
    const d = X.describe(f.content, f.path), choices = d.characters;
    let chosen = choices.find(c => c.id === state.character && c.indices.join('.') === state.characterAt.join('.'));
    if (!chosen) chosen = choices.find(c => c.id === state.character) || choices[0];
    const picker = select('nwCharacterPick', choices.map(c => ({value: c.indices.join('.'), label: c.id + ' · 行 ' + c.node.line})), chosen?.indices.join('.') || '');
    picker.onchange = () => { const c = choices.find(c => c.indices.join('.') === picker.value); state.character = c?.id || null; state.characterAt = c?.indices.slice() || []; state.characterBranch = []; state.characterRole = []; renderPanel(); };
    target.append(group('人物定义', label('人物记录（重复 ID 仍分别显示，导出校验会报告）', picker), hint('每个原生人物、instance 条件分支和兼任角色都是独立记录。这里编辑原文，不推断实际生效分支；国家任用在对应国家历史文件中编辑。')));
    const newId = input('nwCharacterNewId');
    target.append(group('新增人物', row(label('新的稳定人物 ID', newId), button('添加人物定义', 'nwCharacterAdd', () => { const id = newId.value; if (!X.validId(id)) throw Error('人物 ID 需要 Unicode 字母开头，可含字母、组合标记、数字、下划线、句点和连字符，至多128码点。'); return change(text => { const next = X.addCharacter(text, id); state.character = id; state.characterAt = []; state.characterBranch = []; state.characterRole = []; return next; }); }))));
    if (!chosen) return;
    state.character = chosen.id; state.characterAt = chosen.indices.slice();
    let branch = chosen.branches.find(b => b.indices.join('.') === state.characterBranch.join('.')) || chosen.branches[0]; state.characterBranch = branch.indices.slice();
    const branchPick = select('nwCharacterBranch', chosen.branches.map(b => ({value: b.indices.join('.'), label: b.label})), branch.indices.join('.'));
    branchPick.onchange = () => { state.characterBranch = branchPick.value.split('.').map(Number); state.characterRole = []; renderPanel(); };
    target.append(group('明确的人物分支', label('人物 ID · 只读', input('nwCharacterId', chosen.id, 'text', {readOnly: true})), label('人物根／instance 分支', branchPick), hint('重命名人物 ID 涉及跨文件引用，当前表单保持 ID；名称、本地化键、头像引用和各角色字段独立编辑。条件、可见性、DLC 与未知字段保留在原位置。')));
    const at = branch.indices.slice(), nodes = branch.node.children;
    const name = input('nwCharacterName', scalar(nodes.find(n => n.key === 'name')));
    target.append(group('所选分支名称', row(label('直名或本地化键 · name', name), button('应用名称', 'nwCharacterNameApply', () => change(text => X.setName(text, at, name.value))))));
    const portraits = group('所选分支头像引用');
    const portraitRoot = nodes.filter(n => n.key === 'portraits');
    if (portraitRoot.length > 1) portraits.append(hint('portraits 重复；使用 AST 明确修复后再应用表单。'));
    for (const kind of X.catalogs.portraitKinds) for (const size of X.catalogs.portraitSizes) {
      const channel = portraitRoot[0]?.children?.find(n => n.key === kind), field = input('nwCharacterPortrait_' + kind + '_' + size, scalar(channel?.children?.find(n => n.key === size)));
      portraits.append(row(label(kind + ' / ' + size, field), button('应用引用', 'nwCharacterPortraitApply_' + kind + '_' + size, () => change(text => X.setPortrait(text, at, kind, size, field.value)))));
    }
    portraits.append(hint('这里只保存 GFX 或图片路径等原生引用，不创建或下载图像；对应文件、sprite 定义和编码由目标环境提供。')); target.append(portraits);
    let selected = branch.roles.find(r => r.indices.join('.') === state.characterRole.join('.')) || branch.roles[0]; state.characterRole = selected?.indices.slice() || [];
    const rolePick = select('nwCharacterRole', branch.roles.map(r => ({value: r.indices.join('.'), label: r.label})), selected?.indices.join('.') || '');
    rolePick.onchange = () => { state.characterRole = rolePick.value.split('.').map(Number); renderPanel(); };
    target.append(group('所选分支的兼任角色', label('明确的角色记录', rolePick), hint('country_leader、advisor、corps_commander、field_marshal、navy_leader 可并存。同类型重复角色按独立原文记录选择。')));
    if (selected) {
      const roleAt = selected.indices.slice(), box = group(selected.kind + ' · 行 ' + selected.node.line), roleNodes = selected.node.children || [];
      if (!selected.node.children || selected.node.op !== '=' || selected.node.prefix) box.append(hint('该角色结构异常，请使用 AST／全文修复，原文保持。'));
      const titles = {ideology:'领导人意识形态 ID',expire:'任期 YYYY.M.D 或 YYYY.M.D.H',slot:'顾问槽位 ID',idea_token:'顾问角色 idea_token',cost:'费用（0–1000000）',can_be_fired:'允许解雇',skill:'技能（0–100）',attack_skill:'进攻',defense_skill:'防御',planning_skill:'计划',logistics_skill:'后勤',maneuvering_skill:'机动',coordination_skill:'协调'};
      for (const key of X.catalogs.fields[selected.kind]) {
        const found = roleNodes.filter(n => n.key === key), value = scalar(found[0]);
        const field = key === 'can_be_fired' ? select('nwCharacterField_' + key, [{value:'',label:'未设置'},{value:'yes',label:'yes'},{value:'no',label:'no'}], value) : input('nwCharacterField_' + key, value);
        box.append(row(label((titles[key] || key) + ' · ' + key, field), button('应用', 'nwCharacterFieldApply_' + key, () => change(text => X.setRoleField(text, roleAt, key, field.value)))));
        if (found.length > 1) box.append(hint(key + ' 重复，表单要求先通过 AST 明确条目。'));
      }
      const traits = roleNodes.filter(n => n.key === 'traits');
      if (traits.length > 1) box.append(hint('traits 重复，先在 AST 明确修复；所有列表原文仍保留。'));
      for (const [i, n] of (traits[0]?.children || []).entries()) {
        const listIndex = roleNodes.indexOf(traits[0]), itemAt = roleAt.concat(listIndex, i), field = input('nwCharacterTrait_' + i, scalar(n));
        box.append(row(label('特质 #' + (i + 1) + ' · 行 ' + n.line, field), button('应用特质', 'nwCharacterTraitApply_' + i, () => change(text => X.setTrait(text, roleAt, itemAt, field.value))), button('移除此条特质', 'nwCharacterTraitRemove_' + i, () => change(text => X.removeTrait(text, roleAt, itemAt)))));
      }
      const trait = input('nwCharacterTraitNew'); box.append(row(label('新增特质 ID', trait), button('添加特质', 'nwCharacterTraitAdd', () => change(text => X.addTrait(text, roleAt, trait.value)))), hint('特质、槽位和意识形态引用依赖目标 definitions；数字范围只代表编辑器有限静态校验。'), button('移除所选角色记录', 'nwCharacterRoleRemove', () => change(text => { const next = X.removeRole(text, roleAt); state.characterRole = []; return next; }), 'danger'));
      target.append(box);
    }
    const roleKind = select('nwCharacterRoleNewKind', X.catalogs.roleKinds.map(value => ({value,label:value})), 'advisor'), ideology = input('nwCharacterRoleNewIdeology', 'neutrality'), slot = input('nwCharacterRoleNewSlot', 'political_advisor'), idea = input('nwCharacterRoleNewToken');
    target.append(group('给所选分支增加角色', row(label('角色类型', roleKind), label('领导人 ideology', ideology), label('顾问 slot', slot), label('顾问 idea_token', idea)), button('添加独立角色', 'nwCharacterRoleAdd', () => change(text => { const next = X.addRole(text, at, roleKind.value, {ideology: ideology.value, slot: slot.value, idea_token: idea.value}); const b = X.describe(next).characters.find(c => c.indices.join('.') === chosen.indices.join('.')).branches.find(b => b.indices.join('.') === at.join('.')); state.characterRole = b.roles.at(-1).indices.slice(); return next; })), hint('新增同类型角色仍是独立记录；条件、装备、DLC 与游戏运行时选择不会被本表单推断。')));
  }
  function renderAppointments(target, f) {
    const scopes = X.historyScopes(f.content, f.path); let selected = scopes.find(s => s.indices.join('.') === state.characterHistory.join('.')) || scopes[0]; state.characterHistory = selected.indices.slice();
    const picker = select('nwAppointmentScope', scopes.map(s => ({value:s.indices.join('.'),label:s.label})), selected.indices.join('.'));
    picker.onchange = () => { state.characterHistory = picker.value ? picker.value.split('.').map(Number) : []; renderPanel(); };
    const scope = selected.indices.slice(), nodes = selected.node.children;
    target.append(group('国家人物任用', label('明确的国家／日期／条件／TAG 作用域', picker), hint('recruit_character／retire_character／promote_character 使用人物 ID；activate_advisor／deactivate_advisor 使用 advisor.idea_token。招募和上任是不同操作；未知 limit 和代码块不作为已执行任用。')));
    const labels = {recruit_character:'招募人物',retire_character:'解除人物全部职责',activate_advisor:'顾问上任',deactivate_advisor:'顾问离任',promote_character:'提拔国家领导人'};
    for (const [i, n] of nodes.entries()) if (X.catalogs.commands.includes(n.key)) {
      const at = scope.concat(i), idValue = n.key === 'promote_character' && n.children ? scalar(n.children.find(x => x.key === 'character')) : scalar(n), id = input('nwAppointmentId_' + i, idValue), box = group(labels[n.key] + ' · ' + n.key + ' · 行 ' + n.line), ideology = n.key === 'promote_character' ? input('nwAppointmentIdeology_' + i, scalar(n.children?.find(x => x.key === 'ideology'))) : null;
      box.append(label(n.key.includes('advisor') ? '顾问角色 idea_token' : '人物 ID', id)); if (ideology) box.append(label('明确的 ideology（空白表示移除；多意识形态需选定）', ideology));
      box.append(row(button('应用任用记录', 'nwAppointmentApply_' + i, () => change(text => X.setHistoryReference(text, f.path, scope, at, id.value, ideology ? ideology.value : undefined))), button('移除此条任用', 'nwAppointmentRemove_' + i, () => change(text => X.removeHistoryReference(text, f.path, scope, at))))); target.append(box);
    }
    const kind = select('nwAppointmentNewCommand', X.catalogs.commands.map(value => ({value,label:labels[value]+' · '+value})), 'recruit_character'), id = input('nwAppointmentNewId'), ideology = input('nwAppointmentNewIdeology');
    target.append(group('添加任用语句', row(label('原生操作', kind), label('人物 ID／顾问 idea_token', id), label('提拔 ideology（仅 promote_character；可空）', ideology)), button('添加独立任用记录', 'nwAppointmentAdd', () => change(text => X.addHistoryReference(text, f.path, scope, kind.value, id.value, ideology.value))), hint('这里编辑国家历史原文，不创建国家、人物贴图或任用的运行时证明。CHARACTER 作用域与动态 add_*_role 扩展继续使用 AST／全文。')));
  }
  function renderStates(target, f) {
    if (!S) { target.append(hint('州适配器未加载，请重新解压完整程序。')); return; }
    if (!S.isStatePath(f.path)) { target.append(hint('请选择 history/states/*.txt 原生州文件。此页直接编辑完整州历史；其它文本仍可使用 AST／全文。')); return; }
    const d = S.describe(f.content, f.path);
    const basic = group('州根属性（不随历史作用域改变）');
    basic.append(row(label('州 ID · 只读', input('nwState_id', scalar(d.fields.id), 'text', { readOnly: true }))), label('地图省份 provinces · 只读', e('textarea', undefined, { id: 'nwStateProvinces', value: d.provinces.join(' '), rows: 2, readOnly: true })), hint('此表单保留州 ID 与省份划分。地图拓扑、海岸和省份定义需由目标环境提供；不会根据省份编号推断海岸。'));
    for (const [key, title] of [['name', '名称／本地化键'], ['manpower', '州人口'], ['state_category', '州类别 ID'], ['buildings_max_level_factor', '建筑等级因子'], ['impassable', '不可通行 yes／no']]) {
      const field = key === 'impassable' ? select('nwState_' + key, [{ value: '', label: '未设置' }, { value: 'yes', label: 'yes' }, { value: 'no', label: 'no' }], scalar(d.fields[key])) : input('nwState_' + key, scalar(d.fields[key]));
      basic.append(row(label(title + ' · ' + key, field), button('应用', 'nwStateApply_' + key, () => change(text => S.setScalar(text, key, field.value)))));
    }
    target.append(basic);
    const resourceLabels = { oil: '石油', aluminium: '铝', rubber: '橡胶', tungsten: '钨', steel: '钢', chromium: '铬' }, resources = group('州根资源');
    for (const key of S.catalogs.resources) { const field = input('nwStateResource_' + key, d.resources[key] ?? ''); resources.append(row(label(resourceLabels[key] + ' · ' + key, field), button('应用', 'nwStateResourceApply_' + key, () => change(text => S.setResource(text, key, field.value))))); }
    resources.append(hint('0 表示该原生资源项为零。自定义资源、变量和未覆盖字段继续保留，可在 AST／全文定位编辑。')); target.append(resources);
    if (!d.historyScopes.length) { target.append(group('州历史', hint('此文件尚无 history 块。显式创建后可编辑归属和建筑；创建块不会自动补齐开局国家。'), button('添加空 history 块', 'nwStateCreateHistory', () => change(text => W.addStatement(text, S.describe(text).statePath, 'history', '{}'))))); return; }
    let selected = d.historyScopes.find(x => x.indices.join('.') === state.stateHistory.join('.'));
    if (!selected) selected = d.historyScopes[0]; state.stateHistory = selected.indices.slice();
    const picker = select('nwStateHistoryScope', d.historyScopes.map(x => ({ value: x.indices.join('.'), label: x.label })), selected.indices.join('.'));
    picker.onchange = () => { state.stateHistory = picker.value.split('.').map(Number); renderPanel(); };
    target.append(group('州历史目标', label('明确选择开局／日期／条件分支', picker), hint('下列表单编辑所选作用域中的原生语句，不计算最终归属。重复日期按独立记录列出；国家 TAG 子块、limit 和未知块留在 AST／全文中。')));
    const scope = selected.indices.slice(), history = W.getNode(f.content, scope).children, ownership = group('归属与控制');
    for (const [key, title] of [['owner', '拥有者'], ['controller', '控制者']]) { const rows = history.filter(n => n.key === key), field = input('nwStateHistory_' + key, scalar(rows[0])); ownership.append(row(label(title + ' TAG · ' + key, field), button('应用', 'nwStateHistoryApply_' + key, () => change(text => S.setHistory(text, scope, key, countryTag(field.value)))))); if (rows.length > 1) ownership.append(hint(key + ' 存在重复条目，请在 AST 中明确选择。')); }
    target.append(ownership);
    const operations = ['add_core_of', 'remove_core_of', 'add_claim_by', 'remove_claim_by'], claims = group('核心与宣称 · 原始语句列表');
    for (const [index, n] of history.entries()) if (operations.includes(n.key)) {
      const at = scope.concat(index), tag = input('nwStateRelation_' + index, scalar(n));
      claims.append(row(label(n.key + ' ' + n.op + ' · 行 ' + n.line, tag), button('应用 TAG', 'nwStateRelationApply_' + index, () => change(text => { const currentNode = W.getNode(text, at); if (currentNode.op !== '=' || currentNode.children || currentNode.prefix) throw Error('该记录需先在 AST 中修复为 = 标量。'); return W.setValue(text, at, countryTag(tag.value)); })), button('移除此条语句', 'nwStateRelationRemove_' + index, () => change(text => S.removeHistory(text, scope, at)))));
    }
    const command = select('nwStateRelationType', operations.map(value => ({ value, label: value })), 'add_core_of'), tag = input('nwStateRelationTag');
    claims.append(row(label('原生操作', command), label('国家 TAG', tag), button('添加语句', 'nwStateRelationAdd', () => change(text => S.addHistory(text, scope, command.value, countryTag(tag.value))))), hint('移除一条语句和写入 remove_core_of／remove_claim_by 效果不同；请按目标开局逻辑选择。')); target.append(claims);
    const existing = history.filter(n => n.key === 'buildings');
    const buildingRows = existing.length === 1 && existing[0].children && !existing[0].prefix && existing[0].op === '=' ? existing[0].children : [];
    if (existing.length > 1) target.append(hint('当前作用域 buildings 重复；表单保留原文并要求在 AST 中明确修复。'));
    const stateBuildings = group('州级建筑');
    for (const spec of S.catalogs.buildings.filter(x => x.scope === 'state')) { const value = input('nwStateBuilding_' + spec.key, scalar(buildingRows.find(n => n.key === spec.key))); stateBuildings.append(row(label(spec.label + ' · ' + spec.key, value), button('应用', 'nwStateBuildingApply_' + spec.key, () => change(text => S.setBuilding(text, scope, spec.key, value.value))))); }
    stateBuildings.append(hint('等级 0–1000 为编辑器数值范围；参考游戏定义的较小上限会显示依赖提示。实际建筑槽位、解锁和 MOD 定义仍需核对。')); target.append(stateBuildings);
    if (d.provinces.length) {
      if (!d.provinces.includes(Number(state.province))) state.province = String(d.provinces[0]);
      const province = select('nwStateProvince', d.provinces.map(value => ({ value, label: String(value) })), state.province); province.onchange = () => { state.province = province.value; renderPanel(); };
      const provincial = group('省份级建筑', label('本州 provinces 中的目标省份', province));
      const locations = buildingRows.filter(n => /^\d+$/.test(n.key || '') && Number(n.key) === Number(state.province)), provinceRows = locations.length === 1 && locations[0].children ? locations[0].children : [];
      if (locations.length > 1) provincial.append(hint('该省份有多个数字别名建筑块；先在 AST 中明确修复。'));
      for (const spec of S.catalogs.buildings.filter(x => x.scope === 'province')) { const value = input('nwProvinceBuilding_' + spec.key, scalar(provinceRows.find(n => n.key === spec.key))); provincial.append(row(label(spec.label + ' · ' + spec.key, value), button('应用', 'nwProvinceBuildingApply_' + spec.key, () => change(text => S.setBuilding(text, scope, spec.key, value.value, state.province))))); }
      provincial.append(hint('海军基地使用所选省份，不推断海岸有效性。自定义建筑与其它省份语句仍按原文保留。')); target.append(provincial);
    }
  }
  function renderPolitics(target, f, scope) {
    if (!/^history\/countries\//i.test(f.path)) target.append(hint('政治表单面向 history/countries 原生文件；当前路径请自行确认国家作用域。'));
    const simple = group('初始国家数值');
    // DOM IDs stay stable; country history uses setter effects, not modifier/trigger names.
    for (const [key, nativeKey, title, min, max, integer] of [['capital', 'capital', '首都州 ID', 1, 999999, true], ['research_slots', 'set_research_slots', '科研槽数量', 0, 100, true], ['stability', 'set_stability', '稳定度（0–1）', 0, 1, false], ['war_support', 'set_war_support', '战争支持度（0–1）', 0, 1, false], ['political_power', 'set_political_power', '初始政治点', -100000, 100000, false]]) {
      const rows = scope.filter(n => n.key === nativeKey), field = input('nwPolitical_' + key, scalar(rows[0]), 'number', { step: integer ? '1' : 'any' });
      simple.append(row(label(title + ' · ' + nativeKey, field), button('应用', 'nwPoliticalApply_' + key, () => { if (rows.some(n => n.op !== '=')) throw Error(nativeKey + ' 必须使用 =；原文保留，请在 AST／全文中明确修复。'); return change(text => W.setField(text, state.scope, nativeKey, nativeNumber(field.value, min, max, integer))); }), button('移除该项', '', () => change(text => { const at = findUnique(text, state.scope, nativeKey); return at ? W.removeNode(text, at) : text; }))));
      if (key !== nativeKey && scope.some(n => n.key === key)) simple.append(hint('发现原有 ' + key + ' 字段：原文保留，不当作 ' + nativeKey + ' 的初值，也不会自动改名或删除；请在 AST／全文中核查其上下文。'));
    }
    target.append(simple);
    const politicsRows = scope.map((n, i) => ({ n, i })).filter(x => x.n.key === 'set_politics');
    const politics = group('执政党与选举'); if (politicsRows.length > 1) politics.append(hint('此作用域有重复 set_politics；请使用 AST 明确条目，避免覆盖。'));
    else { const values = politicsRows[0]?.n.children || []; for (const [key, title, kind] of [['ruling_party', '执政意识形态 ID', 'id'], ['last_election', '上次选举（YYYY.M.D）', 'date'], ['election_frequency', '选举周期（月）', 'number'], ['elections_allowed', '允许选举', 'boolean']]) { const n = values.find(n => n.key === key), field = kind === 'boolean' ? select('nwPolitics_' + key, [{ value: '', label: '未设置' }, { value: 'yes', label: 'yes' }, { value: 'no', label: 'no' }], scalar(n)) : input('nwPolitics_' + key, scalar(n), kind === 'number' ? 'number' : 'text'); politics.append(row(label(title, field), button('应用', 'nwPoliticsApply_' + key, () => { let value = field.value.trim(); if (kind === 'number') value = nativeNumber(value, 1, 1200, true); else if (kind === 'id') value = token(value); else if (kind === 'date' && !/^\d{4}\.\d{1,2}\.\d{1,2}$/.test(value)) throw Error('日期格式为 YYYY.M.D。'); else if (kind === 'boolean' && !['yes', 'no'].includes(value)) throw Error('请选择 yes 或 no。'); return change(text => setNested(text, state.scope, 'set_politics', key, value)); }))); } }
    target.append(politics);
    const popularities = group('政党支持度（百分数，总和应为 100）');
    const popularityBlocks = scope.map((n, i) => ({ n, at: state.scope.concat(i) })).filter(x => x.n.key === 'set_popularities');
    for (const [index, b] of popularityBlocks.entries()) { popularities.append(e('strong', 'set_popularities #' + (index + 1))); if (!b.n.children) { popularities.append(hint('非代码块；请使用 AST。')); continue; } for (const [j, n] of b.n.children.entries()) { const v = input('nwPopularity_' + index + '_' + j, scalar(n), 'number', { min: 0, max: 100, step: 'any' }); popularities.append(row(label(n.key, v), button('应用', '', () => change(text => W.setValue(text, b.at.concat(j), nativeNumber(v.value, 0, 100)))), button('删除政党', '', () => change(text => W.removeNode(text, b.at.concat(j)))))); } }
    const party = input('nwPartyId'), popularity = input('nwPartyValue', '0', 'number'); popularities.append(row(label('政党 / 意识形态 ID', party), label('支持度', popularity), button('添加／更新政党', 'nwPartyAdd', () => change(text => setNested(text, state.scope, 'set_popularities', token(party.value), nativeNumber(popularity.value, 0, 100)))))); target.append(popularities);
    const ideas = group('初始法律、国家精神与可用人物');
    const known = ['add_ideas', 'remove_ideas', 'recruit_character', 'activate_advisor', 'deactivate_advisor'];
    for (const [index, n] of scope.entries()) if (known.includes(n.key)) { const at = state.scope.concat(index), field = input('nwPoliticalRef_' + index, valueText(f.content, n)); ideas.append(row(label(n.key + ' · 行 ' + n.line + '（原生值／列表）', field), button('应用', '', () => change(text => W.setValue(text, at, field.value))), button('删除', '', () => change(text => W.removeNode(text, at))))); }
    const type = select('nwReferenceType', [{ value: 'add_ideas', label: '添加法律／精神' }, { value: 'remove_ideas', label: '移除法律／精神' }, { value: 'recruit_character', label: '招募人物引用' }, { value: 'activate_advisor', label: '顾问上任' }, { value: 'deactivate_advisor', label: '顾问离任' }], 'add_ideas'), id = input('nwReferenceId'); ideas.append(row(label('操作', type), label('定义 ID', id), button('添加引用', 'nwReferenceAdd', () => change(text => W.addStatement(text, state.scope, type.value, token(id.value))))), hint('法律、顾问、理论家、军队参谋等使用目标环境的 ideas／characters 定义。招募人物并不保证所有角色已激活。角色定义可打开 common/characters 文件的“人物与任用”页；头像只保存引用，不生成素材。')); target.append(ideas);
    const oob = group('初始军队引用'); for (const key of ['oob', 'set_oob', 'set_air_oob', 'set_naval_oob']) { const existing = scope.find(n => n.key === key), value = input('nwOob_' + key, scalar(existing)); oob.append(row(label(key + '（history/units 下不含 .txt 的文件名）', value), button('应用', 'nwOobApply_' + key, () => change(text => W.setField(text, state.scope, key, quote(token(value.value))))))); } oob.append(hint('set_oob 会替换本国之前注册的无 key 初始 OOB。保留原文件中的 DLC／日期条件，选择正确分支编辑；不要把立即加载的 load_oob 当开局数量编辑。')); target.append(oob);
  }
  const diplomacy = {
    give_guarantee: { label: '保障独立（本国→目标）', fields: [['target', '目标 TAG', 'tag']] },
    give_military_access: { label: '给予军事通行（允许目标进入本国）', fields: [['target', '目标 TAG', 'tag']] },
    diplomatic_relation: { label: '外交条约（互不侵犯等）', fields: [['country', '对方 TAG', 'tag'], ['relation', '关系类型（如 non_aggression_pact）', 'id'], ['active', '生效 yes／no', 'boolean']] },
    add_to_faction: { label: '将目标加入本国阵营', fields: [['target', '目标 TAG', 'tag']] },
    create_faction_from_template: { label: '按阵营模板建阵营', fields: [['template', 'common/factions 下模板 ID', 'id']] },
    create_faction: { label: '建立阵营（旧原生形式）', fields: [['name', '阵营名称', 'string']] },
    add_opinion_modifier: { label: '本国对目标关系修正', fields: [['target', '目标 TAG', 'tag'], ['modifier', 'common/opinion_modifiers 定义 ID', 'id']] },
    set_autonomy: { label: '设置目标附庸关系', fields: [['target', '目标 TAG', 'tag'], ['autonomous_state', '自治等级定义 ID', 'id'], ['freedom_level', '自由度（0–1，可空）', 'number']] }
  };
  function renderDiplomacy(target, f, scope) {
    target.append(hint('当前作用域国家发起下列操作；给通行权、保障独立和关系修正的方向有区别。已有未知字段以原生文本保留，可在 AST 中编辑。'));
    for (const [index, n] of scope.entries()) if (Object.prototype.hasOwnProperty.call(diplomacy, n.key) || ['puppet', 'military_access'].includes(n.key)) { const at = state.scope.concat(index), block = group(n.key + ' · 行 ' + n.line), original = e('textarea', undefined, { id: 'nwDiplomacyExisting_' + index, value: valueText(f.content, n), rows: 3 }); block.append(label('此条关系的原生值（包括未覆盖字段）', original), row(button('应用此条', '', () => change(text => W.setValue(text, at, original.value))), button('删除关系', '', () => change(text => W.removeNode(text, at))))); target.append(block); }
    const type = select('nwDiplomacyType', Object.entries(diplomacy).map(([value, spec]) => ({ value, label: spec.label + ' · ' + value })), 'give_guarantee'), fields = e('div', '', { id: 'nwDiplomacyFields' }), add = button('添加外交关系', 'nwDiplomacyAdd', () => { const key = type.value, spec = diplomacy[key], values = {}; for (const [name, , kind] of spec.fields) { const raw = $('nwDip_' + name).value.trim(); if (!raw && key === 'set_autonomy' && name === 'freedom_level') continue; values[name] = kind === 'tag' ? countryTag(raw) : kind === 'id' ? token(raw) : kind === 'number' ? nativeNumber(raw, 0, 1) : kind === 'boolean' ? booleanToken(raw) : quote(raw); if (kind === 'string' && !raw) throw Error('请填写阵营名称。'); } const value = key === 'create_faction' ? values.name : key === 'create_faction_from_template' ? values.template : ['give_guarantee', 'give_military_access', 'add_to_faction'].includes(key) ? values.target : '{ ' + Object.entries(values).map(([k, v]) => k + ' = ' + v).join(' ') + ' }'; return change(text => W.addStatement(text, state.scope, key, value)); });
    function draw() { fields.replaceChildren(); for (const [name, title, kind] of diplomacy[type.value].fields) fields.append(label(title, kind === 'boolean' ? select('nwDip_' + name, [{ value: 'yes', label: 'yes' }, { value: 'no', label: 'no' }], 'yes') : input('nwDip_' + name, name === 'relation' ? 'non_aggression_pact' : '', kind === 'number' ? 'number' : 'text', kind === 'number' ? { min: 0, max: 1, step: 'any' } : {}))); }
    type.onchange = draw; draw(); target.append(group('新增关系', label('外交操作', type), fields, add));
  }
  function renderTechnology(target, f, scope) {
    target.append(hint('这里编辑该国家的初始 set_technology 解锁／等级，0 表示未解锁；科技 ID 来自目标游戏／MOD。科技树定义本身请打开 common/technologies 原生文件。未覆盖字段保留。'));
    const blocks = scope.map((n, i) => ({ n, at: state.scope.concat(i) })).filter(x => x.n.key === 'set_technology');
    for (const [index, b] of blocks.entries()) { const box = group('set_technology #' + (index + 1) + ' · 行 ' + b.n.line); if (!b.n.children) { box.append(hint('此条不是代码块，请使用 AST 修复。')); target.append(box); continue; } const table = e('table', '', { class: 'nw-table' }); for (const [j, n] of b.n.children.entries()) { if (n.key === 'popup' || n.children || ['if', 'limit'].includes(n.key)) { box.append(hint(n.key + ' 保留为原生控制或动态代码块；可在 AST 编辑。')); continue; } const tr = e('tr'), key = e('td', n.key), td = e('td'), value = input('nwTech_' + index + '_' + j, scalar(n), 'number', { min: 0, max: 100, step: 1 }); td.append(value); const actions = e('td'); actions.append(button('应用', '', () => change(text => W.setValue(text, b.at.concat(j), nativeNumber(value.value, 0, 100, true)))), button('移除记录', '', () => change(text => W.removeNode(text, b.at.concat(j))))); tr.append(key, td, actions); table.append(tr); } box.append(table); target.append(box); }
    const id = input('nwTechnologyId'), level = input('nwTechnologyLevel', '1', 'number', { min: 0, max: 100, step: 1 }); target.append(group('添加／更新初始科技', row(label('科技 ID', id), label('等级（0 不解锁；通常 1）', level), button('应用科技', 'nwTechnologyApply', () => { const techId = token(id.value); if (['popup', 'if', 'limit'].includes(techId)) throw Error('该名称为原生控制字段，请使用 AST 编辑。'); return change(text => setNested(text, state.scope, 'set_technology', techId, nativeNumber(level.value, 0, 100, true))); }))));
  }
  function renderArmy(target, f, scope) {
    if (!/^history\/units\//i.test(f.path)) target.append(hint('初始军队表单面向 history/units/*.txt；请核对文件和国家 history 的 OOB 引用。'));
    const templates = scope.map((n, i) => ({ n, at: state.scope.concat(i) })).filter(x => x.n.key === 'division_template');
    const names = templates.map(t => scalar(t.n.children?.find(n => n.key === 'name')));
    const box = group('开局师编制'); const picker = select('nwTemplatePick', templates.map((t, i) => ({ value: i, label: names[i] || '未命名编制 #' + (i + 1) })), state.template); picker.onchange = () => { state.template = Number(picker.value); renderPanel(); }; box.append(label('编制定义', picker));
    const selected = templates[Math.min(state.template, templates.length - 1)];
    if (selected?.n.children) { const name = input('nwArmyTemplateName', names[Math.min(state.template, names.length - 1)]); box.append(row(label('编制原生名称', name), button('应用名称', 'nwArmyTemplateRename', () => { if (!name.value.trim()) throw Error('编制名称不能为空。'); const oldName = names[Math.min(state.template, names.length - 1)], newName = name.value; if (names.some((v, i) => i !== state.template && v === newName)) throw Error('本作用域已存在该编制名称。'); return change(text => { text = W.setField(text, selected.at, 'name', quote(newName)); const edits = []; function collect(rows, at = state.scope) { rows.forEach((n, i) => { const path = at.concat(i); if (n.key === 'division_template' && n.children && n.children.some(child => child.key === 'name' && !child.children && child.value === oldName) && path.join('.') !== selected.at.join('.')) throw Error('当前作用域含嵌套同名编制；请选取不含遮蔽定义的明确作用域再改名。'); if (n.key === 'division' && n.children) n.children.forEach((child, j) => { if (child.key === 'division_template' && !child.children && child.value === oldName) edits.push(path.concat(j)); }); if (n.children) collect(n.children, path); }); } collect(children(text, state.scope)); for (const path of edits) text = W.setValue(text, path, quote(newName)); return text; }); })), hint('更改编制名会同步当前作用域内未被同名定义遮蔽的部署引用；遇同名嵌套定义会明确拒绝。其它原生字段、兄弟作用域和跨文件外部依赖保留。'));
      for (const kind of ['regiments', 'support']) { const block = selected.n.children.map((n, i) => ({ n, at: selected.at.concat(i) })).find(x => x.n.key === kind), part = group(kind === 'regiments' ? '战斗营格子' : '支援连格子'); if (block?.n.children) for (const [j, cell] of block.n.children.entries()) { const unit = input('nwCellUnit_' + kind + '_' + j, cell.key), x = input('nwCellX_' + kind + '_' + j, scalar(cell.children?.find(n => n.key === 'x')), 'number', { min: 0, max: 4 }), y = input('nwCellY_' + kind + '_' + j, scalar(cell.children?.find(n => n.key === 'y')), 'number', { min: 0, max: 4 }); part.append(row(label('单位 ID', unit), label('列 X', x), label('行 Y', y), button('应用坐标', '', () => { if (unit.value.trim() !== cell.key) throw Error('修改单位类型请先删除此格并添加新类型；未知格内字段会保留。'); return change(text => { text = W.setField(text, block.at.concat(j), 'x', nativeNumber(x.value, 0, kind === 'support' ? 0 : 4, true)); return W.setField(text, block.at.concat(j), 'y', nativeNumber(y.value, 0, 4, true)); }); }), button('删除格子', '', () => change(text => W.removeNode(text, block.at.concat(j)))))); }
        const unit = input('nwAddUnit_' + kind, kind === 'regiments' ? 'infantry' : 'engineer'), x = input('nwAddX_' + kind, '0', 'number'), y = input('nwAddY_' + kind, '0', 'number'); part.append(row(label('新单位 ID', unit), label('列 X', x), label('行 Y', y), button('添加格子', 'nwAddCell_' + kind, () => change(text => { const b = ensureBlock(text, selected.at, kind); return W.addStatement(b.source, b.at, token(unit.value), '{ x = ' + nativeNumber(x.value, 0, kind === 'support' ? 0 : 4, true) + ' y = ' + nativeNumber(y.value, 0, 4, true) + ' }'); })))); box.append(part); }
    }
    const newTemplate = input('nwNewTemplateName', 'New Infantry'); box.append(row(label('新编制名称', newTemplate), button('新增步兵编制', 'nwNewTemplate', () => { const name = newTemplate.value.trim(); if (!name) throw Error('名称不能为空。'); state.template = templates.length; return change(text => W.addStatement(text, state.scope, 'division_template', '{\n  name = ' + quote(name) + '\n  regiments = { infantry = { x = 0 y = 0 } }\n}')); }))); target.append(box);
    const units = scope.map((n, i) => ({ n, at: state.scope.concat(i) })).filter(x => x.n.key === 'units');
    const deployed = group('已部署的初始陆军师'); let count = 0;
    for (const b of units) if (b.n.children) for (const [j, n] of b.n.children.entries()) if (n.key === 'division' && n.children) { count++; const at = b.at.concat(j), fields = e('div', '', { class: 'nw-row' }); for (const [key, title, kind, min, max] of [['name', '名称', 'text'], ['division_template', '编制名称', 'text'], ['location', '省份 ID', 'number', 1, 999999], ['start_experience_factor', '经验因子', 'number', 0, 1], ['start_equipment_factor', '装备因子', 'number', 0, 1], ['start_manpower_factor', '人力因子', 'number', 0, 1]]) { const value = scalar(n.children.find(c => c.key === key)), field = input('nwDivision_' + b.at.join('_') + '_' + j + '_' + key, value, kind === 'number' ? 'number' : 'text', { step: 'any' }); field.dataset.divisionField = key; fields.append(label(title, field)); }
        deployed.append(group('部署师 #' + count + ' · 行 ' + n.line, fields, row(button('应用此师', '', () => { const values = [...fields.querySelectorAll('[data-division-field]')].map(el => [el.dataset.divisionField, el.value.trim()]); return change(text => { for (const [key, value] of values) if (value) text = W.setField(text, at, key, ['name', 'division_template'].includes(key) ? quote(value) : nativeNumber(value, key === 'location' ? 1 : 0, key === 'location' ? 999999 : 1, key === 'location')); return text; }); }), button('删除此师', '', () => change(text => W.removeNode(text, at)))))); }
    deployed.prepend(hint('当前作用域 ' + count + ' 个部署师；省份 ID 与州 ID 不同。数量来自实际 division 条目，不使用国策 create_unit 代替。')); target.append(deployed);
    const template = input('nwBatchTemplate', names[0] || ''), name = input('nwBatchName', 'Infantry Division'), quantity = input('nwBatchCount', '1', 'number', { min: 1, max: 1000 }), location = input('nwBatchLocation', '1', 'number', { min: 1 }), experience = input('nwBatchExperience', '0', 'number', { min: 0, max: 1, step: 'any' }), equipment = input('nwBatchEquipment', '1', 'number', { min: 0, max: 1, step: 'any' }), manpower = input('nwBatchManpower', '1', 'number', { min: 0, max: 1, step: 'any' });
    target.append(group('批量增加初始部署师', row(label('引用编制名称', template), label('师名（多师自动加序号）', name), label('数量', quantity), label('位置省份 ID', location)), row(label('经验因子', experience), label('装备因子', equipment), label('人力因子', manpower)), button('增加这些初始师', 'nwBatchAdd', () => { const amount = Number(nativeNumber(quantity.value, 1, 1000, true)), loc = nativeNumber(location.value, 1, 999999, true), exp = nativeNumber(experience.value, 0, 1), eq = nativeNumber(equipment.value, 0, 1), man = nativeNumber(manpower.value, 0, 1); if (!template.value.trim() || !name.value.trim()) throw Error('请填写编制名与师名。'); if (!names.includes(template.value)) throw Error('所引用编制必须在本 OOB 当前作用域定义。'); return change(text => { let b = ensureBlock(text, state.scope, 'units'); text = b.source; for (let i = 1; i <= amount; i++) text = W.addStatement(text, b.at, 'division', '{ name = ' + quote(name.value + (amount > 1 ? ' ' + i : '')) + ' division_template = ' + quote(template.value) + ' location = ' + loc + ' start_experience_factor = ' + exp + ' start_equipment_factor = ' + eq + ' start_manpower_factor = ' + man + ' }'); return text; }, '已写入 ' + amount + ' 个初始 division 条目。'); }), hint('不创建训练队列。海军、空军、装备变体和其它 OOB 字段保留，可在 AST／全文编辑。兵种、装备与省份仍依赖目标环境。')));
  }
  function renderAst(target, f) {
    const entries = [{ value: '', label: '文件根（用于新增根字段）' }];
    function walk(rows, path = [], depth = 0) { for (const [index, n] of rows.entries()) { if (entries.length >= 15000) break; const at = path.concat(index); entries.push({ value: at.join('.'), label: '  '.repeat(depth) + (n.key === null ? '列表值' : n.key) + ' ' + (n.op || '') + ' ' + (n.children ? '{ … }' : String(n.value).slice(0, 100)) + ' · L' + n.line }); if (n.children && depth < 31) walk(n.children, at, depth + 1); } }
    walk(parse(f)); const picker = select('nwAstPick', entries, ''); picker.size = 10; picker.className = 'nw-ast';
    const key = input('nwAstKey'), value = e('textarea', undefined, { id: 'nwAstValue', rows: 4 }), preview = e('pre', '', { id: 'nwAstPreview', class: 'nw-import-report' });
    function indices() { return picker.value ? picker.value.split('.').map(Number) : []; }
    function draw() { const at = indices(), n = at.length ? W.getNode(current().content, at) : null; key.value = n?.key || ''; value.value = n ? valueText(current().content, n) : ''; preview.textContent = n ? current().content.slice(n.start, n.end) : '选择代码块后可添加子字段；选择标量可修改其值。'; }
    picker.onchange = draw; draw();
    target.append(hint('AST 按原生语句定位，包含未知字段和列表。修改值只替换该值的源文本；注释与未选字段不动。选择器最多显示 15000 条，完整内容始终保留。'), picker, preview, label('字段 key（所选语句改名，或新增字段）', key), label('原生值（标量、带引号字符串或 { 代码块 }）', value), row(button('应用字段 key', 'nwAstRename', () => { const at = indices(); if (!at.length) throw Error('请先选择语句。'); return change(text => W.renameNode(text, at, key.value.trim())); }), button('应用所选值', 'nwAstApply', () => { const at = indices(); if (!at.length) throw Error('请先选择语句。'); return change(text => W.setValue(text, at, value.value)); }), button('添加子字段', 'nwAstAdd', () => { const at = indices(); if (at.length && !W.getNode(current().content, at).children) throw Error('请选代码块或文件根。'); return change(text => W.addStatement(text, at, key.value.trim(), value.value)); }), button('删除所选语句', 'nwAstDelete', () => { const at = indices(); if (!at.length) throw Error('不能删除整个文件根；请用删除文件。'); return change(text => W.removeNode(text, at)); })));
  }
  // Textarea normalizes line endings; map only the actual input diff back to exact source.
  function exactRawEdit(original, value) {
    let display = '', offsets = [0];
    for (let i = 0; i < original.length;) { const c = original[i++]; if (c === '\r') { if (original[i] === '\n') i++; display += '\n'; } else display += c; offsets.push(i); }
    if (display === value) return original;
    let prefix = 0, suffix = 0; while (prefix < display.length && prefix < value.length && display[prefix] === value[prefix]) prefix++;
    while (suffix < display.length - prefix && suffix < value.length - prefix && display[display.length - 1 - suffix] === value[value.length - 1 - suffix]) suffix++;
    const newline = original.match(/\r\n|\r|\n/)?.[0] || '\n';
    return original.slice(0, offsets[prefix]) + value.slice(prefix, value.length - suffix).replace(/\n/g, newline) + original.slice(offsets[display.length - suffix]);
  }
  function renderSource(target, f) { target.replaceChildren(); const raw = e('textarea', undefined, { id: 'nwRaw', value: f.content, rows: 20, spellcheck: false }), pending = e('p', '', { id: 'nwRawPending' }); state.rawBase = f.content; state.rawExact = f.content; state.rawDirty = false; raw.oninput = () => { state.rawExact = exactRawEdit(state.rawExact, raw.value); state.rawDirty = state.rawExact !== state.rawBase; pending.textContent = state.rawDirty ? '全文尚未应用；切换文件／关闭／保存前会先校验并提交。' : ''; }; target.append(hint('编辑真实原生文本。代码块按语法检查；不执行脚本，不把自然语言变成游戏效果。未改动部分的 BOM、CRLF、注释与未知字段按原文保留。'), raw, pending, row(button('应用全文', 'nwRawApply', commitPending), button('撤销未应用全文', 'nwRawDiscard', () => { state.rawDirty = false; renderSource(target, current()); }))); }
  function commitPending() { if (!state.rawDirty) return true; const f = current(), raw = $('nwRaw'); if (!f || !raw) return true; return protect(() => { const content = state.rawExact, base = state.rawBase; if (isScript(f.path)) W.parseScript(content, f.path); const ok = editFiles(rows => { const target = rows.find(x => x.id === f.id); if (!target || target.content !== base) throw Error('原文件已被其它操作更改；复制当前全文草稿后刷新。'); target.content = content; }, '原生全文已提交。'); if (ok) { state.rawDirty = false; state.rawBase = content; state.rawExact = content; } return ok; }); }
  function showDiagnostics() { if (!commitPending()) return; const result = W.inspectFiles(files()); const issues = [...(result.errors || []), ...(result.warnings || []), ...(result.stateWarnings || []), ...(result.characterWarnings || [])]; status((result.ok ? '原生语法与有限语义校验通过。' : '原生校验未通过。') + '\n' + issues.map(x => (x.path || '') + (x.line ? ':' + x.line : '') + ' [' + x.code + '] ' + x.message).join('\n') + '\nengineVerified=false', !result.ok); }
  async function previewDirectory() {
    const epoch = ++state.epoch; state.pending = null; $('nwImportApply').disabled = true; const chosen = [...$('nwDirectory').files]; if (!chosen.length) return;
    try { const maxFiles = 1100; if (chosen.length > maxFiles) throw Error('文件数超过 ' + maxFiles + '。'); let total = 0; const map = Object.create(null), paths = chosen.map(f => f.webkitRelativePath || f.name), first = paths[0].split('/')[0], strip = chosen.every((f, i) => f.webkitRelativePath && paths[i].startsWith(first + '/'));
      for (const [i, file] of chosen.entries()) { total += file.size; if (total > 128 * 1024 * 1024) throw Error('原生目录／导出包原始字节总数超过 128 MiB。'); const path = strip ? paths[i].slice(first.length + 1) : paths[i]; if (Object.prototype.hasOwnProperty.call(map, path)) throw Error('重复文件路径：' + path); map[path] = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()); if (epoch !== state.epoch || !dialog.open) return; }
      const report = N.inspectNativeFiles(map, { mode: 'workspace' }); if (epoch !== state.epoch || !dialog.open) return; $('nwImportReport').textContent = JSON.stringify({ ok: report.ok, sourceFiles: report.sourceFiles, errors: report.errors, warnings: report.warnings, unsupported: report.unsupported, engineVerified: false }, null, 2); if (!report.ok || !report.project) { status('目录预览未通过；工程未更改。', true); return; } if (report.project.trees?.some(t => t.nodes?.length) || report.project.ideas?.length || report.project.templates?.length) { throw Error('该包还包含结构化国策、精神或编制，不能只加入原生文件而丢失内容。请关闭此窗口，使用顶部“导入原生文件”完整预览并替换工程。'); } state.pending = report.project.nativeFiles; if (!Array.isArray(state.pending)) throw Error('导入器未返回 nativeFiles。'); $('nwImportApply').disabled = false; status('已预览 ' + state.pending.length + ' 份原生文件；点击加入后进入当前工程，原文未知字段保留。');
    } catch (error) { if (epoch === state.epoch) status('目录预览失败：' + error.message, true); }
  }
  function applyDirectory() { if (!state.pending || !commitPending()) return; const incoming = state.pending; const ok = editFiles(rows => { const paths = new Set(rows.map(f => f.path.toLowerCase())); for (const f of incoming) { if (paths.has(f.path.toLowerCase())) throw Error('工程已存在路径：' + f.path + '；未加入任何文件。'); paths.add(f.path.toLowerCase()); } for (const f of incoming) { const id = freshId(rows); rows.push({ id, path: f.path, content: f.content }); state.id = id; } }, '原生文件已加入当前工程；可以保存、校验与导出。'); if (ok) { state.pending = null; $('nwImportApply').disabled = true; } }
  build();
  opener.onclick = () => { if (!commitPending()) return; refresh(); dialog.showModal(); };
  dialog.addEventListener('cancel', event => { if (!commitPending()) event.preventDefault(); });
  dialog.addEventListener('close', () => { state.epoch++; state.pending = null; $('nwImportApply').disabled = true; });
  Object.defineProperty(window, 'FocusForgeNativeUI', { value: Object.freeze({ refresh: () => { if (dialog.open && !state.rawDirty) refresh(); }, commitPending }) });
})();
