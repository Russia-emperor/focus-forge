'use strict';
/* Independent real Edge/Chromium CDP workflow regression. No package install.
 * Only writes reports/focus-forge/workflows-*; never changes application files.
 * Project/merge inputs use DOM.setFileInputFiles. Native directory inputs use
 * real DataTransfer + File objects (including webkitRelativePath) and onchange.
 * Static editor/import checks, not HOI4 engine verification or publication.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const C = require('./core.js');
const P = require('./project.js');
const N = require('./native-import.js');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'reports', 'focus-forge', 'workflows-' + new Date().toISOString().replace(/[:.]/g, '-'));
const downloads = path.join(OUT, 'downloads');
const fixtureDir = path.join(OUT, 'fixtures');
const profile = path.join(OUT, 'owned-browser-profile');
const EXE = process.env.FOCUS_FORGE_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const FUNCTION_FILES = ['index.html', 'core.js', 'project.js', 'native-import.js', 'app.js', 'workflow-ui.js', 'native-characters.js', 'native-states.js','native-workspace.js', 'native-ui.js', 'style.css','FAQ.html'];
fs.mkdirSync(downloads, { recursive: true });
fs.mkdirSync(fixtureDir, { recursive: true });
const startedAt = new Date().toISOString();
const checks = [], cases = [], exceptions = [], consoleErrors = [], requests = [], dialogs = [], steps = [];
let child, browser, page, browserVersion, currentCase = 'setup', fatalError = null, pageLoads = 0;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' : value && typeof value === 'object' ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}' : JSON.stringify(value);
const same = (a, b) => canonical(a) === canonical(b);
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hashes = () => Object.fromEntries(FUNCTION_FILES.map(name => [name, sha(path.join(__dirname, name))]));
const sourceHashesBefore = hashes();
function step(message, detail) { steps.push({ at: new Date().toISOString(), case: currentCase, message, detail }); }
function check(name, passed, detail) {
  checks.push({ case: currentCase, name, passed: !!passed, detail });
  if (!passed) { const error = Error('FAILED ' + name); error.detail = detail; throw error; }
}
class CDP {
  constructor(url) {
    this.ws = new WebSocket(url); this.nextId = 0; this.pending = new Map(); this.handlers = new Map();
    this.ready = new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = reject; });
    this.ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (pending) { clearTimeout(pending.timer); this.pending.delete(message.id); message.error ? pending.reject(Error(JSON.stringify(message.error))) : pending.resolve(message.result); }
      } else for (const handler of this.handlers.get(message.method) || []) handler(message.params);
    };
    this.ws.onclose = () => { for (const entry of this.pending.values()) { clearTimeout(entry.timer); entry.reject(Error('CDP closed')); } this.pending.clear(); };
  }
  async call(method, params = {}) {
    await this.ready;
    return new Promise((resolve, reject) => {
      const id = ++this.nextId, timer = setTimeout(() => { this.pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 20000);
      this.pending.set(id, { resolve, reject, timer }); this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, callback) { this.handlers.set(method, [...this.handlers.get(method) || [], callback]); }
  close() { this.ws.close(); }
}
async function waitFor(fn, description, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) { const result = await fn(); if (result) return result; await delay(70); }
  throw Error('Timed out: ' + description);
}
async function evaluate(expression) {
  const result = await page.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error('CDP evaluation: ' + JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function reloadForRecovery(description) {
  const before = pageLoads;
  try { await page.call('Page.reload'); }
  catch (error) { if (!/Inspected target navigated or closed|Target closed/.test(String(error))) throw error; }
  await waitFor(() => pageLoads > before, description + ' load event');
  await waitFor(() => evaluate('!!window.FocusForgeApp&&!document.getElementById("recovery").hidden'), description + ' recovery banner');
}
const documentValue = () => evaluate('FocusForgeApp.document()');
const snapshot = () => evaluate('FocusForgeApp.snapshot()');
async function click(id) { step('click', id); await evaluate(`document.getElementById(${JSON.stringify(id)}).click()`); }
async function input(id, value, event = 'input') {
  step('input', { id, value, event });
  await evaluate(`(()=>{const el=document.getElementById(${JSON.stringify(id)});if(!el)throw Error('Missing input');el.value=${JSON.stringify(String(value))};el.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
}
async function pointerClick(selector) {
  const rect = await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error('Missing selector');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  step('real pointer click', selector);
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
}
async function beginHeldDrag(focusId, dx = 1, dy = 1) {
  await input('search', focusId); await click('find');
  const selector = '.node[data-id=' + JSON.stringify(focusId) + ']';
  const rect = await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,zoom:FocusForgeApp.view().zoom};})()`);
  const destination = { x: rect.x + dx * 96 * rect.zoom, y: rect.y + dy * 128 * rect.zoom };
  step('real mouse drag while button remains held', { focusId, from: rect, destination });
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: destination.x, y: destination.y, button: 'left', buttons: 1 });
  return destination;
}
async function releaseMouse(position) { await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', buttons: 0, clickCount: 1 }); }
function fixture(name, value) { const file = path.join(fixtureDir, name); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2)); return file; }
async function setPicker(id, files) {
  step('CDP DOM.setFileInputFiles', { id, files: files.map(file => path.relative(OUT, file)) });
  const doc = await page.call('DOM.getDocument');
  const node = await page.call('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#' + id });
  if (!node.nodeId) throw Error('Missing picker: ' + id);
  await page.call('DOM.setFileInputFiles', { nodeId: node.nodeId, files });
}
async function closeDialogs() {
  await evaluate("for(const el of document.querySelectorAll('dialog[open]'))el.close()");
  await delay(40); // Allow the platform's asynchronous dialog close event before reopening.
}
async function loadProject(file, expectedProject) {
  await closeDialogs();
  if (await evaluate('!document.getElementById("recovery").hidden')) { await click('dismissRecovery'); step('independent-case recovery gate cleared explicitly'); }
  await setPicker('projectFile', [file]);
  await waitFor(() => evaluate('document.getElementById("projectFile").value===""'), 'project onchange completed');
  const actual = await snapshot();
  if (expectedProject && !same(actual, expectedProject)) throw Error('Fixture did not open: ' + await evaluate('document.getElementById("status").textContent'));
}
async function previewMerge(basePath, incomingPath) {
  await closeDialogs(); await click('mergeProject');
  if (basePath) await setPicker('mergeBasePicker', [basePath]);
  if (incomingPath) await setPicker('mergeIncomingPicker', [incomingPath]);
  await waitFor(() => evaluate(`(()=>{const s=document.getElementById('mergeStatus').textContent;return /无字段冲突|发现 .*冲突|拒绝合并|同时选择/.test(s)&&!s.includes('正在');})()`), 'merge preview result');
  return evaluate(`({text:document.getElementById('mergeStatus').textContent,disabled:document.getElementById('mergeApply').disabled,groups:[...document.querySelectorAll('#mergeConflicts fieldset')].map(el=>({legend:el.querySelector('legend').textContent,id:el.querySelector('input').dataset.conflict,name:el.querySelector('input').name}))})`);
}
async function nativeFiles(files, selectedRoot = 'selected_mod', rawBytes) {
  step('DataTransfer real File directory onchange', { selectedRoot, paths: Object.keys(files), rawBytes: !!rawBytes });
  await evaluate(`(()=>{const dt=new DataTransfer();const files=${JSON.stringify(files)};const bytes=${JSON.stringify(rawBytes || {})};for(const [relative,text]of Object.entries(files)){const parts=Object.prototype.hasOwnProperty.call(bytes,relative)?[new Uint8Array(bytes[relative])]:[text];const file=new File(parts,relative.split('/').pop(),{type:'text/plain',lastModified:1});Object.defineProperty(file,'webkitRelativePath',{value:${JSON.stringify(selectedRoot)}+'/'+relative});dt.items.add(file);}const picker=document.getElementById('nativePicker');picker.files=dt.files;picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await waitFor(() => evaluate("(()=>{const s=document.getElementById('nativeStatus').textContent;return !s.includes('正在')&&(/预览成功|未通过|预览失败|超过/.test(s));})()"), 'native onchange result');
  return evaluate("({status:document.getElementById('nativeStatus').textContent,disabled:document.getElementById('nativeApply').disabled,report:document.getElementById('nativeReport').textContent,selected:[...document.getElementById('nativePicker').files].map(f=>({name:f.name,path:f.webkitRelativePath,size:f.size}))})");
}
async function screenshot(name) {
  if (!page) return;
  const result = await page.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(result.data, 'base64'));
}
async function runCase(name, fn) {
  currentCase = name; const started = new Date().toISOString(); step('case begin');
  try { await fn(); cases.push({ name, status: 'PASS', started, ended: new Date().toISOString() }); console.log('PASS ' + name); }
  catch (error) {
    const evidence = { name, status: 'FAIL', started, ended: new Date().toISOString(), error: String(error.stack || error), detail: error.detail };
    try {
      evidence.ui = await evaluate("({status:document.getElementById('status')?.textContent,merge:document.getElementById('mergeStatus')?.textContent,native:document.getElementById('nativeStatus')?.textContent,report:document.getElementById('nativeReport')?.textContent,openDialogs:[...document.querySelectorAll('dialog[open]')].map(el=>el.id),document:window.FocusForgeApp?.document()})");
      await screenshot('failed-' + name);
    } catch (captureError) { evidence.captureError = String(captureError); }
    cases.push(evidence); console.error('FAIL ' + name + ': ' + error.message);
  }
}
function makeProject(id = 'workflow_fixture') {
  const project = C.createProject({ id, name: 'Workflow fixture', tag: 'GER', treeId: id + '_tree' });
  C.addFocus(project, { id: 'root_focus', name: 'Root', en: 'Root', notes: 'base note' });
  C.addFocus(project, { id: 'left_path', name: 'Left', en: 'Left', x: 2, y: 1, prerequisites: [['root_focus']] });
  C.addFocus(project, { id: 'right_path', name: 'Right', en: 'Right', x: 4, y: 1, prerequisites: [['root_focus']] });
  project.ideas.push({ id: 'workflow_spirit', name: 'Civic trust', description: 'Original fixture', modifiers: [{ key: 'political_power_gain', value: 0.15 }] });
  project.templates.push({ id: 'workflow_template', name: 'Workflow infantry', regiments: [{ unit: 'infantry', x: 0, y: 0 }], support: [] });
  project.trees[0].nodes[0].effects.push({ type: 'addIdea', ideaId: 'workflow_spirit' }, { type: 'createDivision', templateId: 'workflow_template', stateId: 1, name: 'Workflow guard' });
  if (!C.validateProject(project).ok) throw Error('Invalid generated test fixture');
  return project;
}
function branch(base, fn) { const project = clone(base.project); fn(project); return P.reconcileDocument(base, project); }
const findNode = (project, id) => project.trees[0].nodes.find(node => node.id === id);
function rawFixture() {
  return {
    'common/national_focus/hand_authored.txt': fs.readFileSync(path.join(__dirname, 'examples/import-hand-authored.focus.txt'), 'utf8'),
    'common/ideas/hand_authored.txt': fs.readFileSync(path.join(__dirname, 'examples/import-hand-authored-ideas.txt'), 'utf8'),
    'localisation/simp_chinese/hand_authored_l_simp_chinese.yml': fs.readFileSync(path.join(__dirname, 'examples/import-l_simp_chinese.yml'), 'utf8'),
    'localisation/english/hand_authored_l_english.yml': fs.readFileSync(path.join(__dirname, 'examples/import-l_english.yml'), 'utf8')
  };
}
async function main() {
  check('browser_executable_exists', fs.existsSync(EXE), EXE);
  child = spawn(EXE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  child.on('error', error => { fatalError = String(error); });
  fs.writeFileSync(path.join(OUT, 'owned-process.json'), JSON.stringify({ pid: child.pid, executable: EXE, profile, stdio: 'ignore' }, null, 2));
  const port = await waitFor(() => { const file = path.join(profile, 'DevToolsActivePort'); return fs.existsSync(file) && Number(fs.readFileSync(file, 'utf8').split('\n')[0]); }, 'isolated browser CDP', 20000);
  const version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); browserVersion = version;
  browser = new CDP(version.webSocketDebuggerUrl); await browser.ready;
  await browser.call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  page = new CDP(target.webSocketDebuggerUrl); await page.ready;
  page.on('Page.loadEventFired', () => { pageLoads++; });
  page.on('Runtime.exceptionThrown', event => exceptions.push(event.exceptionDetails));
  page.on('Runtime.consoleAPICalled', event => { if (event.type === 'error') consoleErrors.push(event.args.map(arg => arg.value || arg.description)); });
  page.on('Network.requestWillBeSent', event => requests.push({ url: event.request.url, type: event.type }));
  page.on('Network.webSocketCreated', event => requests.push({ url: event.url, type: 'WebSocket' }));
  page.on('Page.javascriptDialogOpening', event => { dialogs.push({ type: event.type, message: event.message }); page.call('Page.handleJavaScriptDialog', { accept: true }).catch(error => exceptions.push(String(error))); });
  for (const domain of ['Runtime', 'Page', 'Network', 'DOM']) await page.call(domain + '.enable');
  await page.call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1050, deviceScaleFactor: 1, mobile: false });
  await page.call('Page.navigate', { url: pathToFileURL(path.join(__dirname, 'index.html')).href });
  await waitFor(() => evaluate('!!window.FocusForgeApp&&!!window.FocusForgeProject&&!!window.FocusForgeNative'), 'application boot');
  check('isolated_blank_boot', await evaluate('FocusForgeApp.snapshot().trees[0].nodes.length===0&&document.getElementById("recovery").hidden'));

  const baseProject = makeProject(), base = P.newDocument(baseProject), basePath = fixture('base-v3.json', base);
  const legacyProject = clone(baseProject); legacyProject.schemaVersion = 1; delete legacyProject.nativeFiles;
  const legacyPath = fixture('legacy-v1.json', legacyProject);
  check('legacy_fixture_is_actual_schema1_without_native_files', legacyProject.schemaVersion === 1 && !Object.hasOwn(legacyProject, 'nativeFiles'));
  const cleanIncoming = branch(base, project => { project.notes = 'incoming project notes'; findNode(project, 'right_path').description = 'incoming right description'; });
  const cleanIncomingPath = fixture('incoming-clean-v3.json', cleanIncoming);

  await runCase('legacy-migration-and-v3-identity-roundtrip', async () => {
    await loadProject(legacyPath, baseProject); const migratedA = await documentValue();
    check('v1_migrates_to_v3_core2', migratedA.format === 'focus-forge-document' && migratedA.formatVersion === 3 && migratedA.project.schemaVersion === 2 && same(migratedA.project.nativeFiles, []));
    check('v1_migration_identity_covers_all_entity_kinds', migratedA.identities.trees.length === 1 && migratedA.identities.focuses.length === 3 && migratedA.identities.ideas.length === 1 && migratedA.identities.templates.length === 1 && same(migratedA.identities.nativeFiles, []));
    await loadProject(legacyPath, baseProject); const migratedB = await documentValue();
    check('same_v1_import_mints_independent_lineage', migratedA.lineage.id !== migratedB.lineage.id && migratedA.lineage.root !== migratedB.lineage.root);
    check('same_v1_import_does_not_guess_stable_uids', migratedA.identities.focuses.every(a => !migratedB.identities.focuses.some(b => a.uid === b.uid)));
    await click('saveProject');
    const filename = baseProject.id + '.focus-forge.json';
    await waitFor(() => fs.existsSync(path.join(downloads, filename)), 'actual v3 JSON download');
    const saved = JSON.parse(fs.readFileSync(path.join(downloads, filename), 'utf8'));
    check('downloaded_v3_preserves_entire_document_and_identity', same(saved, migratedB));
    await reloadForRecovery('v3 identity');
    await click('restore');
    check('recovery_restores_exact_v3_document_identity', same(await documentValue(), migratedB));
    await loadProject(basePath, baseProject);
    await loadProject(path.join(downloads, filename), baseProject);
    check('real_file_open_v3_preserves_revision_lineage_and_uids', same(await documentValue(), migratedB));
  });

  await runCase('held-drag-save-and-beforeunload-identity-recovery', async () => {
    const initial = P.newDocument(makeProject('held_drag_fixture'));
    await loadProject(fixture('held-drag-v3.json', initial), initial.project);
    const storage = () => evaluate("Object.fromEntries(Object.keys(localStorage).filter(key=>key.startsWith('FocusForge.project.')).sort().map(key=>[key,localStorage.getItem(key)]))");
    const storageBefore = await storage();
    await input('projectNotes', 'queued input immediately before held drag');
    let position = await beginHeldDrag('root_focus');
    try {
      await delay(500); // Deliberately cross the application's 300 ms autosave timer with the pointer still down.
      const moving = await snapshot();
      check('held_drag_real_pointer_moves_node_before_release', findNode(moving, 'root_focus').x === 1 && findNode(moving, 'root_focus').y === 1);
      check('held_drag_timer_does_not_persist_invalid_intermediate_wrapper', same(await storage(), storageBefore));
      await screenshot('held-drag-before-save');
      await page.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: 2, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, nativeVirtualKeyCode: 83 });
      await page.call('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 0, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, nativeVirtualKeyCode: 83 });
      const downloaded = path.join(downloads, 'held_drag_fixture.focus-forge.json');
      await waitFor(() => fs.existsSync(downloaded), 'Ctrl+S download during held drag');
      const saved = JSON.parse(fs.readFileSync(downloaded, 'utf8')), committed = await documentValue();
      check('held_drag_ctrl_s_commits_valid_downloadable_revision', same(P.importDocument(saved), saved) && same(saved, committed) && same(saved.project, moving));
      check('held_drag_ctrl_s_keeps_lineage_and_all_stable_uids', same(saved.lineage, initial.lineage) && same(saved.identities, initial.identities));
      await releaseMouse(position); position = null;
      await reloadForRecovery('held-drag saved');
      await click('restore');
      check('held_drag_saved_revision_recovers_exactly_after_refresh', same(await documentValue(), saved));
      // A second still-held drag is committed solely by beforeunload, not pointerup or Save.
      position = await beginHeldDrag('root_focus'); await delay(400);
      // Compare only the draft project below: beforeunload creates a fresh opaque revision token.
      const pending = await snapshot();
      check('beforeunload_test_has_second_unreleased_real_drag', findNode(pending, 'root_focus').x === 2 && findNode(pending, 'root_focus').y === 2);
      await reloadForRecovery('active-drag beforeunload');
      await releaseMouse(position); position = null; await click('restore');
      const restored = await documentValue();
      const restoredRoot = restored.project.trees[0].nodes.find(node => node.id === 'root_focus');
      check('beforeunload_commits_and_restores_active_drag_project', restoredRoot.x === 2 && restoredRoot.y === 2 && same(restored.project, pending) && same(P.importDocument(restored).project, restored.project));
      check('beforeunload_drag_keeps_stable_identity_and_lineage', same(restored.identities, initial.identities) && same(restored.lineage, initial.lineage));
    } finally { if (position) await releaseMouse(position); }
  });

  await runCase('rolling-history-600-trusted-inputs-save-and-recover', async () => {
    const initial = P.newDocument(makeProject('rolling_history_fixture'));
    await loadProject(fixture('rolling-history-v3.json', initial), initial.project);
    // CDP inserts trusted browser input, exercising the actual UI handler once per edit.
    // The observer reads committed state only; it never calls reconciliation or replaces app state.
    await evaluate(`(()=>{const el=document.getElementById('projectNotes');const observed={events:0,trusted:0,mismatches:[],revisions:[]};const listener=event=>{observed.events++;if(event.isTrusted)observed.trusted++;const doc=FocusForgeApp.document();observed.revisions.push(doc.revision);if(doc.project.notes!=='x'.repeat(observed.events))observed.mismatches.push({input:observed.events,noteLength:doc.project.notes.length,status:document.getElementById('status').textContent});};el.addEventListener('input',listener);window.__workflowRollingInputs={observed,remove:()=>el.removeEventListener('input',listener)};el.focus();el.select();})()`);
    let observed;
    step('begin 600 consecutive trusted CDP Input.insertText edits', { id: 'projectNotes', count: 600 });
    try {
      for (let index = 0; index < 600; index++) await page.call('Input.insertText', { text: 'x' });
      observed = await evaluate('window.__workflowRollingInputs.observed');
    } finally {
      await evaluate('window.__workflowRollingInputs.remove();delete window.__workflowRollingInputs');
    }
    step('completed consecutive trusted edits', { events: observed.events, trusted: observed.trusted, uniqueRevisions: new Set(observed.revisions).size, mismatches: observed.mismatches });
    check('rolling_600_trusted_inputs_each_commit_a_distinct_revision', observed.events === 600 && observed.trusted === 600 && observed.mismatches.length === 0 && new Set(observed.revisions).size === 600, { events: observed.events, trusted: observed.trusted, uniqueRevisions: new Set(observed.revisions).size, mismatches: observed.mismatches });
    const after600 = await documentValue();
    check('rolling_600_inputs_keep_latest_project_and_valid_document', after600.project.notes === 'x'.repeat(600) && same(P.importDocument(after600), after600) && await evaluate('FocusForgeApp.validation().ok'));
    check('rolling_history_retains_exact_recent_512_ancestors', after600.ancestors.length === 512 && same(after600.ancestors.map(item => item.revision), observed.revisions.slice(-513, -1)) && !after600.ancestors.some(item => item.revision === initial.revision));
    check('rolling_history_preserves_lineage_and_all_stable_uids', same(after600.lineage, initial.lineage) && same(after600.identities, initial.identities));
    await page.call('Input.insertText', { text: ' after 600 edits' });
    const latest = await documentValue();
    check('rolling_history_editor_accepts_next_real_input_after_600', latest.project.notes === 'x'.repeat(600) + ' after 600 edits' && latest.revision !== after600.revision && latest.ancestors.length === 512 && same(P.importDocument(latest), latest) && await evaluate('!document.querySelector("main").inert&&!document.getElementById("saveProject").disabled'));
    await screenshot('rolling-history-after-600');
    await click('saveProject');
    const downloaded = path.join(downloads, 'rolling_history_fixture.focus-forge.json');
    await waitFor(() => fs.existsSync(downloaded), 'rolling-history actual JSON download');
    const saved = JSON.parse(fs.readFileSync(downloaded, 'utf8'));
    check('rolling_history_download_is_exact_latest_importable_document', same(saved, latest) && same(P.importDocument(saved), saved));
    await reloadForRecovery('rolling history after 600 edits');
    await click('restore');
    check('rolling_history_reload_recovery_restores_latest_exact_document', same(await documentValue(), latest) && await evaluate('document.getElementById("projectNotes").value===FocusForgeApp.snapshot().notes'));
    await loadProject(basePath, baseProject);
    await loadProject(downloaded, latest.project);
    check('rolling_history_saved_json_reopens_with_latest_project_and_identity', same(await documentValue(), latest) && await evaluate('FocusForgeApp.validation().ok'));
  });

  await runCase('nonconflicting-merge-preview-cancel-undo-redo', async () => {
    await loadProject(basePath, baseProject);
    await input('projectName', 'Local project title'); await input('search', 'left_path'); await click('find'); await input('focusNotes', 'local left note');
    const local = await documentValue(); const preview = await previewMerge(basePath, cleanIncomingPath);
    check('clean_merge_preview_ready_without_conflicts', !preview.disabled && preview.groups.length === 0, preview);
    check('clean_merge_preview_does_not_mutate_local', same(await documentValue(), local));
    await click('mergeCancel'); await delay(40);
    check('clean_merge_cancel_keeps_exact_document', same(await documentValue(), local));
    await previewMerge(basePath, cleanIncomingPath); await click('mergeApply');
    const merged = await documentValue(); const expected = P.applyMerge(P.planMerge(base, local, cleanIncoming), {});
    check('clean_merge_keeps_local_and_incoming_fields', same(merged.project, expected.project) && merged.project.name === 'Local project title' && merged.project.notes === 'incoming project notes' && findNode(merged.project, 'left_path').notes === 'local left note' && findNode(merged.project, 'right_path').description === 'incoming right description');
    check('clean_merge_retains_shared_stable_identities', same(merged.identities, base.identities) && same(merged.lineage, base.lineage));
    check('clean_merge_result_valid', await evaluate('FocusForgeApp.validation().ok'));
    await click('undo'); check('merge_undo_is_one_atomic_step_with_identity', same(await documentValue(), local));
    await click('redo'); check('merge_redo_restores_exact_merged_document', same(await documentValue(), merged));
  });

  await runCase('conflict-radios-individual-choice-and-cancel', async () => {
    await loadProject(basePath, baseProject);
    await input('projectName', 'Local conflict title'); await input('search', 'root_focus'); await click('find');
    await input('focusName', 'Local root title'); await input('focusNotes', 'local conflict note');
    const local = await documentValue();
    const incoming = branch(base, project => { project.name = 'Incoming conflict title'; findNode(project, 'root_focus').name = 'Incoming root title'; findNode(project, 'root_focus').notes = 'incoming conflict note'; });
    const incomingPath = fixture('incoming-conflict-v3.json', incoming);
    const expectedPlan = P.planMerge(base, local, incoming);
    let preview = await previewMerge(basePath, incomingPath);
    check('multiple_conflicts_render_actual_separate_radio_groups', preview.groups.length === 3 && new Set(preview.groups.map(group => group.name)).size === 3 && same(preview.groups.map(group => group.id).sort(), expectedPlan.conflicts.map(conflict => conflict.id).sort()), preview);
    check('unresolved_conflicts_disable_apply', preview.disabled);
    await click('mergeApply'); check('disabled_apply_cannot_mutate_document', same(await documentValue(), local));
    const choices = {};
    for (let index = 0; index < preview.groups.length; index++) {
      const side = index % 2 ? 'incoming' : 'local'; choices[preview.groups[index].id] = side;
      await pointerClick('#mergeConflicts fieldset:nth-child(' + (index + 1) + ') input[value=' + side + ']');
      check('conflict_' + (index + 1) + '_choice_preserves_previous_radio_choices', await evaluate(`document.querySelectorAll('#mergeConflicts input:checked').length===${index + 1}`));
      check('conflict_' + (index + 1) + '_apply_disabled_until_all_chosen', await evaluate('document.getElementById("mergeApply").disabled') === (index + 1 < preview.groups.length));
    }
    await screenshot('conflicts-resolved-preview'); await click('mergeCancel'); await delay(40);
    check('conflict_cancel_discards_choices_without_mutation', same(await documentValue(), local));
    preview = await previewMerge(basePath, incomingPath);
    check('reopening_conflicts_has_no_stale_choices', preview.disabled && await evaluate('document.querySelectorAll("#mergeConflicts input:checked").length===0'));
    for (let index = 0; index < preview.groups.length; index++) await pointerClick('#mergeConflicts fieldset:nth-child(' + (index + 1) + ') input[value=' + choices[preview.groups[index].id] + ']');
    await click('mergeApply'); const merged = await documentValue(), expected = P.applyMerge(expectedPlan, choices);
    check('selected_local_and_incoming_fields_are_honored', same(merged.project, expected.project));
    await click('undo'); check('conflict_merge_undo_restores_all_original_fields_and_uids', same(await documentValue(), local));
    await click('redo'); check('conflict_merge_redo_restores_all_selected_fields_and_uids', same(await documentValue(), merged));
  });

  await runCase('missing-base-and-wrong-lineage-fail-closed', async () => {
    await loadProject(basePath, baseProject); const local = await documentValue();
    let preview = await previewMerge(null, cleanIncomingPath);
    check('missing_base_picker_blocks_apply', preview.disabled && preview.text.includes('同时选择') && same(await documentValue(), local), preview);
    await click('mergeCancel'); await delay(40);
    const unrelated = P.newDocument(baseProject), unrelatedPath = fixture('unrelated-same-ids-v3.json', unrelated);
    preview = await previewMerge(basePath, unrelatedPath);
    check('different_lineage_rejected_without_overwrite', preview.disabled && preview.text.startsWith('拒绝合并') && /lineage/i.test(preview.text) && same(await documentValue(), local), preview);
    await click('mergeCancel'); await delay(40);
    const nonAncestor = branch(base, project => { project.notes = 'this is not shared base'; });
    preview = await previewMerge(fixture('not-common-ancestor-v3.json', nonAncestor), cleanIncomingPath);
    check('same_lineage_nonancestor_base_is_rejected', preview.disabled && preview.text.startsWith('拒绝合并') && /ancestor|base/i.test(preview.text) && same(await documentValue(), local), preview);
    await click('mergeCancel'); await delay(40);
  });

  await runCase('stale-local-plan-cannot-overwrite-new-edit', async () => {
    await loadProject(basePath, baseProject);
    const preview = await previewMerge(basePath, cleanIncomingPath);
    check('stale_test_starts_from_ready_ui_plan', !preview.disabled && preview.groups.length === 0, preview);
    // Trigger the real editor input handler after preview, not a project replacement or mocked core.
    await input('projectNotes', 'local edit made after merge preview'); const edited = await documentValue();
    await click('mergeApply');
    const result = await evaluate("({open:document.getElementById('mergeDialog').open,status:document.getElementById('mergeStatus').textContent})");
    check('stale_ui_merge_is_explicitly_rejected', result.open && /过期|已变化|重新/.test(result.status), result);
    check('stale_rejection_preserves_exact_new_local_edit', same(await documentValue(), edited));
    await click('mergeCancel'); await delay(40); await click('undo');
    check('stale_rejection_adds_no_undo_step', same(await documentValue(), base));
    // Independent exposed-API guard uses an actual CDP keyboard edit outside any modal.
    await evaluate(`window.__workflowPlan=FocusForgeApp.planMerge(${JSON.stringify(base)},${JSON.stringify(cleanIncoming)})`);
    await evaluate("(()=>{const el=document.getElementById('projectName');el.focus();el.select();})()");
    await page.call('Input.insertText', { text: 'actual keyboard local edit after API plan' });
    const keyboardEdit = await documentValue();
    const rejected = await evaluate("(()=>{try{FocusForgeApp.applyMerge(window.__workflowPlan,{});return{rejected:false};}catch(error){return{rejected:true,message:error.message};}finally{delete window.__workflowPlan;}})()");
    check('stale_api_plan_rejects_actual_keyboard_edit', rejected.rejected && /过期|已变化|重新/.test(rejected.message) && same(await documentValue(), keyboardEdit), rejected);
  });

  const compiledProject = makeProject('native_embedded'), compiled = C.compileProject(compiledProject), raw = rawFixture();
  fixture('embedded-compiled-files.json', compiled.files); fixture('hand-authored-relative-files.json', raw);
  await runCase('native-embedded-full-directory-preview-and-explicit-replace', async () => {
    await loadProject(basePath, baseProject); const before = await documentValue();
    check('embedded_fixture_is_full_compiler_output_with_dependencies', Object.keys(compiled.files).some(file => file.endsWith('.mod')) && Object.keys(compiled.files).some(file => file.includes('common/scripted_effects/')) && Object.keys(compiled.files).some(file => file.endsWith('focus-forge-project.json')) && N.inspectNativeFiles(compiled.files).ok, Object.keys(compiled.files));
    await click('importNative'); let preview = await nativeFiles(compiled.files, 'unpacked_export');
    check('embedded_full_directory_preview_succeeds', !preview.disabled && preview.status.includes('预览成功'), preview);
    check('embedded_preview_does_not_mutate_document', same(await documentValue(), before));
    await click('nativeCancel'); await delay(40);
    check('embedded_preview_cancel_keeps_current_project', same(await documentValue(), before));
    await click('importNative'); preview = await nativeFiles(compiled.files, 'unpacked_export'); await screenshot('embedded-import-preview');
    await click('nativeApply'); const imported = await documentValue();
    check('embedded_explicit_replace_preserves_all_compiled_project_fields', same(imported.project, compiledProject));
    check('embedded_import_mints_independent_lineage', imported.lineage.id !== before.lineage.id);
    await click('undo'); check('embedded_replace_one_step_undo_restores_identity', same(await documentValue(), before));
    await click('redo'); check('embedded_replace_redo_restores_exact_import_document', same(await documentValue(), imported));
  });

  await runCase('native-handwritten-supported-subset-directory-import', async () => {
    await loadProject(basePath, baseProject); const before = await documentValue();
    await click('importNative'); const preview = await nativeFiles(raw, 'handwritten_mod');
    check('raw_handwritten_subset_directory_preview_succeeds', !preview.disabled && preview.status.includes('预览成功'), preview);
    const report = JSON.parse(preview.report);
    check('raw_report_has_expected_tag_tree_count_and_no_engine_claim', report.ok === true && report.tag === 'GER' && report.treeId === 'sample_tree' && report.focusCount === 3 && report.engineVerified === false && report.sourceFiles.length === 4, report);
    check('raw_preview_retains_current_document', same(await documentValue(), before));
    await click('nativeApply'); const imported = await documentValue();
    check('raw_import_keeps_native_relations_and_effects', imported.project.trees[0].nodes.length === 3 && same(findNode(imported.project, 'sample_c').prerequisites, [['sample_a', 'sample_b']]) && same(findNode(imported.project, 'sample_a').exclusive, ['sample_b']) && same(findNode(imported.project, 'sample_a').effects.map(effect => effect.type), ['politicalPower', 'stability', 'addIdea', 'resource']) && imported.project.ideas.length === 2);
    check('raw_import_new_lineage_and_valid_editable_project', imported.lineage.id !== before.lineage.id && await evaluate('FocusForgeApp.validation().ok'));
    await click('undo'); check('raw_import_undo_keeps_old_workspace_intact', same(await documentValue(), before));
  });

  async function rejectNative(name, files, expectedCode, bytes) {
    await runCase(name, async () => {
      await loadProject(basePath, baseProject); const before = await documentValue();
      await click('importNative'); const preview = await nativeFiles(files, 'rejected_mod', bytes);
      const report = preview.report ? JSON.parse(preview.report) : null;
      check(name + '_disabled_and_diagnostic', preview.disabled && (report ? report.ok === false && [...report.errors || [], ...report.unsupported || []].some(issue => issue.code === expectedCode && typeof issue.path === 'string' && issue.line >= 1) : expectedCode === 'invalid_utf8' && /预览失败/.test(preview.status)), preview);
      check(name + '_preview_preserves_exact_workspace', same(await documentValue(), before));
      await click('nativeApply'); check(name + '_cannot_apply_rejected_input', same(await documentValue(), before));
      await click('nativeCancel'); await delay(40);
    });
  }
  const focusPath = 'common/national_focus/hand_authored.txt';
  const badEffect = clone(raw); badEffect[focusPath] = badEffect[focusPath].replace('add_stability = 0.1', 'unknown_workflow_effect = 1');
  await rejectNative('native-unknown-effect-rejected', badEffect, 'unsupported_effect');
  const badSyntax = clone(raw); badSyntax[focusPath] = badSyntax[focusPath].replace(/\}\s*$/, '');
  await rejectNative('native-truncated-syntax-rejected', badSyntax, 'truncated_block');
  await rejectNative('native-unknown-file-rejected', { ...raw, 'common/events/not_supported.txt': 'country_event = { id = workflows.1 }' }, 'unsupported_file');
  const tampered = clone(compiled.files), compiledFocus = Object.keys(tampered).find(file => file.includes('/common/national_focus/'));
  tampered[compiledFocus] += '\n# changed exported native text\n';
  await rejectNative('native-embedded-mismatch-rejected', tampered, 'package_mismatch');
  await rejectNative('native-invalid-utf8-rejected', raw, 'invalid_utf8', { [focusPath]: [0xc3, 0x28] });

  await closeDialogs(); await screenshot('final-editor');
}
async function finish() {
  currentCase = 'global-invariants';
  const sourceHashesAfter = hashes();
  for (const [name, passed, detail] of [
    ['no_external_application_requests', requests.every(request => /^(file:|blob:|data:|about:)/.test(request.url)), requests.filter(request => !/^(file:|blob:|data:|about:)/.test(request.url))],
    ['no_runtime_exceptions', exceptions.length === 0, exceptions],
    ['no_console_errors', consoleErrors.length === 0, consoleErrors],
    ['functional_sources_unchanged_during_test', same(sourceHashesBefore, sourceHashesAfter), { before: sourceHashesBefore, after: sourceHashesAfter }]
  ]) { try { check(name, passed, detail); } catch (_) { /* Preserve all final invariants, not only the first failure. */ } }
  const passed = checks.filter(item => item.passed).length, failed = checks.filter(item => !item.passed).length;
  const failedCases = cases.filter(item => item.status === 'FAIL').length;
  const status = !fatalError && !failed && !failedCases ? 'PASS' : 'FAIL';
  const report = { status, engineVerified: false, startedAt, endedAt: new Date().toISOString(), counts: { cases: cases.length, passedCases: cases.length - failedCases, failedCases, assertions: checks.length, passed, failed }, environment: { node: process.version, browser: browserVersion?.Browser, executable: EXE, ownedPid: child?.pid, transport: 'CDP WebSocket; isolated headless profile; child stdio ignore', appUrl: pathToFileURL(path.join(__dirname, 'index.html')).href }, fatalError, sourceHashesBefore, sourceHashesAfter, testScriptSha256: sha(__filename), cases, checks, dialogs, exceptions, consoleErrors, requests, steps };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  const rows = ['# Focus Forge independent browser workflows', '', '- Status: **' + status + '**', '- Cases: ' + report.counts.passedCases + '/' + cases.length + ' passed; assertions: ' + passed + '/' + checks.length + ' passed (' + failed + ' failed).', '- Browser: ' + (browserVersion?.Browser || 'unavailable') + '; Node: ' + process.version + '.', '- Real isolated headless browser; CDP DOM.setFileInputFiles for project/merge; DataTransfer + real File directory onchange for native import.', '- No production test bypass; no game process, installation, GitHub publication or external application requests. engineVerified=false.', '- The CDP control connection uses owned loopback only; application network requests are reported separately.', '- Generated fixtures, downloads, screenshots and machine-readable evidence are adjacent to this report.', '', '## Cases', '', ...cases.map(item => '- ' + item.status + ' ' + item.name + (item.status === 'FAIL' ? ': ' + item.error.split('\n')[0] : '')), '', '## Functional source SHA256 (after run)', '', '| File | SHA256 |', '| --- | --- |', ...Object.entries(sourceHashesAfter).map(([name, hash]) => '| [' + name + '](<' + path.relative(OUT, path.join(__dirname, name)).replace(/\\/g, '/') + '>) | `' + hash + '` |'), '', 'Script SHA256: `' + report.testScriptSha256 + '`', '', '## Failure evidence', '', ...cases.filter(item => item.status === 'FAIL').map(item => '### ' + item.name + '\n\n```text\n' + item.error + '\n```\n\n' + (item.ui ? '```json\n' + JSON.stringify(item.ui, null, 2) + '\n```' : '')), ...(fatalError ? ['```text', fatalError, '```'] : []), ''];
  fs.writeFileSync(path.join(OUT, 'report.md'), rows.join('\n'));
  console.log(JSON.stringify({ status, counts: report.counts, folder: OUT, sourceHashesAfter, testScriptSha256: report.testScriptSha256 }));
  if (status !== 'PASS') process.exitCode = 1;
}
main().catch(error => { fatalError = String(error.stack || error); console.error(fatalError); }).finally(async () => {
  try { await finish(); } catch (error) { console.error(error.stack || error); process.exitCode = 1; }
  finally {
    try { if (browser) { await browser.call('Browser.close'); browser.close(); } else if (child) child.kill(); }
    catch (_) { if (child) child.kill(); }
    finally { if (page) page.close(); }
  }
});
