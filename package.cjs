'use strict';
// Only reviewed, named standalone sources enter the release. Never traverse the
// workspace, include profiles/secrets, or pick up users' private project files.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const core = require('./core.js');
const VERSION = '0.5.0-alpha', WRAPPER = 'focus-forge-' + VERSION;
const names = [
  'index.html', 'app.js', 'style.css', 'core.js', 'project.js',
  'native-import.js', 'workflow-ui.js', 'native-states.js', 'native-characters.js', 'native-workspace.js', 'native-ui.js',
  'README.md', 'FAQ.html', 'LICENSE', 'TESTED.md', 'TESTED-0.3.0.md', 'TESTED-0.3.1.md', 'TESTED-0.4.0.md', 'TESTED-0.5.0.md', 'COVERAGE.md', 'STATE-FORMAT.md', 'CHARACTER-FORMAT.md',
  'SCHEMA.md', 'PROJECT-FORMAT.md', 'IMPORT-FORMAT.md', 'native-evidence.md',
  'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md',
  'test-core.cjs', 'test-project.cjs', 'test-project-v3.cjs', 'test-native-import.cjs',
  'test-browser.cjs', 'test-workflows.cjs', 'test-country.cjs', 'test-country-browser.cjs', 'test-state.cjs', 'test-state-browser.cjs', 'test-characters.cjs', 'test-characters-browser.cjs',
  'test-fixtures/state-legacy-v031.json', 'test-fixtures/characters-legacy-v040.json',
  'package.cjs', 'verify-release.cjs',
  'Open-Focus-Forge.cmd', '.gitignore', '.gitattributes', '.github/workflows/test.yml',
  'examples/civic-demo.focus-forge.json', 'examples/country-workspace.focus-forge.json', 'examples/state-workspace.focus-forge.json', 'examples/character-workspace.focus-forge.json',
  'examples/import-hand-authored.focus.txt', 'examples/import-hand-authored-ideas.txt',
  'examples/import-l_english.yml', 'examples/import-l_simp_chinese.yml'
];
const sourceRoot = fs.realpathSync(__dirname), files = {}, hashes = {};
for (const name of names) {
  const file = path.join(sourceRoot, name), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Not a regular source file: ' + name);
  const resolved = fs.realpathSync(file), relative = path.relative(sourceRoot, resolved);
  if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw Error('Source escapes root: ' + name);
  const content = fs.readFileSync(file);
  files[WRAPPER + '/' + name] = content;
  hashes[name] = crypto.createHash('sha256').update(content).digest('hex');
}
const manifest = {
  name: 'focus-forge', version: VERSION, schemaVersion: 2, projectDocumentVersion: 3,
  engineVerified: false, generatedAt: new Date().toISOString(),
  warning: 'Offline tool tests and static compilation are not a game-engine verification certificate. SHA-256 checksums are not signatures.',
  sha256: hashes
};
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
files[WRAPPER + '/release-manifest.json'] = manifestText;
const zip = core.zipStore(files);
const out = path.resolve(process.env.FOCUS_FORGE_RELEASE_OUT || path.join(__dirname, 'dist'));
fs.mkdirSync(out, { recursive: true });
const target = path.join(out, WRAPPER + '.zip'), manifestTarget = path.join(out, WRAPPER + '.manifest.json');
for (const existing of [target, manifestTarget]) if (fs.existsSync(existing)) throw Error('Refusing to overwrite an existing release: ' + existing);
fs.writeFileSync(manifestTarget, manifestText, { flag: 'wx' });
fs.writeFileSync(target, zip, { flag: 'wx' });
console.log(JSON.stringify({ status: 'BUILT', engineVerified: false, path: target, manifest: manifestTarget, files: names.length, sha256: crypto.createHash('sha256').update(zip).digest('hex') }));
