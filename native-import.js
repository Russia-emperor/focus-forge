/* Focus Forge Native Import: finite, fail-closed Clausewitz subset. */
(function (root, factory) {
  'use strict';
  const core = typeof module === 'object' && module.exports ? require('./core.js') : root.FocusForge;
  const workspace = typeof module === 'object' && module.exports ? require('./native-workspace.js') : root.FocusForgeWorkspace;
  const api = factory(core, workspace);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FocusForgeNative = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (coreApi, Workspace) {
  'use strict';
  const LIMITS = Object.freeze({ files: 128, perFile: 4 * 1024 * 1024, total: 8 * 1024 * 1024, depth: 32, tokens: 200000 });
  const IDENT = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
  const TAG = /^[A-Z][A-Z0-9]{2}$/;
  const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const plain = o => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    const proto = Object.getPrototypeOf(o); if (proto === null) return true;
    const desc = Object.getOwnPropertyDescriptor(proto, 'constructor');
    if (!desc || typeof desc.value !== 'function' || Object.getPrototypeOf(proto) !== null) return false;
    const nativePrototype = Object.getOwnPropertyDescriptor(desc.value, 'prototype');
    return !!nativePrototype && nativePrototype.value === proto && Function.prototype.toString.call(desc.value) === Function.prototype.toString.call(Object);
  };
  const issue = (path, line, code, message) => ({ path, line: Number.isInteger(line) ? line : 1, code, message });
  class ParseFailure extends Error {
    constructor(path, token, code, message) { super(message); this.path = path; this.line = token && token.line || 1; this.code = code || 'syntax'; }
  }
  function fail(path, token, code, message) { throw new ParseFailure(path, token, code, message); }

  function normalizeFiles(input, limits = LIMITS) {
    if (!plain(input)) throw new ParseFailure('$', null, 'file_map', 'files 必须是相对 POSIX 路径到 UTF-8 文本的普通对象。');
    const keys = Reflect.ownKeys(input);
    // A compiler package contains the embedded JSON plus all source files. Native
    // per-file limits still apply after exact embedded recompilation validation.
    const embeddedPackage = keys.some(k => typeof k === "string" && k.split("/").at(-1) === "focus-forge-project.json");
    if (embeddedPackage) limits = {files: 1100, perFile: 4*1024*1024, total: 128*1024*1024};
    if (!keys.length) throw new ParseFailure('$', null, 'empty', '没有收到任何文件。');
    if (keys.length > limits.files) throw new ParseFailure('$', null, 'limit_files', `文件数超过 ${limits.files}。`);
    const result = Object.create(null), folded = new Set(); let total = 0;
    for (const key of keys) {
      if (typeof key !== 'string') throw new ParseFailure('$', null, 'path_type', 'ZIP 路径必须是文本。');
      const d = Object.getOwnPropertyDescriptor(input, key);
      if (!d || d.get || d.set) throw new ParseFailure(key, null, 'accessor', '不接受文件访问器属性。');
      const path = key;
      if (!path || path.length > 512 || path.startsWith('/') || /[\\<>:"|?*\u0000-\u001f\u007f]/.test(path))
        throw new ParseFailure(path || '$', null, 'unsafe_path', '拒绝绝对路径、反斜杠、Windows 禁用字符、控制字符或超过 512 字符的路径。');
      const parts = path.split('/');
      if (parts.some(s => !s || s === '.' || s === '..' || FORBIDDEN.has(s) || /[. ]$/.test(s) || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s)))
        throw new ParseFailure(path, null, 'unsafe_path', '路径段为空、相对跳转或为 Windows 保留名。');
      const lower = path.toLowerCase();
      if (folded.has(lower)) throw new ParseFailure(path, null, 'duplicate_path', '存在大小写不敏感的重复路径。');
      folded.add(lower);
      if (typeof d.value !== 'string') throw new ParseFailure(path, null, 'file_type', '仅接受 UTF-8 文本文件；二进制和非文本值不支持。');
      const text = d.value;
      const perFile = embeddedPackage && path.split("/").at(-1) === "focus-forge-project.json" ? 112*1024*1024 : limits.perFile;
      if (text.length > perFile) throw new ParseFailure(path, null, 'limit_file', `单文件超过 ${limits.perFile} 个 UTF-16 字符。`);
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new ParseFailure(path, null, 'control_character', '文件含不支持的控制字符。');
      total += text.length;
      if (total > limits.total) throw new ParseFailure(path, null, 'limit_total', `总文本超过 ${limits.total} 个 UTF-16 字符。`);
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff) { const n = text.charCodeAt(++i); if (!(n >= 0xdc00 && n <= 0xdfff)) throw new ParseFailure(path, null, 'unicode', '文件含无效 UTF-16 代理字符。'); }
        else if (c >= 0xdc00 && c <= 0xdfff) throw new ParseFailure(path, null, 'unicode', '文件含无效 UTF-16 代理字符。');
      }
      if (FORBIDDEN.has(path)) throw new ParseFailure(path, null, 'unsafe_path', '拒绝危险原型字段路径。');
      result[path] = text;
    }
    return result;
  }

  function tokenize(path, source) {
    const tokens = []; let i = 0, line = 1;
    const push = (value, quoted, startLine, start, end) => { tokens.push({ value, quoted, line: startLine, start, end }); if (tokens.length > LIMITS.tokens) fail(path, { line }, 'limit_tokens', `词法 token 超过 ${LIMITS.tokens}。`); };
    while (i < source.length) {
      const ch = source[i];
      if (ch === '\ufeff' && i === 0) { i++; continue; }
      if (/\s/.test(ch)) { if (ch === '\n') line++; i++; continue; }
      if (ch === '#') { while (i < source.length && source[i] !== '\n') i++; continue; }
      const start = i, startLine = line;
      if ('{}=< >'.includes(ch) && ch !== ' ') { push(ch, false, startLine, i, i + 1); i++; continue; }
      if (ch === '"') {
        i++; let value = '', closed = false;
        while (i < source.length) {
          const c = source[i++];
          if (c === '"') { closed = true; break; }
          if (c === '\n') line++;
          if (c === '\\') {
            if (i >= source.length) fail(path, { line: startLine }, 'truncated_string', '引号字符串在转义符后截断。');
            const escaped = source[i++];
            if (escaped === 'n') value += '\n';
            else if (escaped === '"' || escaped === '\\') value += escaped;
            else if (escaped === 't') value += '\t';
            else fail(path, { line: startLine }, 'unsupported_escape', `不支持字符串转义 \\${escaped}。`);
          } else value += c;
        }
        if (!closed) fail(path, { line: startLine }, 'truncated_string', '引号字符串未闭合。');
        push(value, true, startLine, start, i); continue;
      }
      while (i < source.length && !/[\s{}=<>#"]/.test(source[i])) i++;
      if (i === start) fail(path, { line }, 'unexpected_char', `无法识别字符 ${JSON.stringify(source[i])}。`);
      push(source.slice(start, i), false, startLine, start, i);
    }
    return tokens;
  }
  function parseScript(path, source) {
    const ts = tokenize(path, source); let at = 0;
    function entries(nested, depth, parent) {
      if (depth > LIMITS.depth) fail(path, ts[at], 'limit_depth', `脚本嵌套超过 ${LIMITS.depth} 层。`);
      const out = [];
      while (at < ts.length && ts[at].value !== '}') {
        const key = ts[at++];
        if (key.quoted || key.value === '{' || key.value === '=' || key.value === '<' || key.value === '>') fail(path, key, 'syntax', '字段名必须是未加引号的安全原生标识符。');
        const op = ts[at++];
        if (!op || !['=', '<', '>'].includes(op.value) || op.quoted) fail(path, op || key, 'syntax', `字段 ${key.value} 缺少受支持的赋值符。`);
        const value = ts[at++];
        if (!value) fail(path, key, 'truncated', `字段 ${key.value} 缺少值。`);
        if (value.value === '{' && !value.quoted) out.push({ key: key.value, op: op.value, value: entries(true, depth + 1, key.value), line: key.line });
        else if (['}', '=', '<', '>'].includes(value.value) && !value.quoted) fail(path, value, 'syntax', `字段 ${key.value} 的值不完整。`);
        else out.push({ key: key.value, op: op.value, value: value.value, quoted: value.quoted, line: key.line });
      }
      if (nested) { const close = ts[at++]; if (!close || close.value !== '}') fail(path, close || ts[ts.length - 1], 'truncated_block', `字段 ${parent || ''} 的代码块未闭合。`); }
      return out;
    }
    const ast = entries(false, 0, '');
    if (at !== ts.length) fail(path, ts[at], 'trailing', '根级闭合符或尾随语法不合法。');
    return ast;
  }
  function fields(rows, path, allowed, repeat = []) {
    const out = Object.create(null);
    for (const r of rows) {
      if (FORBIDDEN.has(r.key)) fail(path, r, 'prototype', `拒绝危险字段 ${r.key}。`);
      if (!allowed.includes(r.key)) fail(path, r, 'unsupported_field', `不支持字段 ${r.key}；为避免丢失数据，已拒绝导入。`);
      if (own(out, r.key) && !repeat.includes(r.key)) fail(path, r, 'duplicate_field', `字段 ${r.key} 重复。`);
      if (repeat.includes(r.key)) { if (!own(out, r.key)) out[r.key] = []; out[r.key].push(r); }
      else out[r.key] = r;
    }
    Object.defineProperty(out, '__rows', { value: rows.slice(), enumerable: false });
    return out;
  }
  function req(map, key, path) { const r = map[key]; if (!r) fail(path, null, 'missing_field', `缺少字段 ${key}。`); return r; }
  function scalar(row, path) { if (!row || Array.isArray(row.value) || row.quoted) fail(path, row, 'field_type', '此处需要未加引号的单一原生标量。'); return row.value; }
  function number(row, path, integer = false) {
    if (row && row.op !== '=') fail(path, row, 'unsupported_operator', `此字段不支持比较符 ${row.op}。`);
    const s = scalar(row, path); if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) fail(path, row, 'number', `不支持数字 ${s}；需要普通十进制字面量。`);
    const n = Number(s); if (!Number.isFinite(n) || (integer && !Number.isInteger(n))) fail(path, row, 'number', '数值超出有限范围或需要整数。'); return n;
  }
  function eq(row, path) { if (row.op !== '=') fail(path, row, 'unsupported_operator', `不支持比较符 ${row.op}。`); }
  function requireIdentifier(value, row, path) { if ((row && row.quoted) || FORBIDDEN.has(value) || !IDENT.test(value)) fail(path, row, 'identifier', `标识符 ${value} 不符合安全 ID 语法。`); return value; }
  function oneBlock(row, path) { eq(row, path); if (!Array.isArray(row.value)) fail(path, row, 'field_type', '需要代码块。'); return row.value; }
  function oneScalar(row, path) { eq(row, path); return scalar(row, path); }
  function selectorTag(tree, path) {
    const c = fields(oneBlock(tree, path + '.country'), path + '.country', ['factor', 'modifier'], ['modifier']);
    if (number(req(c, 'factor', path + '.country'), path + '.country.factor') !== 10) fail(path + '.country', c.factor, 'selector', '仅支持 Focus Forge 的 factor = 10 选择器。');
    const mods = c.modifier || [];
    if (!Array.isArray(mods) || mods.length !== 2) fail(path + '.country.modifier', c.modifier, 'selector', '国家选择器必须是本工具精确的双 modifier 形式。');
    const a = fields(oneBlock(mods[0], path + '.country.modifier[0]'), path + '.country.modifier[0]', ['add', 'tag']);
    const b = fields(oneBlock(mods[1], path + '.country.modifier[1]'), path + '.country.modifier[1]', ['factor', 'NOT']);
    if (!a.add || number(a.add, path + '.country.modifier[0].add', true) !== 100 || !a.tag || !b.factor || number(b.factor, path + '.country.modifier[1].factor') !== 0 || !b.NOT)
      fail(path + '.country', tree.country, 'selector', '国家选择器不是 Focus Forge 的有限格式。');
    const tag = oneScalar(a.tag, path + '.country.modifier[0].tag');
    const not = fields(oneBlock(b.NOT, path + '.country.modifier[1].NOT'), path + '.country.modifier[1].NOT', ['tag']);
    if (oneScalar(req(not, 'tag', path + '.country.modifier[1].NOT'), path + '.country.modifier[1].NOT.tag') !== tag || !TAG.test(tag))
      fail(path + '.country', tree.country, 'selector', '选择器 TAG 缺失、格式错误或与排除 modifier 不一致。');
    return tag;
  }
  function parseComparison(row, path) {
    const keymap = { has_political_power: 'politicalPower', has_stability: 'stability', has_war_support: 'warSupport', date: 'date' };
    const key = keymap[row.key];
    if (!key || Array.isArray(row.value) || row.quoted || !['<', '>'].includes(row.op)) fail(path, row, 'unsupported_condition', `不支持启动条件 ${row.key} ${row.op}。`);
    const value = key === 'date' ? row.value : number({ ...row, op: '=', value: row.value }, path + '.value');
    return { type: key, op: row.op, value };
  }
  function parseCond(row, path) {
    if (Array.isArray(row.value)) {
      eq(row, path);
      if (row.key === 'NOT') {
        if (row.value.length !== 1) fail(path, row, 'unsupported_condition', 'NOT 条件必须只有一个直接比较。');
        const inner = row.value[0]; if (Array.isArray(inner.value) || inner.quoted || !['<', '>'].includes(inner.op)) fail(path, inner, 'unsupported_condition', 'NOT 仅支持比较值。');
        const out = parseComparison(inner, path + '.NOT'); out.op = inner.op === '<' ? '>=' : '<='; return out;
      }
      if (row.key === 'AND') {
        if (row.value.length !== 2 || row.value.some(x => x.key !== 'NOT')) fail(path, row, 'unsupported_condition', '仅支持核心等值比较的规范 AND/NOT 形式。');
        const a = parseCond(row.value[0], path + '.AND[0]'), b = parseCond(row.value[1], path + '.AND[1]');
        if (a.type !== b.type || a.value !== b.value || new Set([a.op, b.op]).size !== 2 || ![a.op,b.op].includes('>=') || ![a.op,b.op].includes('<=')) fail(path, row, 'unsupported_condition', 'AND 条件不是规范的等值比较。');
        return { type: a.type, op: '=', value: a.value };
      }
      fail(path, row, 'unsupported_condition', `不支持复合条件 ${row.key}。`);
    }
    if (['has_political_power','has_stability','has_war_support','date'].includes(row.key)) return parseComparison(row, path);
    eq(row, path);
    if (row.key === 'has_idea') return { type: 'hasIdea', ideaId: requireIdentifier(row.value, row, path) };
    if (row.key === 'controls_state') return { type: 'controlsState', stateId: number(row, path, true) };
    if (row.key === 'has_completed_focus') return { type: 'hasCompletedFocus', focusId: requireIdentifier(row.value, row, path) };
    if (row.key === 'has_war' && ['yes','no'].includes(scalar(row, path))) return { type: 'hasWar', value: row.value === 'yes' };
    fail(path, row, 'unsupported_condition', `不支持启动条件 ${row.key}。`);
  }
  function parseResource(row, path) {
    const outerRows = oneBlock(row, path), limits = outerRows.filter(r => r.key === 'limit'), states = outerRows.filter(r => r.key !== 'limit');
    if (limits.length !== 1 || states.length !== 1) fail(path, row, 'resource_guard', '资源效果必须恰有一个保护条件和一个州效果。');
    const limit = fields(oneBlock(limits[0], path + '.limit'), path + '.limit', ['owns_state','controls_state']);
    const owns = number(req(limit, 'owns_state', path + '.limit'), path + '.limit.owns_state', true);
    const controls = number(req(limit, 'controls_state', path + '.limit'), path + '.limit.controls_state', true);
    if (owns !== controls) fail(path, row, 'resource_guard', '资源效果的拥有／控制保护必须指向同一州。');
    const stateRow = states[0];
    if (stateRow.key !== String(owns) || !Array.isArray(stateRow.value) || stateRow.op !== '=') fail(path, row, 'resource_guard', '资源效果必须在与保护匹配的单一数值州范围中。');
    const stateRows = stateRow.value;
    if (stateRows.length !== 1 || stateRows[0].key !== 'add_resource') fail(path, row, 'resource_guard', '州范围只支持一个 add_resource 效果。');
    const payload = fields(oneBlock(stateRows[0], path + '.state[' + owns + '].add_resource'), path + '.state.add_resource', ['type','amount']);
    const resource = oneScalar(req(payload, 'type', path), path + '.state.add_resource.type');
    const amount = number(req(payload, 'amount', path), path + '.state.add_resource.amount', true);
    return { type: 'resource', stateId: owns, resource, amount };
  }
  function parseAction(row, path) {
    if (['add_political_power','add_stability','add_war_support'].includes(row.key)) {
      eq(row, path); return { type: ({ add_political_power:'politicalPower', add_stability:'stability', add_war_support:'warSupport' })[row.key], value: number(row, path) };
    }
    if (row.key === 'add_ideas' || row.key === 'remove_ideas') {
      eq(row,path); return { type: row.key === 'add_ideas' ? 'addIdea' : 'removeIdea', ideaId: requireIdentifier(scalar(row,path),row,path) };
    }
    if (row.key === 'swap_ideas') {
      const m=fields(oneBlock(row,path),path,['remove_idea','add_idea']);
      return { type:'swapIdea', fromId:requireIdentifier(oneScalar(req(m,'remove_idea',path),path),row,path), toId:requireIdentifier(oneScalar(req(m,'add_idea',path),path),row,path) };
    }
    if (row.key === 'if') return parseResource(row,path);
    fail(path,row,'unsupported_effect',`不支持效果 ${row.key}；未修改或忽略该效果。`);
  }
  function parseSelect(row, path, nodeId) {
    const outer=fields(oneBlock(row,path),path,['if']);
    if (Object.keys(outer).length!==1) fail(path,row,'selection_guard','启动效果必须只有一个可验证的一次性保护。');
    const inner=fields(oneBlock(req(outer,'if',path),path+'.if'),path+'.if',['limit','set_country_flag','add_political_power','add_stability','add_war_support','add_ideas','remove_ideas','swap_ideas','if'],['add_political_power','add_stability','add_war_support','add_ideas','remove_ideas','swap_ideas','if']);
    const limit=fields(oneBlock(req(inner,'limit',path+'.if'),path+'.if.limit'),path+'.if.limit',['NOT']);
    const flagBlock=fields(oneBlock(req(limit,'NOT',path+'.if.limit'),path+'.if.limit.NOT'),path+'.if.limit.NOT',['has_country_flag']);
    const flag=oneScalar(req(flagBlock,'has_country_flag',path),path+'.if.limit.NOT');
    const set=oneScalar(req(inner,'set_country_flag',path+'.if'),path+'.if');
    const suffix='_'+nodeId+'_selected';
    if(flag!==set || !flag.startsWith('ff_') || !flag.endsWith(suffix)) fail(path,row,'selection_guard','一次性 flag 必须同一且精确绑定当前国策；否则拒绝以免放宽/改变启动奖励语义。');
    const prefix=flag.slice(3,-suffix.length);
    if(!IDENT.test(prefix)) fail(path,row,'selection_guard','无法无歧义解析一次性 flag 的工程 ID。');
    const actionRows=inner.__rows.filter(r => !['limit','set_country_flag'].includes(r.key));
    if(!actionRows.length || inner.__rows.indexOf(inner.set_country_flag)>inner.__rows.indexOf(actionRows[0])) fail(path,row,'selection_guard','一次性启动效果必须含实际动作，并先写入绑定 flag 再执行动作。');
    const actions=actionRows.map(child => parseAction(child,path+'.if.'+child.key));
    return { actions, projectId: prefix };
  }
  function innerRows(map, skip) { const rows=[]; for(const k of Object.keys(map)) if(!skip.includes(k)){ const v=map[k]; if(Array.isArray(v)) rows.push(...v); else rows.push(v); } return rows; }
  function parseFocus(row,path,tag,loc,projectIds) {
    const m=fields(oneBlock(row,path),path,['id','icon','x','y','cost','prerequisite','mutually_exclusive','available','select_effect','completion_reward','ai_will_do'],['prerequisite','mutually_exclusive']);
    const id=requireIdentifier(oneScalar(req(m,'id',path),path),m.id,path+'.id');
    const icon=oneScalar(req(m,'icon',path),path); const x=number(req(m,'x',path),path+'.x',true), y=number(req(m,'y',path),path+'.y',true), cost=number(req(m,'cost',path),path+'.cost');
    const prerequisites=(m.prerequisite||[]).map((g,i)=>{const b=fields(oneBlock(g,path+`.prerequisite[${i}]`),path+`.prerequisite[${i}]`,['focus'],['focus']);if(!b.focus||!Array.isArray(b.focus)||!b.focus.length)fail(path+`.prerequisite[${i}]`,g,'empty_prerequisite','前置 OR 组不得为空。');return b.focus.map(v=>requireIdentifier(oneScalar(v,path),v,path));});
    const exclusive=[]; if(m.mutually_exclusive){for(const [i,g] of m.mutually_exclusive.entries()){const b=fields(oneBlock(g,path+`.mutually_exclusive[${i}]`),path+`.mutually_exclusive[${i}]`,['focus'],['focus']);if(b.focus)exclusive.push(...b.focus.map(v=>requireIdentifier(oneScalar(v,path),v,path)));}}
    let available=[]; if(m.available)available=oneBlock(m.available,path+'.available').map((c,i)=>parseCond(c,path+`.available[${i}]`));
    let selectEffects=[], selectionProject=null; if(m.select_effect){const s=parseSelect(m.select_effect,path+'.select_effect',id);selectEffects=s.actions;selectionProject=s.projectId;projectIds.add(selectionProject);}
    const reward=oneBlock(req(m,'completion_reward',path),path+'.completion_reward').map((a,i)=>parseAction(a,path+`.completion_reward[${i}]`));
    const ai=fields(oneBlock(req(m,'ai_will_do',path),path+'.ai_will_do'),path+'.ai_will_do',['factor']); if(number(req(ai,'factor',path+'.ai_will_do'),path+'.ai_will_do.factor')!==1)fail(path+'.ai_will_do',m.ai_will_do,'unsupported_ai','仅支持本工具固定 ai_will_do factor=1。');
    const zh=loc.zh, en=loc.en;
    const name=zh[id], description=zh[id+'_desc'];
    if(name===undefined||description===undefined||en[id]===undefined||en[id+'_desc']===undefined)fail(path,m.id,'missing_localisation','每个国策都必须有完整中英名称与说明键。');
    if((en[id]===''&&name!=='')||(en[id+'_desc']===''&&description!==''))fail(path,m.id,'unsupported_localisation_fallback','英文空文本会被核心编译器回退成中文；拒绝更改原生本地化。');
    return { id,name,en:en[id],description,descriptionEn:en[id+'_desc'],x,y,cost,icon,prerequisites,exclusive,available,selectEffects,effects:reward,notes:'' };
  }
  function parseIdeas(files, tag, paths, loc, pathRoot) {
    const ideas=[];
    for(const path of paths){const ast=parseScript(path,files[path]);if(ast.length!==1||ast[0].key!=='ideas')fail(path,ast[0],'unsupported_ideas','只支持精确 ideas = { country = { ... } } 文件。');
      const root=fields(oneBlock(ast[0],path),path,['country']);const countryRowsList=oneBlock(req(root,'country',path),path+'.country');
      for(const row of countryRowsList){
        const id=requireIdentifier(row.key,row,path+'.'+row.key);const im=fields(oneBlock(row,path+'.'+id),path+'.'+id,['allowed','allowed_civil_war','removal_cost','modifier']);
        const allowed=fields(oneBlock(req(im,'allowed',path),path+'.'+id+'.allowed'),path+'.'+id+'.allowed',['tag']);if(oneScalar(req(allowed,'tag',path),path)!==tag)fail(path+'.'+id+'.allowed',im.allowed,'tag_mismatch','国家精神允许 TAG 必须等于 focus tree TAG。');
        const civil=fields(oneBlock(req(im,'allowed_civil_war',path),path+'.'+id+'.allowed_civil_war'),path+'.'+id+'.allowed_civil_war',['always']);if(oneScalar(req(civil,'always',path),path)!=='yes')fail(path+'.'+id,'unsupported_idea','国家精神必须精确允许内战存在。');
        if(number(req(im,'removal_cost',path),path+'.'+id+'.removal_cost')!==-1)fail(path+'.'+id,im.removal_cost,'unsupported_idea','仅支持 removal_cost = -1。');
        const mods=fields(oneBlock(req(im,'modifier',path),path+'.'+id+'.modifier'),path+'.'+id+'.modifier',coreApi.modifiers.map(x=>x.key));
        const modifiers=[];for(const key of Object.keys(mods)) modifiers.push({key,value:number(mods[key],path+'.'+id+'.modifier.'+key)});
        if(loc.zh[id]===undefined||loc.zh[id+'_desc']===undefined||loc.en[id]===undefined||loc.en[id+'_desc']===undefined)fail(path+'.'+id,row,'missing_localisation','每个国家精神都必须有完整中英名称与说明键。');
        if(loc.zh[id]!==loc.en[id]||loc.zh[id+'_desc']!==loc.en[id+'_desc'])fail(path+'.'+id,row,'unsupported_bilingual_idea','核心国家精神仅有一份名称／说明；中英不同文本无法无损导入。');
        ideas.push({id,name:loc.zh[id],description:loc.zh[id+'_desc'],modifiers});
      }
    }
    return ideas;
  }
  function countryRows(root, ast, path){ const block=ast[0].value; const c=block.find(r=>r.key==='country'); return c.value; }
  function parseLoc(files, paths) {
    const maps={zh:Object.create(null),en:Object.create(null)}, allowedDirs={zh:'simp_chinese',en:'english'};
    for(const path of paths){const lang=path.includes('/simp_chinese/')?'zh':path.includes('/english/')?'en':null;if(!lang)fail(path,null,'localisation_path','本地化文件必须位于 localisation/simp_chinese 或 localisation/english。');
      let source=files[path];if(source.charCodeAt(0)===0xfeff)source=source.slice(1);
      const lines=source.split(/\r?\n/);let header=false;
      for(let i=0;i<lines.length;i++){const line=lines[i].trim();if(!line||line.startsWith('#'))continue;if(!header){const headerMatch=/^(l_simp_chinese:|l_english:)(?:\s+#.*)?$/.exec(line);if(!headerMatch)fail(path,{line:i+1},'localisation_header','本地化语言头必须精确匹配目录。');const headerName=headerMatch[1];if((lang==='zh'&&headerName!=='l_simp_chinese:')||(lang==='en'&&headerName!=='l_english:'))fail(path,{line:i+1},'localisation_language','本地化语言头与目录不一致。');header=true;continue;}
        const match=/^([A-Za-z][A-Za-z0-9_]{0,63}):0\s+("(?:\\.|[^"\\])*")$/.exec(line);if(!match)fail(path,{line:i+1},'localisation_syntax','仅支持 key:0 "quoted string" 本地化行。');
        let value;try{value=JSON.parse(match[2]);}catch(e){fail(path,{line:i+1},'localisation_escape','本地化字符串转义不合法。');}
        if(own(maps[lang],match[1]))fail(path,{line:i+1},'duplicate_localisation',`本地化键 ${match[1]} 重复。`);maps[lang][match[1]]=value;
      }
      if(!header)fail(path,null,'localisation_header','本地化文件缺少语言头。');
    }
    return maps;
  }
  function findNativePaths(files) {
    const focus=[], ideas=[], loc=[];
    for(const path of Object.keys(files)){
      if(/^common\/national_focus\/[^/]+\.txt$/.test(path)) focus.push(path);
      else if(/^common\/ideas\/[^/]+\.txt$/.test(path)) ideas.push(path);
      else if(/^localisation\/(?:simp_chinese|english)\/[^/]+\.yml$/.test(path)) loc.push(path);
      else throw new ParseFailure(path,null,'unsupported_file',`有限原生导入器不能保证保留或解释此文件；拒绝完整导入：${path}`);
    }
    if(!focus.length)throw new ParseFailure('$',null,'missing_focus_file','缺少 common/national_focus/*.txt。');
    if(!loc.length)throw new ParseFailure('$',null,'missing_localisation','缺少中英本地化文件。');
    return {focus,ideas,loc};
  }
  function parseNative(files, options) {
    const paths=findNativePaths(files), loc=parseLoc(files,paths.loc);
    const focusRows=[];
    for(const path of paths.focus){const ast=parseScript(path,files[path]);for(const row of ast){if(row.key!=='focus_tree')fail(path,row,'unsupported_root',`只支持 focus_tree 根块，遇到 ${row.key}。`);focusRows.push({path,row});}}
    if(focusRows.length!==1)throw new ParseFailure(paths.focus[0],focusRows[1]?.row||focusRows[0]?.row,'tree_count',`只支持一个 focus_tree；实际找到 ${focusRows.length} 个。`);
    const {path,row:treeRow}=focusRows[0], tm=fields(oneBlock(treeRow,path),path,['id','country','default','reset_on_civilwar','initial_show_position','focus'],['focus']);
    const treeId=requireIdentifier(oneScalar(req(tm,'id',path),path),tm.id,path+'.id');
    const tag=selectorTag(req(tm,'country',path),path);
    if(options.tag!==undefined&&options.tag!==tag)throw new ParseFailure(path,tm.country,'tag_mismatch',`传入 TAG ${options.tag} 与原生选择器 ${tag} 不一致。`);
    if(oneScalar(req(tm,'default',path),path)!=='no'||oneScalar(req(tm,'reset_on_civilwar',path),path)!=='no')fail(path,treeRow,'unsupported_tree','仅支持 default=no、reset_on_civilwar=no。');
    const initial=fields(oneBlock(req(tm,'initial_show_position',path),path+'.initial_show_position'),path+'.initial_show_position',['focus']);
    const initialId=requireIdentifier(oneScalar(req(initial,'focus',path),path),initial.focus,path+'.initial_show_position.focus');
    const projectIds=new Set(); const nodes=(tm.focus||[]).map((f,i)=>parseFocus(f,path+`.focus[${i}]`,tag,loc,projectIds));
    if(!nodes.length)fail(path,treeRow,'empty_tree','导入至少需要一个 focus。');
    if(!nodes.some(n=>n.id===initialId))fail(path,tm.initial_show_position,'missing_initial_focus','初始展示 focus 不存在。');
    if(nodes[0].id!==initialId)fail(path,tm.initial_show_position,'unsupported_initial_focus','核心编译器按首个节点设置初始视图；原生初始 focus 不是首节点，拒绝以免改变版式。');
    if(projectIds.size>1)fail(path,treeRow,'selection_project_mismatch','一次性选择效果使用多个工程 ID。');
    const selectedProjectId=projectIds.size ? [...projectIds][0] : null;
    if(options.id!==undefined&&selectedProjectId&&options.id!==selectedProjectId)fail(path,treeRow,'selection_project_mismatch','传入 project id 与已存在的一次性选择 flag 不一致。');
    const projectId=options.id || selectedProjectId || 'import_'+tag.toLowerCase()+'_'+treeId.toLowerCase().replace(/[^a-z0-9_]/g,'_').slice(0,35);
    if(!IDENT.test(projectId))fail(path,treeRow,'project_id','project id 不符合 1–64 ASCII 标识符限制。');
    const name=options.name===undefined?treeId:options.name;
    if(typeof name!=='string'||!name.trim()||name.length>160)fail(path,treeRow,'project_name','项目／树名称必须为 1–160 字符。');
    const ideas=parseIdeas(files,tag,paths.ideas,loc,path);
    // Refuse unrelated localization keys: a successful import must account for every supplied localized value.
    const expected=new Set();for(const n of nodes){expected.add(n.id);expected.add(n.id+'_desc');}for(const idea of ideas){expected.add(idea.id);expected.add(idea.id+'_desc');}
    for(const lang of ['zh','en'])for(const key of Object.keys(loc[lang]))if(!expected.has(key))fail(paths.loc[0],null,'unowned_localisation',`本地化键 ${key} 未被导入对象使用；为避免丢失数据，已拒绝。`);
    const C=coreApi;
    if(!C||typeof C.createProject!=='function')throw new ParseFailure('$',null,'core_missing','FocusForge core 未加载。');
    const project=C.createProject({id:projectId,name,tag,treeId});project.trees[0].name=name;project.trees[0].nodes=nodes;project.ideas=ideas;project.templates=[];
    const checked=C.validateProject(project);if(!checked.ok)throw new ParseFailure(path,null,'core_validation',checked.errors.map(e=>`${e.path}: ${e.message}`).join('；'));
    return {project,tag,treeId,projectIds:[...projectIds],sourceFiles:[...new Set([...paths.focus,...paths.ideas,...paths.loc])].sort(),warnings:checked.warnings};
  }
  function verifyEmbedded(files, projectPath, options) {
    const C=coreApi;if(!C)throw new ParseFailure(projectPath,null,'core_missing','FocusForge core 未加载。');
    let project;try{project=JSON.parse(files[projectPath]);}catch(e){throw new ParseFailure(projectPath,null,'project_json','内嵌工程 JSON 不是有效 JSON。');}
    const markerRoot=projectPath.slice(0,projectPath.lastIndexOf('/')+1);
    const stateMarked=own(files,markerRoot+'focus-forge-state-workspace.json');
    const characterMarked=own(files,markerRoot+'focus-forge-character-workspace.json');
    const checked=C.validateProject(project);
    // Old packages are accepted only after exact historical recompilation. New
    // diagnostics remain visible and current exports still fail until repaired.
    if(characterMarked&&!checked.ok)throw new ParseFailure(projectPath,null,'project_invalid',checked.errors.map(e=>`${e.path}: ${e.message}`).join('；'));
    if(options.tag!==undefined&&options.tag!==project.tag)throw new ParseFailure(projectPath,null,'tag_mismatch','传入 TAG 与内嵌工程 TAG 不一致。');
    if(options.id!==undefined&&options.id!==project.id)throw new ParseFailure(projectPath,null,'id_mismatch','传入 ID 与内嵌工程 ID 不一致。');
    if(options.treeId!==undefined&&options.treeId!==project.trees[0].id)throw new ParseFailure(projectPath,null,'tree_id_mismatch','传入 treeId 与内嵌工程树 ID 不一致。');
    if(options.name!==undefined&&options.name!==project.name)throw new ParseFailure(projectPath,null,'name_mismatch','内嵌工程名称不可在校验导入时覆盖。');
    let compiled;try{compiled=characterMarked?C.compileProject(project):stateMarked?C.statePackageForVerification(project):C.legacyPackageForVerification(project);}catch(e){throw new ParseFailure(projectPath,null,'project_invalid',e.errors?e.errors.map(x=>x.message).join('；'):e.message);}
    const folder='focus_forge_'+project.id,segments=projectPath.split('/');
    const wrapped=segments[segments.length-2]===folder;
    const prefix=wrapped?segments.slice(0,-2):segments.slice(0,-1);
    const hasPackageSidecars=Object.keys(files).some(p=>p===((prefix.length?prefix.join('/')+'/':'')+folder+'.mod')||p===((prefix.length?prefix.join('/')+'/':'')+'README-focus-forge.txt'));
    const toInputPath=(relative)=>{
      const sidecar=!relative.startsWith(folder+'/');
      if(sidecar&&!hasPackageSidecars)return null;
      if(relative.startsWith(folder+'/'))return (prefix.length?prefix.join('/')+'/':'')+(wrapped?relative:relative.slice(folder.length+1));
      return (prefix.length?prefix.join('/')+'/':'')+relative;
    };
    const expected=Object.keys(compiled.files).filter(p=>hasPackageSidecars||p.startsWith(folder+'/'));
    const matched=[];
    for(const p of expected){const inputPath=toInputPath(p);if(!inputPath||!own(files,inputPath))throw new ParseFailure(inputPath||projectPath,null,'package_missing',`内嵌工程的原生配套文件缺失：${p}。`);if(files[inputPath]!==compiled.files[p])throw new ParseFailure(inputPath,null,'package_mismatch',`原生文件与内嵌 JSON 不一致：${p}。`);matched.push(inputPath);}
    const expectedSet=new Set(matched.concat([projectPath]));
    // Only exact files generated by core are accepted; extra content would be silently lost on import.
    for(const p of Object.keys(files))if(!expectedSet.has(p))throw new ParseFailure(p,null,'package_extra',`存在未由该内嵌工程解释的额外文件 ${p}；拒绝丢弃。`);
    const revalidation=[];
    if(project.schemaVersion===2){
      if(!stateMarked&&project.nativeFiles.some(f=>/^history\/states\/[^/]+\.txt$/i.test(f.path)))revalidation.push({path:projectPath,line:1,code:'legacy_state_revalidation',message:'旧包已按历史输出逐字节验真；州原文完整保留，当前州规则重新校验。'},...checked.warnings.filter(w=>String(w.code).startsWith('state_')));
      if(!characterMarked&&project.nativeFiles.some(f=>/^(?:common\/characters\/|history\/countries\/)/i.test(f.path)))revalidation.push({path:projectPath,line:1,code:'legacy_character_revalidation',message:'旧包已按历史输出逐字节验真；人物与任用原文完整保留，当前人物规则重新校验。'},...checked.warnings.filter(w=>String(w.code).startsWith('character_')));
      if(!characterMarked)revalidation.push(...checked.errors.map(e=>({path:e.path,line:1,code:'legacy_native_draft',message:e.message})));
    }
    return {project:JSON.parse(JSON.stringify(project)),tag:project.tag,treeId:project.trees[0].id,projectIds:[project.id],sourceFiles:Object.keys(files).sort(),warnings:compiled.warnings.concat(revalidation)};
  }
  function inspectNativeFiles(input, options) {
    const errors=[],unsupported=[],warnings=[];let files,sourceFiles=[];
    try {
      options=options===undefined?{}:options;
      if(!plain(options))throw new ParseFailure('$options',null,'options','options 必须是普通对象。');
      const normalizedOptions=Object.create(null);
      for(const k of Reflect.ownKeys(options)){const d=typeof k==='string'?Object.getOwnPropertyDescriptor(options,k):null;if(typeof k!=='string'||!['id','name','tag','treeId','mode'].includes(k)||!d||d.get||d.set)throw new ParseFailure('$options.'+String(k),null,'options','options 字段未知或不是普通数据。');normalizedOptions[k]=d.value;}
      options=normalizedOptions;
      if(options.id!==undefined&&typeof options.id!=='string')throw new ParseFailure('$options.id',null,'options','id 必须是文本。');
      if(options.name!==undefined&&typeof options.name!=='string')throw new ParseFailure('$options.name',null,'options','name 必须是文本。');
      if(options.tag!==undefined&&(typeof options.tag!=='string'||!TAG.test(options.tag)))throw new ParseFailure('$options.tag',null,'tag','tag 必须是显式三字符大写国家 TAG。');
      if(options.treeId!==undefined&&typeof options.treeId!=='string')throw new ParseFailure('$options.treeId',null,'options','treeId 必须是文本。');
      if(options.mode!==undefined&&!['strict','workspace'].includes(options.mode))throw new ParseFailure('$options.mode',null,'options','mode 必须为 strict 或 workspace。');
       files=normalizeFiles(input,options.mode==='workspace'?{files:1024,perFile:4*1024*1024,total:16*1024*1024}:LIMITS);sourceFiles=Object.keys(files).sort();
      const embedded=sourceFiles.filter(p=>p.split('/').at(-1)==='focus-forge-project.json');
      if(embedded.length){if(embedded.length!==1)throw new ParseFailure('$',null,'multiple_projects','只支持一个内嵌工程 JSON。');const verified=verifyEmbedded(files,embedded[0],options);return {ok:true,project:verified.project,errors,warnings:verified.warnings||[],unsupported,sourceFiles:verified.sourceFiles,engineVerified:false};}
      if(options.mode==='workspace') {
         if(!Workspace)throw new ParseFailure('$',null,'workspace_missing','原生工作区模块未加载。');
         const nativeFiles=Workspace.filesFromMap(files),check=Workspace.inspectFiles(nativeFiles);
         if(!check.ok)return {ok:false,project:null,errors:check.errors,warnings:check.warnings.concat(check.stateWarnings||[],check.characterWarnings||[]),unsupported,sourceFiles,engineVerified:false};
         const tag=options.tag||check.countries[0]?.tag||'TAG';
         const project=coreApi.createProject({id:options.id||'native_workspace',name:options.name||'原生文件工作区',tag,treeId:options.treeId||'native_workspace_tree'});
         project.nativeFiles=nativeFiles;
         return {ok:true,project,errors,warnings:check.warnings.concat(check.stateWarnings||[],check.characterWarnings||[]),unsupported,sourceFiles,engineVerified:false};
       }
       const imported=parseNative(files,options);
      if(options.treeId!==undefined&&options.treeId!==imported.treeId)throw new ParseFailure(imported.sourceFiles[0],null,'tree_id_mismatch','传入 treeId 与原生 focus_tree ID 不一致。');
      warnings.push(...imported.warnings.map(w=>({path:w.path,line:1,code:w.code,message:w.message})));
      return {ok:true,project:imported.project,errors,warnings,unsupported,sourceFiles:imported.sourceFiles,engineVerified:false};
    } catch(e) {
      const item=issue(e.path||'$',(e.line||1),e.code||'import_error',e.message||String(e));
      if((e.code||'').startsWith('unsupported')||['selector','selection_guard','unsupported_tree','unsupported_ideas','unsupported_ai','unsupported_effect','unsupported_condition','unsupported_operator','unsupported_file','unsupported_root','unsupported_idea','unsupported_field','unsupported_escape'].includes(e.code)) unsupported.push(item);
      else errors.push(item);
      return {ok:false,project:null,errors,warnings,unsupported,sourceFiles,engineVerified:false};
    }
  }
  return Object.freeze({ inspectNativeFiles, limits: LIMITS, version: 'focus-forge-native-import-v1' });
});
