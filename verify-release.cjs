'use strict';
// Independent STORE ZIP reader: does not import the compiler or ZIP writer.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const VERSION = '0.5.0-alpha', PREFIX = 'focus-forge-' + VERSION + '/';
// Deliberately explicit: adding a release file requires reviewing both allowlists.
const ALLOWED = [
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
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ crc >>> 1 : crc >>> 1; } return (crc ^ 0xffffffff) >>> 0; }
function decode(bytes) { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
function readStoreZip(bytes) {
  assert.ok(bytes.length >= 22 && bytes.length <= 8 * 1024 * 1024, 'Unexpected release ZIP size');
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50, 'Missing EOCD or unexpected trailing bytes');
  assert.equal(bytes.readUInt16LE(end + 4), 0); assert.equal(bytes.readUInt16LE(end + 6), 0);
  const count = bytes.readUInt16LE(end + 10), centralSize = bytes.readUInt32LE(end + 12), centralStart = bytes.readUInt32LE(end + 16);
  assert.equal(bytes.readUInt16LE(end + 8), count); assert.equal(bytes.readUInt16LE(end + 20), 0);
  assert.equal(centralStart + centralSize, end); assert.equal(count, ALLOWED.length + 1);
  const files = new Map(), seen = new Set(); let cursor = centralStart, localCursor = 0;
  for (let index = 0; index < count; index++) {
    assert.equal(bytes.readUInt32LE(cursor), 0x02014b50, 'Invalid central header');
    const flags = bytes.readUInt16LE(cursor + 8), method = bytes.readUInt16LE(cursor + 10), crc = bytes.readUInt32LE(cursor + 16), packed = bytes.readUInt32LE(cursor + 20), size = bytes.readUInt32LE(cursor + 24), nl = bytes.readUInt16LE(cursor + 28), xl = bytes.readUInt16LE(cursor + 30), cl = bytes.readUInt16LE(cursor + 32), offset = bytes.readUInt32LE(cursor + 42);
    assert.equal(flags, 0x800, 'Release must use UTF8, no encryption/data descriptor'); assert.equal(method, 0); assert.equal(packed, size); assert.equal(xl, 0); assert.equal(cl, 0); assert.equal(bytes.readUInt16LE(cursor + 34), 0); assert.equal(bytes.readUInt32LE(cursor + 38), 0, 'Unexpected file attributes');
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nl), name = decode(nameBytes);
    assert.ok(name.startsWith(PREFIX), 'Unexpected wrapper'); const relative = name.slice(PREFIX.length);
    assert.ok(ALLOWED.includes(relative) || relative === 'release-manifest.json', 'File outside allowlist: ' + relative);
    assert.ok(!seen.has(name.toLowerCase()), 'Duplicate path'); seen.add(name.toLowerCase());
    assert.equal(offset, localCursor, 'Unexpected local gap/overlap'); assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
    assert.equal(bytes.readUInt16LE(offset + 6), flags); assert.equal(bytes.readUInt16LE(offset + 8), method); assert.equal(bytes.readUInt32LE(offset + 14), crc); assert.equal(bytes.readUInt32LE(offset + 18), size); assert.equal(bytes.readUInt32LE(offset + 22), size);
    assert.equal(bytes.readUInt16LE(offset + 26), nl); assert.equal(bytes.readUInt16LE(offset + 28), 0);
    assert.ok(bytes.subarray(offset + 30, offset + 30 + nl).equals(nameBytes));
    const start = offset + 30 + nl, finish = start + size; assert.ok(finish <= centralStart);
    const content = bytes.subarray(start, finish); assert.equal(crc32(content), crc, 'CRC mismatch: ' + name); decode(content);
    files.set(relative, content); localCursor = finish; cursor += 46 + nl;
  }
  assert.equal(cursor, end); assert.equal(localCursor, centralStart);
  assert.deepEqual([...files.keys()].sort(), [...ALLOWED, 'release-manifest.json'].sort()); return files;
}
function verify(zipPath, sourceRoot, extractRoot) {
  const bytes = fs.readFileSync(zipPath), files = readStoreZip(bytes), manifest = JSON.parse(decode(files.get('release-manifest.json')));
  assert.equal(manifest.name, 'focus-forge'); assert.equal(manifest.version, VERSION); assert.equal(manifest.schemaVersion, 2); assert.equal(manifest.projectDocumentVersion, 3); assert.equal(manifest.engineVerified, false);
  assert.deepEqual(Object.keys(manifest.sha256).sort(), [...ALLOWED].sort());
  for (const name of ALLOWED) {
    assert.equal(hash(files.get(name)), manifest.sha256[name], 'Manifest mismatch: ' + name);
    if (sourceRoot) { const actual = path.join(sourceRoot, ...name.split('/')); assert.ok(fs.lstatSync(actual).isFile() && !fs.lstatSync(actual).isSymbolicLink()); assert.ok(fs.readFileSync(actual).equals(files.get(name)), 'Source mismatch: ' + name); }
  }
  if (extractRoot) {
    assert.ok(!fs.existsSync(extractRoot), 'Refusing to reuse extraction directory'); fs.mkdirSync(extractRoot, { recursive: true });
    for (const [name, content] of files) { const target = path.join(extractRoot, PREFIX, ...name.split('/')); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, content, { flag: 'wx' }); }
  }
  return { status: 'PASS', version: VERSION, engineVerified: false, allowlistedSources: ALLOWED.length, zipEntries: files.size, bytes: bytes.length, sha256: hash(bytes), manifestSha256: hash(files.get('release-manifest.json')), checks: ['exact allowlist', 'local and central headers', 'no extra bytes or paths', 'UTF8', 'STORE', 'CRC32', 'per-file SHA256', ...(sourceRoot ? ['original source bytes'] : [])] };
}
if (require.main === module) {
  const args = process.argv.slice(2), zip = args.shift(); if (!zip) throw Error('Usage: node verify-release.cjs RELEASE.zip [--source ROOT] [--extract NEW_DIRECTORY]');
  let source, extract; while (args.length) { const flag = args.shift(), value = args.shift(); assert.ok(value, 'Missing option value'); if (flag === '--source') source = path.resolve(value); else if (flag === '--extract') extract = path.resolve(value); else throw Error('Unknown option: ' + flag); }
  console.log(JSON.stringify(verify(path.resolve(zip), source, extract), null, 2));
}
module.exports = { verify, readStoreZip };
