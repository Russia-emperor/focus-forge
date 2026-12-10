/* Explicit merge and finite native import adapters. No network or game access. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const text = (tag, value) => { const el = document.createElement(tag); el.textContent = String(value); return el; };
  const app = window.FocusForgeApp, P = window.FocusForgeProject, N = window.FocusForgeNative;
  if (!app || !P || !N) return;
  let plan = null, pending = null, mergeEpoch = 0, nativeEpoch = 0;
  const status = (el, message, bad = false) => { el.textContent = message; el.classList.toggle('error', bad); };
  async function readDocument(file) {
    if (!file) throw Error('未选择文件。');
    if (file.size > 16 * 1024 * 1024) throw Error('工程超过 16 MiB 限制。');
    const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
    return P.importDocument(JSON.parse(content));
  }
  function clearMerge() {
    mergeEpoch++; plan = null;
    $('mergeApply').disabled = true; $('mergeConflicts').replaceChildren();
    status($('mergeStatus'), '选择共同基线与 incoming 工程以预览差异。');
  }
  const valueText = value => value === null || value === undefined ? '（不存在／已删除）' : JSON.stringify(value, null, 2);
  function drawPlan() {
    const root = $('mergeConflicts'); root.replaceChildren();
    if (!plan) return;
    if (plan.conflicts.length > 5000) { plan = null; status($('mergeStatus'), '冲突超过 5000，拒绝显示或应用。', true); return; }
    for (const [index, conflict] of plan.conflicts.entries()) {
      const box = text('fieldset', ''); box.className = 'merge-conflict';
      box.append(text('legend', `${conflict.kind} · ${conflict.path} · ${conflict.reason || '冲突'}`));
      for (const [side, label] of [['local', '保留本地'], ['incoming', '采用另一分支']]) {
        const labelEl = text('label', label), radio = document.createElement('input');
        radio.type = 'radio'; radio.name = 'merge_choice_' + index; radio.value = side;
        radio.dataset.conflict = conflict.id; labelEl.prepend(radio);
        box.append(labelEl, text('pre', valueText(conflict[side])));
      }
      root.append(box);
    }
    status($('mergeStatus'), plan.conflicts.length ? `发现 ${plan.conflicts.length} 个冲突；须逐项选择一侧，未解决不能应用。` : '无字段冲突；检查后可应用。');
    $('mergeApply').disabled = plan.conflicts.length > 0;
  }
  async function prepareMerge() {
    const epoch = ++mergeEpoch, baseFile = $('mergeBasePicker').files[0], incomingFile = $('mergeIncomingPicker').files[0];
    plan = null; $('mergeApply').disabled = true; $('mergeConflicts').replaceChildren();
    if (!baseFile || !incomingFile) { status($('mergeStatus'), '请同时选择共同基线与 incoming 分支。'); return; }
    status($('mergeStatus'), '正在读取并校验工程…');
    try {
      const base = await readDocument(baseFile), incoming = await readDocument(incomingFile);
      if (epoch !== mergeEpoch || !$('mergeDialog').open) return;
      plan = app.planMerge(base, incoming); drawPlan();
    } catch (error) {
      if (epoch !== mergeEpoch || !$('mergeDialog').open) return;
      plan = null; status($('mergeStatus'), '拒绝合并：' + error.message, true);
    }
  }
  function allChosen() {
    if (!plan) return false;
    const chosen = new Set([...document.querySelectorAll('#mergeConflicts input:checked')].map(el => el.dataset.conflict));
    return plan.conflicts.every(conflict => chosen.has(conflict.id));
  }
  $('mergeProject').onclick = () => { clearMerge(); $('mergeBasePicker').value = ''; $('mergeIncomingPicker').value = ''; $('mergeDialog').showModal(); };
  $('mergeBasePicker').onchange = prepareMerge; $('mergeIncomingPicker').onchange = prepareMerge;
  $('mergeCancel').onclick = () => $('mergeDialog').close();
  $('mergeDialog').addEventListener('close', clearMerge);
  $('mergeDialog').addEventListener('change', event => { if (event.target.matches('#mergeConflicts input[type=radio]')) $('mergeApply').disabled = !allChosen(); });
  $('mergeApply').onclick = () => {
    if (!allChosen()) return;
    try {
      const choices = Object.create(null);
      for (const el of document.querySelectorAll('#mergeConflicts input:checked')) choices[el.dataset.conflict] = el.value;
      app.applyMerge(plan, choices); $('mergeDialog').close();
      app.say('三方合并已作为一个撤销步骤应用；请校验并另存工程。');
    } catch (error) { status($('mergeStatus'), '合并未应用：' + error.message, true); }
  };
  function clearNative() { nativeEpoch++; pending = null; $('nativeApply').disabled = true; }
  $('importNative').onclick = () => {
    clearNative(); $('nativePicker').value = ''; $('nativeReport').textContent = '';
    status($('nativeStatus'), '选择已解压目录；仅预览不会修改当前工程。'); $('nativeDialog').showModal();
  };
  $('nativeCancel').onclick = () => $('nativeDialog').close();
  $('nativeDialog').addEventListener('close', clearNative);
  $('nativePicker').onchange = async () => {
    clearNative(); const epoch = nativeEpoch, selected = [...$('nativePicker').files];
    $('nativeReport').textContent = '';
    if (!selected.length) return;
    if (selected.length > N.limits.files) { status($('nativeStatus'), `文件数超过 ${N.limits.files} 限制。`, true); return; }
    status($('nativeStatus'), '正在读取并校验文件；工作区保持不变…');
    try {
      let total = 0;
      const files = Object.create(null), paths = selected.map(file => file.webkitRelativePath || file.name);
      // Strip exactly the folder selected by the browser, never an internal common/localisation path.
      const root = paths[0].split('/')[0];
      const hasSelectionRoot = selected.every((file, index) => file.webkitRelativePath && paths[index].startsWith(root + '/'));
      for (const [index, file] of selected.entries()) {
        total += file.size;
        if (total > 16 * 1024 * 1024) throw Error('所选 UTF-8 文件总计超过 16 MiB 字节限制。');
        const path = hasSelectionRoot ? paths[index].slice(root.length + 1) : paths[index];
        if (Object.prototype.hasOwnProperty.call(files, path)) throw Error('重复文件路径：' + path);
        const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
        if (epoch !== nativeEpoch || !$('nativeDialog').open) return;
        Object.defineProperty(files, path, { value: content, enumerable: true });
      }
      const result = N.inspectNativeFiles(files, {});
      if (epoch !== nativeEpoch || !$('nativeDialog').open) return;
      $('nativeReport').textContent = JSON.stringify({ ok: result.ok, tag: result.project?.tag, treeId: result.project?.trees?.[0]?.id, focusCount: result.project?.trees?.[0]?.nodes?.length, sourceFiles: result.sourceFiles, errors: result.errors, warnings: result.warnings, unsupported: result.unsupported, engineVerified: false }, null, 2);
      if (!result.ok || !result.project) { status($('nativeStatus'), '未通过有限语法检查；工程未改动，请查看带路径/行号的问题。', true); return; }
      pending = P.importDocument(result.project);
      status($('nativeStatus'), '预览成功。明确替换前不会修改当前工程；原生导入使用全新独立谱系，不猜测历史身份。');
      $('nativeApply').disabled = false;
    } catch (error) {
      if (epoch !== nativeEpoch || !$('nativeDialog').open) return;
      pending = null; status($('nativeStatus'), '导入预览失败：' + error.message, true);
    }
  };
  $('nativeApply').onclick = () => {
    if (!pending) return;
    if (app.hasUnsaved() && !window.confirm('导入会替换当前工作区；恢复副本不是持久备份。是否继续？')) return;
    try { app.replaceDocument(pending); $('nativeDialog').close(); app.say('有限原生文件已导入为独立工程；请校验并另存。尚未通过游戏引擎验证。'); }
    catch (error) { status($('nativeStatus'), '替换失败：' + error.message, true); }
  };
})();
