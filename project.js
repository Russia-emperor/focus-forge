/* Focus Forge document v3: stable entity identity and conservative 3-way merge.
 * Dependency-free UMD. Reads legacy schema 1/v2 documents and writes schema 2/v3.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root.FocusForge);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FocusForgeProject = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';
  if (!Core || typeof Core.validateProject !== 'function') throw new Error('FocusForge core is required');
  const FORMAT = 'focus-forge-document', VERSION = 3, LEGACY_VERSION = 2;
  const LIMITS = Object.freeze({ focuses: 500, ideas: 200, templates: 100, nativeFiles: 1024, nativeFileBytes: 4 * 1024 * 1024, nativeBytes: 16 * 1024 * 1024, ancestors: 512, cells: 250000, text: 2000000, depth: 32 });
  const KINDS = ['tree', 'focus', 'idea', 'template', 'nativeFile'];
  const KEY = { tree: 'trees', focus: 'focuses', idea: 'ideas', template: 'templates', nativeFile: 'nativeFiles' };
  const LEGACY_KEYS = ['trees', 'focuses', 'ideas', 'templates'];
  const UID_PATTERN = /^ff_(tree|focus|idea|template|nativeFile)_[A-Za-z0-9_]+$/;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isPlain = v => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
  const fail = (code, message, path) => { const e = new Error(message); e.code = code; if (path) e.path = path; return e; };
  const safeId = v => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(v);
  let sequence = 0;
  const sessionEntropy = (() => {
    const words = new Uint32Array(4);
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') globalThis.crypto.getRandomValues(words);
    else for (let i = 0; i < words.length; i++) words[i] = Math.floor(Math.random() * 0x100000000);
    return Array.from(words, x => x.toString(16).padStart(8, '0')).join('');
  })();
  function nonce() { sequence++; return sessionEntropy + '_' + Date.now().toString(36) + '_' + sequence.toString(36); }
  function utf8Length(text) {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 0x80) bytes++;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }
  function dataCopy(value, depth = 0, state = { cells: 0, text: 0, nativeBytes: 0 }, nativeContent = false) {
    if (++state.cells > LIMITS.cells || depth > LIMITS.depth) throw fail('budget', 'Document object budget exceeded.');
    if (typeof value === 'string') {
      if (nativeContent) {
        const bytes = utf8Length(value); state.nativeBytes += bytes;
        if (bytes > LIMITS.nativeFileBytes || state.nativeBytes > LIMITS.nativeBytes) throw fail('budget', 'Native file text budget exceeded.');
      } else {
        state.text += value.length; if (value.length > 100000 || state.text > LIMITS.text) throw fail('budget', 'Document text budget exceeded.');
      }
      return value;
    }
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') { if (!Number.isFinite(value)) throw fail('type', 'Non-finite number.'); return value; }
    if (typeof value !== 'object') throw fail('type', 'Only JSON data values are accepted.');
    if (Array.isArray(value)) {
      if (!Number.isSafeInteger(value.length) || value.length > LIMITS.cells) throw fail('budget', 'Array budget exceeded.');
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i++) { const d = Object.getOwnPropertyDescriptor(value, String(i)); if (!d || !own(d, 'value')) throw fail('accessor', 'Sparse/accessor arrays are not accepted.', '[' + i + ']'); out[i] = dataCopy(d.value, depth + 1, state); }
      for (const k of Reflect.ownKeys(value)) if (k !== 'length' && (typeof k !== 'string' || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= value.length)) throw fail('shape', 'Array properties are not accepted.');
      return out;
    }
    if (!isPlain(value)) throw fail('shape', 'Only plain JSON objects are accepted.');
    const out = {};
    for (const k of Reflect.ownKeys(value)) {
      if (typeof k !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(k)) throw fail('prototype', 'Unsafe document key.');
      const d = Object.getOwnPropertyDescriptor(value, k); if (!d || !own(d, 'value')) throw fail('accessor', 'Accessor properties are not accepted.', k);
      // A native file is an exact {id,path,content} record. Only its content gets
      // the larger UTF-8 allowance; ordinary metadata retains the old limits.
      const nativeRecord = k === 'content' && own(value, 'id') && own(value, 'path') && Reflect.ownKeys(value).length === 3;
      out[k] = dataCopy(d.value, depth + 1, state, nativeRecord);
    }
    return out;
  }
  function structuralProject(value, requiredVersion) {
    const project = dataCopy(value), result = Core.validateProject(project);
    const structural = new Set(['type', 'unknown', 'unknown_type', 'required', 'version', 'range', 'id', 'tag', 'cardinality', 'duplicate', 'enum', 'text', 'native_shape', 'native_path']);
    const hard = result.errors.find(x => structural.has(x.code));
    if (hard) throw fail('shape', hard.message, hard.path);
    if (result.errors.length >= 300) throw fail('budget', 'Too many draft diagnostics to establish the exact core shape.');
    if (![1, 2].includes(project.schemaVersion) || (requiredVersion !== undefined && project.schemaVersion !== requiredVersion) || !Array.isArray(project.trees) || project.trees.length !== 1) throw fail('shape', 'Expected core schemaVersion ' + (requiredVersion || '1 or 2') + ' with one tree.');
    if (project.trees[0].nodes.length > LIMITS.focuses || project.ideas.length > LIMITS.ideas || project.templates.length > LIMITS.templates || (project.schemaVersion === 2 && (!Array.isArray(project.nativeFiles) || project.nativeFiles.length > LIMITS.nativeFiles))) throw fail('budget', 'Core entity limit exceeded.');
    return { project, validation: result };
  }
  function currentProject(value) {
    const project = structuralProject(value).project;
    if (project.schemaVersion === 1) { project.schemaVersion = 2; project.nativeFiles = []; }
    return structuralProject(project, 2).project;
  }
  function allRows(project) {
    const rows = { trees: project.trees.map(entity => ({ id: entity.id, entity })), focuses: project.trees[0].nodes.map(entity => ({ id: entity.id, entity })), ideas: project.ideas.map(entity => ({ id: entity.id, entity })), templates: project.templates.map(entity => ({ id: entity.id, entity })) };
    if (project.schemaVersion === 2) rows.nativeFiles = project.nativeFiles.map(entity => ({ id: entity.id, entity }));
    return rows;
  }
  function makeIdentities(project, previous) {
    const rows = allRows(project), result = { trees: [], focuses: [], ideas: [], templates: [], nativeFiles: [] }, allUids = new Set();
    for (const kind of Object.keys(rows)) {
      const prior = previous?.[kind] || [], byId = new Map(prior.map(x => [x.id, x]));
      for (const row of rows[kind]) {
        const singular = { trees: 'tree', focuses: 'focus', ideas: 'idea', templates: 'template', nativeFiles: 'nativeFile' }[kind];
        const old = byId.get(row.id), uid = old?.uid || 'ff_' + singular + '_' + nonce();
        if (allUids.has(uid)) throw fail('identity', 'Stable UID collision.'); allUids.add(uid);
        const item = { uid, id: row.id }; if (kind === 'focuses') item.treeUid = result.trees[0].uid; result[kind].push(item);
      }
    }
    return result;
  }
  function assertExactKeys(object, keys, label) { if (!isPlain(object)) throw fail('shape', label + ' must be a plain object.'); const actual = Reflect.ownKeys(object); if (actual.some(k => typeof k !== 'string' || !keys.includes(k)) || keys.some(k => !own(object, k))) throw fail('shape', label + ' has missing or unknown fields.'); }
  function assertIdentities(ids, project, legacy = false) {
    assertExactKeys(ids, legacy ? LEGACY_KEYS : LEGACY_KEYS.concat('nativeFiles'), 'identities'); const rows = allRows(project), globalUids = new Set();
    for (const kind of Object.keys(rows)) {
      if (!Array.isArray(ids[kind]) || ids[kind].length !== rows[kind].length) throw fail('identity', kind + ' identity cardinality mismatch.');
      const expected = new Set(rows[kind].map(x => x.id)), seenIds = new Set();
      for (const item of ids[kind]) {
        const keys = kind === 'focuses' ? ['uid', 'id', 'treeUid'] : ['uid', 'id']; assertExactKeys(item, keys, kind + ' identity');
        const pattern = legacy ? /^ff_(tree|focus|idea|template)_[A-Za-z0-9_]+$/ : UID_PATTERN;
        if (typeof item.uid !== 'string' || !pattern.test(item.uid) || (kind === 'nativeFiles' && !/^ff_nativeFile_[A-Za-z0-9_]+$/.test(item.uid)) || !safeId(item.id) || !expected.has(item.id) || seenIds.has(item.id) || globalUids.has(item.uid)) throw fail('identity', 'Invalid, duplicate, or missing ' + kind + ' identity.');
        if (kind === 'focuses' && item.treeUid !== ids.trees[0]?.uid) throw fail('identity', 'Focus identity references a missing tree UID.');
        seenIds.add(item.id); globalUids.add(item.uid);
      }
      if (seenIds.size !== expected.size) throw fail('identity', kind + ' identities do not cover all core entities.');
    }
  }
  function canonical(value) {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (isPlain(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
    return JSON.stringify(value);
  }
  // Synchronous SHA-256 keeps the UMD API independent of Node modules and asynchronous WebCrypto.
  // This detects accidental edits; it is not a signature or an authenticated history service.
  function sha256(text) {
    const length = utf8Length(text), bitLength = length * 8, padded = Math.ceil((length + 9) / 64) * 64;
    const data = new Uint8Array(padded); let at = 0;
    for (const char of text) {
      const c = char.codePointAt(0);
      if (c < 0x80) data[at++] = c;
      else if (c < 0x800) { data[at++] = 0xc0 | (c >>> 6); data[at++] = 0x80 | (c & 63); }
      else if (c < 0x10000) { data[at++] = 0xe0 | (c >>> 12); data[at++] = 0x80 | ((c >>> 6) & 63); data[at++] = 0x80 | (c & 63); }
      else { data[at++] = 0xf0 | (c >>> 18); data[at++] = 0x80 | ((c >>> 12) & 63); data[at++] = 0x80 | ((c >>> 6) & 63); data[at++] = 0x80 | (c & 63); }
    }
    data[length] = 0x80;
    for (let i = 0; i < 4; i++) { data[padded - 1 - i] = (bitLength >>> (8 * i)) & 255; data[padded - 5 - i] = (Math.floor(bitLength / 0x100000000) >>> (8 * i)) & 255; }
    const k = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19], w = new Uint32Array(64);
    const rotate = (x, n) => (x >>> n) | (x << (32 - n));
    for (let offset = 0; offset < padded; offset += 64) {
      for (let j = 0; j < 16; j++) { const p = offset + j * 4; w[j] = (data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]; }
      for (let j = 16; j < 64; j++) { const a = w[j - 15], b = w[j - 2]; w[j] = (w[j - 16] + (rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3)) + w[j - 7] + (rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a,b,c,d,e,f,g,z] = h;
      for (let j = 0; j < 64; j++) { const t1 = (z + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + k[j] + w[j]) >>> 0; const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0; z = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
      const state = [a,b,c,d,e,f,g,z]; for (let j = 0; j < 8; j++) h[j] = (h[j] + state[j]) >>> 0;
    }
    return h.map(word => word.toString(16).padStart(8, '0')).join('');
  }
  function revisionFingerprint(lineage, project, identities, ancestors) { return sha256(canonical({ lineage, project, identities, ancestors })); }
  function revisionFor(lineage, project, identities, ancestors) { return 'ff_rev_' + nonce() + '_' + revisionFingerprint(lineage, project, identities, ancestors); }
  function assertRevision(value) { if (typeof value !== 'string' || !/^ff_rev_[A-Za-z0-9_]+_[a-f0-9]{64}$/.test(value)) throw fail('format', 'Invalid opaque revision token.'); }
  function trimAncestors(ancestors) { return ancestors.length <= LIMITS.ancestors ? ancestors : ancestors.slice(ancestors.length - LIMITS.ancestors); }
  function makeWrapper(projectValue, lineageValue, priorIds, ancestors, migrationHead) {
    const project = currentProject(projectValue);
    const lineage = lineageValue || { id: 'ff_lineage_' + nonce(), root: 'ff_root_' + nonce() };
    assertExactKeys(lineage, ['id', 'root'], 'lineage'); if (typeof lineage.id !== 'string' || typeof lineage.root !== 'string') throw fail('lineage', 'Invalid lineage.');
    const identities = priorIds ? dataCopy(priorIds) : makeIdentities(project);
    assertIdentities(identities, project);
    const ancestorRows = dataCopy(ancestors || []);
    const revision = migrationHead ? 'ff_rev_migrate3_' + sha256(migrationHead) + '_' + revisionFingerprint(lineage, project, identities, ancestorRows) : revisionFor(lineage, project, identities, ancestorRows);
    const doc = { format: FORMAT, formatVersion: VERSION, lineage: dataCopy(lineage), revision, ancestors: ancestorRows, identities, project };
    // Validate the complete wrapper against one global budget before returning an object
    // that could otherwise exceed the limits only when lineage history is included.
    return assertWrapper(dataCopy(doc)).value;
  }
  function assertWrapper(value, legacy = false) {
    assertExactKeys(value, ['format', 'formatVersion', 'lineage', 'revision', 'ancestors', 'identities', 'project'], 'document');
    const version = legacy ? LEGACY_VERSION : VERSION;
    if (value.format !== FORMAT || value.formatVersion !== version) throw fail('format', 'Not a Focus Forge document v' + version + '.');
    assertExactKeys(value.lineage, ['id', 'root'], 'lineage'); if (typeof value.lineage.id !== 'string' || typeof value.lineage.root !== 'string') throw fail('lineage', 'Invalid lineage.');
    assertRevision(value.revision); if (!Array.isArray(value.ancestors)) throw fail('format', 'ancestors must be an array.'); if (value.ancestors.length > LIMITS.ancestors) throw fail('budget', 'Lineage ancestry exceeds the history limit.');
    // Legacy fingerprints MUST consume schema 1 and the four original identity
    // arrays, before adding schema 2 fields or rolling ancestry for migration.
    const checked = structuralProject(value.project, legacy ? 1 : 2); assertIdentities(value.identities, checked.project, legacy);
    const expectedFingerprint = revisionFingerprint(value.lineage, checked.project, value.identities, value.ancestors);
    if (!value.revision.endsWith('_' + expectedFingerprint)) throw fail('revision', 'Revision does not match document contents.');
    const seen = new Set();
    for (const a of value.ancestors) { assertExactKeys(a, ['lineageId', 'revision', 'fingerprint'], 'ancestor'); if (a.lineageId !== value.lineage.id) throw fail('lineage', 'Ancestor lineage mismatch.'); assertRevision(a.revision); if (a.fingerprint !== a.revision || a.revision === value.revision || seen.has(a.revision)) throw fail('ancestry', 'Invalid/duplicate ancestor header.'); seen.add(a.revision); }
    return { project: checked.project, validation: checked.validation, value: dataCopy(value) };
  }
  function ancestorHead(doc) { return { lineageId: doc.lineage.id, revision: doc.revision, fingerprint: doc.revision }; }
  function migrateWrapper(value) {
    const old = assertWrapper(value, true).value;
    const identities = { ...old.identities, nativeFiles: [] };
    return makeWrapper(old.project, old.lineage, identities, trimAncestors(old.ancestors.concat([ancestorHead(old)])), old.revision);
  }
  function newDocument(project) { return makeWrapper(project); }
  function importDocument(value) {
    const clean = dataCopy(value);
    if (isPlain(clean) && clean.format === FORMAT) return clean.formatVersion === LEGACY_VERSION ? migrateWrapper(clean) : assertWrapper(clean).value;
    if (isPlain(clean) && [1, 2].includes(clean.schemaVersion)) return makeWrapper(clean); // Raw projects never inherit an existing lineage.
    throw fail('format', 'Expected a core schema 1/2 project or a Focus Forge v2/v3 document.');
  }
  function findEntity(rows, id) { return rows.find(x => x.id === id); }
  function renameReferences(project, kind, from, to) {
    if (kind === 'focus') for (const n of project.trees[0].nodes) { n.prerequisites = n.prerequisites.map(g => g.map(x => x === from ? to : x)); n.exclusive = n.exclusive.map(x => x === from ? to : x); for (const list of [n.available, n.selectEffects, n.effects]) for (const a of list) if (a.focusId === from) a.focusId = to; }
    if (kind === 'idea') for (const n of project.trees[0].nodes) for (const list of [n.available, n.selectEffects, n.effects]) for (const a of list) for (const f of ['ideaId', 'fromId', 'toId']) if (a[f] === from) a[f] = to;
    if (kind === 'template') for (const n of project.trees[0].nodes) for (const list of [n.selectEffects, n.effects]) for (const a of list) if (a.templateId === from) a.templateId = to;
  }
  function normalizeHints(value) {
    if (value === undefined) return []; if (!Array.isArray(value)) throw fail('rename', 'renames must be an array.');
    return value.map(h => { if (!isPlain(h) || !KINDS.includes(h.kind)) throw fail('rename', 'Invalid rename hint.'); const allowed = ['kind', 'from', 'to', 'fromUid']; if (Reflect.ownKeys(h).some(k => typeof k !== 'string' || !allowed.includes(k))) throw fail('rename', 'Unknown rename hint field.'); if (typeof h.to !== 'string' || !safeId(h.to) || !((typeof h.from === 'string' && safeId(h.from)) || typeof h.fromUid === 'string')) throw fail('rename', 'Rename requires a valid from/fromUid and to.'); if (h.fromUid !== undefined && !UID_PATTERN.test(h.fromUid)) throw fail('rename', 'Invalid source UID.'); return h; });
  }
  function reconcileDocument(previous, projectValue, options) {
    const prev = importDocument(previous), project = currentProject(projectValue);
    const safeOptions = options === undefined ? {} : dataCopy(options); if (!isPlain(safeOptions)) throw fail('rename', 'Reconcile options must be a plain object.');
    if (Reflect.ownKeys(safeOptions).some(k => typeof k !== 'string' || k !== 'renames')) throw fail('rename', 'Unknown reconcile option.');
    const ids = dataCopy(prev.identities), hints = normalizeHints(safeOptions.renames), used = new Set();
    for (const h of hints) {
      const key = KEY[h.kind], source = h.fromUid ? ids[key].find(x => x.uid === h.fromUid) : ids[key].find(x => x.id === h.from);
      if (!source) throw fail('rename', 'Rename source is not in the previous document.'); if (used.has(source.uid)) throw fail('rename', 'A stable entity may only be renamed once per reconcile.'); used.add(source.uid);
      const target = h.to; const currentRows = allRows(project)[key]; const oldPresent = currentRows.some(x => x.id === source.id), targetPresent = currentRows.some(x => x.id === target);
      const competing = ids[key].find(x => x.id === target && x.uid !== source.uid);
      if (source.id !== target && competing) throw fail('rename', 'Rename target belongs to a different stable entity.');
      if (source.id !== target && oldPresent && targetPresent) throw fail('rename', 'Both old and new IDs exist; rename is ambiguous.');
      if (source.id !== target && !oldPresent && !targetPresent) throw fail('rename', 'Neither old nor renamed entity exists in the new project.');
      if (source.id !== target && oldPresent) {
        const entity = findEntity(currentRows, source.id).entity; entity.id = target; renameReferences(project, h.kind, source.id, target);
      }
      source.id = target;
      if (h.kind === 'tree') for (const focus of ids.focuses) focus.treeUid = source.uid;
    }
    const rows = allRows(project);
    for (const key of Object.keys(ids)) { const active = new Set(rows[key].map(x => x.id)); ids[key] = ids[key].filter(x => active.has(x.id)); }
    const nextIds = makeIdentities(project, ids);
    const wrapped = makeWrapper(project, prev.lineage, nextIds, trimAncestors(prev.ancestors.concat([{ lineageId: prev.lineage.id, revision: prev.revision, fingerprint: prev.revision }])));
    return wrapped;
  }
  function indexEntities(doc, kind) {
    const key = KEY[kind], identity = new Map(doc.identities[key].map(x => [x.id, x]));
    const entities = kind === 'focus' ? doc.project.trees[0].nodes : doc.project[key];
    return new Map(entities.map(entity => { const id = identity.get(entity.id); return [id.uid, { uid: id.uid, id: entity.id, entity }]; }));
  }
  function cloneMaybe(value) { return value === undefined || value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : dataCopy(value); }
  function equal(a, b) { return canonical(a) === canonical(b); }
  function conflictId(kind, uid, path) { return kind + '|' + uid + '|' + path; }
  function mergeField(b, l, i, kind, uid, path, conflicts, choices) {
    if (equal(l, i)) return cloneMaybe(l); if (equal(l, b)) return cloneMaybe(i); if (equal(i, b)) return cloneMaybe(l);
    const id = conflictId(kind, uid, path), choice = choices?.[id];
    if (choice === 'local') return cloneMaybe(l); if (choice === 'incoming') return cloneMaybe(i);
    conflicts.push({ id, kind, uid, path, base: cloneMaybe(b), local: cloneMaybe(l), incoming: cloneMaybe(i), reason: 'both_changed' }); return cloneMaybe(l);
  }
  function mergeEntity(b, l, i, kind, uid, conflicts, choices) {
    if (!b) {
      if (!l || !i || equal(l.entity, i.entity)) return cloneMaybe(l || i);
      const id = conflictId(kind, uid, '$add'), choice = choices?.[id];
      if (choice === 'local') return cloneMaybe(l); if (choice === 'incoming') return cloneMaybe(i);
      conflicts.push({ id, kind, uid, path: '$add', base: null, local: dataCopy(l), incoming: dataCopy(i), reason: 'same_uid_add_collision' }); return cloneMaybe(l);
    }
    if (!l && !i) return null;
    if (!l || !i) {
      const remaining = l || i; if (equal(remaining.entity, b.entity)) return null;
      const id = conflictId(kind, uid, '$delete'), choice = choices?.[id];
      if (choice === 'local') return cloneMaybe(l); if (choice === 'incoming') return cloneMaybe(i);
      conflicts.push({ id, kind, uid, path: '$delete', base: dataCopy(b), local: cloneMaybe(l), incoming: cloneMaybe(i), reason: 'delete_modify' }); return cloneMaybe(l);
    }
    const entity = {}, keys = new Set([...Object.keys(b.entity), ...Object.keys(l.entity), ...Object.keys(i.entity)]);
    for (const key of keys) { if (kind === 'tree' && key === 'nodes') continue; const value = mergeField(b.entity[key], l.entity[key], i.entity[key], kind, uid, key, conflicts, choices); if (value !== undefined) entity[key] = value; }
    return { uid, id: entity.id, entity };
  }
  function mergeOrder(b, l, i, kind, conflicts, choices) {
    const bv = b.map(x => x.uid), lv = l.map(x => x.uid), iv = i.map(x => x.uid);
    if (equal(lv, iv)) return lv; if (equal(lv, bv)) return iv; if (equal(iv, bv)) return lv;
    const id = conflictId(kind, '__order', '$order'), choice = choices?.[id]; if (choice === 'local' || choice === 'incoming') return choice === 'local' ? lv : iv;
    conflicts.push({ id, kind, uid: '__order', path: '$order', base: bv, local: lv, incoming: iv, reason: 'order_changed_both' }); return lv;
  }
  function refToUid(kind, value, doc) {
    if (typeof value !== 'string') return value;
    const x = doc.identities[KEY[kind]].find(row => row.id === value); return x ? { $stable_ref: x.uid } : value;
  }
  function normalizedEntity(kind, row, doc) {
    const out = dataCopy(row.entity);
    if (kind === 'focus') {
      out.prerequisites = out.prerequisites.map(g => g.map(v => refToUid('focus', v, doc)));
      out.exclusive = out.exclusive.map(v => refToUid('focus', v, doc));
      for (const list of [out.available, out.selectEffects, out.effects]) for (const a of list) { if (own(a, 'focusId')) a.focusId = refToUid('focus', a.focusId, doc); if (own(a, 'ideaId')) a.ideaId = refToUid('idea', a.ideaId, doc); if (own(a, 'fromId')) a.fromId = refToUid('idea', a.fromId, doc); if (own(a, 'toId')) a.toId = refToUid('idea', a.toId, doc); if (own(a, 'templateId')) a.templateId = refToUid('template', a.templateId, doc); }
    }
    return out;
  }
  function buildRows(doc, kind) { const index = indexEntities(doc, kind); return new Map([...index].map(([uid, row]) => [uid, { ...row, entity: normalizedEntity(kind, row, doc) }])); }
  function unwrapRefs(project, finalIds) {
    const resolve = value => { if (value && typeof value === 'object' && own(value, '$stable_ref')) return finalIds.get(value.$stable_ref) || '__missing_stable_reference__'; return value; };
    for (const n of project.trees[0].nodes) {
      n.prerequisites = n.prerequisites.map(g => g.map(resolve)); n.exclusive = n.exclusive.map(resolve);
      for (const list of [n.available, n.selectEffects, n.effects]) for (const a of list) for (const field of ['focusId', 'ideaId', 'fromId', 'toId', 'templateId']) if (own(a, field)) a[field] = resolve(a[field]);
    }
  }
  function nativePathGroups(base, local, incoming) {
    const paths = new Map();
    for (const uid of new Set([...base.keys(), ...local.keys(), ...incoming.keys()])) {
      const b = base.get(uid), l = local.get(uid), i = incoming.get(uid); let candidates;
      if (l && i) {
        const lp = l.entity.path, ip = i.entity.path, bp = b?.entity.path;
        candidates = !b || (lp !== ip && lp !== bp && ip !== bp) ? [lp, ip] : [lp === ip || ip === bp ? lp : ip];
      } else {
        const remaining = l || i;
        if (!remaining || (b && equal(remaining.entity, b.entity))) continue;
        candidates = [remaining.entity.path];
      }
      // Include every selectable path and delete/modify outcome. ID or scalar
      // choices must not reveal a new, unlisted path conflict during apply.
      for (const path of new Set(candidates.map(x => x.toLowerCase()))) {
        if (!paths.has(path)) paths.set(path, new Set()); paths.get(path).add(uid);
      }
    }
    return [...paths].filter(([, uids]) => uids.size > 1).map(([path, uids]) => ({ path, uids: [...uids].sort() }));
  }
  function mergeAll(base, local, incoming, choices, conflicts) {
    const project = dataCopy(base.project), maps = {}, ordering = {};
    for (const field of ['id', 'name', 'tag', 'notes']) project[field] = mergeField(base.project[field], local.project[field], incoming.project[field], 'project', 'project', field, conflicts, choices);
    for (const docName of ['base', 'local', 'incoming']) { maps[docName] = {}; for (const kind of KINDS) maps[docName][kind] = buildRows({ ...{ project: docName === 'base' ? base.project : docName === 'local' ? local.project : incoming.project }, identities: docName === 'base' ? base.identities : docName === 'local' ? local.identities : incoming.identities }, kind); }
    const mergedRows = {};
    for (const kind of KINDS) {
      const b = maps.base[kind], l = maps.local[kind], i = maps.incoming[kind], uids = [...new Set([...b.keys(), ...l.keys(), ...i.keys()])], rows = [];
      for (const uid of uids) { const merged = mergeEntity(b.get(uid), l.get(uid), i.get(uid), kind, uid, conflicts, choices); if (merged) rows.push(merged); }
      mergedRows[kind] = rows;
      ordering[kind] = mergeOrder([...b.keys()].map(uid => ({ uid })), [...l.keys()].map(uid => ({ uid })), [...i.keys()].map(uid => ({ uid })), kind, conflicts, choices);
    }
    // Distinct stable identities may independently introduce the same engine ID. Never silently keep both.
    const aliases = new Map();
    for (const kind of KINDS) {
      const byId = new Map(); for (const row of mergedRows[kind]) { if (!byId.has(row.entity.id)) byId.set(row.entity.id, []); byId.get(row.entity.id).push(row); }
      for (const [id, sameId] of byId) if (sameId.length > 1) {
        const sorted = sameId.map(x => x.uid).sort(), cid = conflictId(kind, sorted.join(','), '$id_collision'), choice = choices?.[cid];
        if (choice !== 'local' && choice !== 'incoming') conflicts.push({ id: cid, kind, uid: sorted.join(','), path: '$id_collision', base: null, local: sameId[0].entity.id === id ? sameId.map(x => x.uid) : [], incoming: sameId.map(x => x.uid), reason: 'same_id_add_collision' });
        const localUids = new Set(maps.local[kind].keys()), incomingUids = new Set(maps.incoming[kind].keys());
        const picked = choice === 'incoming' ? sameId.find(x => incomingUids.has(x.uid)) : sameId.find(x => localUids.has(x.uid));
        const winner = picked || sameId[0]; for (const row of sameId) if (row.uid !== winner.uid) aliases.set(row.uid, winner.uid);
        mergedRows[kind] = mergedRows[kind].filter(x => !sameId.some(y => y.uid === x.uid && x.uid !== winner.uid));
      }
    }
    // Filesystem paths share a case-insensitive namespace across native IDs.
    // Match a side's actual path owner, not merely UID membership: a renamed
    // base file can still exist at a different path on the other branch.
    for (const group of nativePathGroups(maps.base.nativeFile, maps.local.nativeFile, maps.incoming.nativeFile)) {
      const rowsAtPath = map => group.uids.map(uid => map.get(uid)).filter(row => row && row.entity.path.toLowerCase() === group.path);
      const cid = conflictId('nativeFile', group.uids.join(','), '$path_collision|' + group.path), choice = choices?.[cid];
      if (choice !== 'local' && choice !== 'incoming') conflicts.push({ id: cid, kind: 'nativeFile', uid: group.uids.join(','), path: '$path_collision', nativePath: group.path, base: rowsAtPath(maps.base.nativeFile).map(cloneMaybe), local: rowsAtPath(maps.local.nativeFile).map(cloneMaybe), incoming: rowsAtPath(maps.incoming.nativeFile).map(cloneMaybe), reason: 'path_collision' });
      const colliding = mergedRows.nativeFile.filter(row => group.uids.includes(row.uid) && row.entity.path.toLowerCase() === group.path);
      if (colliding.length < 2) continue;
      const selected = rowsAtPath(choice === 'incoming' ? maps.incoming.nativeFile : maps.local.nativeFile)[0];
      const selectedUid = selected && (aliases.get(selected.uid) || selected.uid);
      const winner = colliding.find(row => row.uid === selectedUid);
      if (!winner && (choice === 'local' || choice === 'incoming')) throw fail('choice', 'Path collision choice contradicts another entity choice: ' + cid);
      const kept = winner || colliding[0];
      mergedRows.nativeFile = mergedRows.nativeFile.filter(row => !colliding.some(other => other.uid === row.uid && row.uid !== kept.uid));
    }
    const arranged = {};
    for (const kind of KINDS) {
      const byUid = new Map(mergedRows[kind].map(x => [x.uid, x])); const order = ordering[kind].map(uid => aliases.get(uid) || uid).filter((uid, i, a) => byUid.has(uid) && a.indexOf(uid) === i);
      for (const row of mergedRows[kind]) if (!order.includes(row.uid)) order.push(row.uid);
      arranged[kind] = order.map(uid => byUid.get(uid).entity);
    }
    project.trees = arranged.tree.length ? arranged.tree : [];
    if (!project.trees.length) throw fail('semantic', 'Merge cannot remove the only supported tree.');
    project.trees[0].nodes = arranged.focus; project.ideas = arranged.idea; project.templates = arranged.template; project.nativeFiles = arranged.nativeFile;
    // Decode references from stable IDs only after all entities/IDs have been selected.
    const finalIds = new Map(); for (const kind of KINDS) for (const row of mergedRows[kind]) finalIds.set(row.uid, row.entity.id); for (const [from, to] of aliases) if (finalIds.has(to)) finalIds.set(from, finalIds.get(to));
    unwrapRefs(project, finalIds);
    return { project, mergedRows, aliases };
  }
  const plans = new WeakMap();
  function deepFreeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { for (const k of Reflect.ownKeys(value)) deepFreeze(value[k]); Object.freeze(value); } return value; }
  function validWrapper(value) { const w = assertWrapper(importDocument(value)); if (!w.validation.ok) throw fail('semantic', 'Merge requires semantically valid core projects.'); return w.value; }
  function migratedLegacyHead(doc) {
    const marker = /^ff_rev_migrate3_([a-f0-9]{64})_[a-f0-9]{64}$/.exec(doc.revision);
    if (!marker || doc.project.nativeFiles.length || doc.identities.nativeFiles.length) return null;
    const head = doc.ancestors[doc.ancestors.length - 1];
    return head && sha256(head.revision) === marker[1] ? head.revision : null;
  }
  function hasBase(branch, base) {
    if (branch.revision === base.revision) return true;
    // A legacy branch contains the original base head, not the synthetic v3
    // migration revision. Only that deterministic migration may use this alias;
    // subsequent schema 2 edits still require their actual revision as a base.
    const legacyHead = migratedLegacyHead(base);
    return branch.ancestors.some(a => a.lineageId === base.lineage.id && (a.revision === base.revision || a.revision === legacyHead) && a.fingerprint === a.revision);
  }
  function planMerge(baseValue, localValue, incomingValue) {
    const base = validWrapper(baseValue), local = validWrapper(localValue), incoming = validWrapper(incomingValue);
    if (base.lineage.id !== local.lineage.id || base.lineage.id !== incoming.lineage.id || base.lineage.root !== local.lineage.root || base.lineage.root !== incoming.lineage.root) throw fail('wronglineage', 'Merge documents belong to different lineages.');
    if (!hasBase(local, base) || !hasBase(incoming, base)) throw fail('missingbase', 'The supplied base is not an ancestor of both branches.');
    const conflicts = []; const preview = mergeAll(base, local, incoming, null, conflicts);
    const plan = { kind: 'FocusForgeMergePlan', lineageId: base.lineage.id, baseRevision: base.revision, localRevision: local.revision, incomingRevision: incoming.revision, conflicts, project: preview.project, preview: preview.project, status: conflicts.length ? 'conflicts' : 'ready' };
    plans.set(plan, { base, local, incoming }); return deepFreeze(plan);
  }
  function applyMerge(plan, choicesValue) {
    if (!plan || !plans.has(plan) || !Object.isFrozen(plan)) throw fail('plan', 'Only an unchanged plan returned by planMerge may be applied.');
    const choices = dataCopy(choicesValue || {}); if (!isPlain(choices)) throw fail('choice', 'Choices must be a plain object.');
    const allowed = new Set(plan.conflicts.map(x => x.id)); for (const key of Object.keys(choices)) if (!allowed.has(key) || !['local', 'incoming'].includes(choices[key])) throw fail('choice', 'Invalid conflict choice: ' + key);
    for (const conflict of plan.conflicts) if (!own(choices, conflict.id)) throw fail('conflict', 'Unresolved conflict: ' + conflict.id);
    const rec = plans.get(plan), conflicts = [], merged = mergeAll(rec.base, rec.local, rec.incoming, choices, conflicts);
    if (conflicts.length) throw fail('conflict', 'Conflict selections did not resolve all conflicts.');
    const coreCheck = Core.validateProject(merged.project); if (!coreCheck.ok) throw fail('semantic', 'Merged project failed core validation: ' + coreCheck.errors.map(x => x.code).join(', '));
    const ids = makeIdentities(merged.project, rec.local.identities);
    // Preserve a stable UID for entities originating only on the incoming branch.
    for (const kind of KINDS) for (const row of merged.mergedRows[kind]) { const target = ids[KEY[kind]].find(x => x.id === row.entity.id); if (target) target.uid = row.uid; }
    for (const focus of ids.focuses) focus.treeUid = ids.trees[0].uid;
    const ancestors = new Map(), sources = [rec.base, rec.local, rec.incoming];
    for (const d of sources) for (const a of d.ancestors) { ancestors.delete(a.revision); ancestors.set(a.revision, dataCopy(a)); }
    // Keep both merged branch heads and the explicit base even when their older histories expire.
    for (const d of sources) { ancestors.delete(d.revision); ancestors.set(d.revision, { lineageId: d.lineage.id, revision: d.revision, fingerprint: d.revision }); }
    return makeWrapper(merged.project, rec.base.lineage, ids, trimAncestors([...ancestors.values()]));
  }
  return Object.freeze({ format: FORMAT, formatVersion: VERSION, limits: LIMITS, newDocument, importDocument, reconcileDocument, planMerge, applyMerge });
});
