# Contributing to Focus Forge

Thanks for helping improve Focus Forge. It is a dependency-free, offline-first editor for Hearts of Iron IV focus-tree patches; changes must keep the supported native subset explicit and fail closed.

## Before proposing a change

- Open an issue describing the problem, supported game syntax, expected behavior, and how it will be tested.
- Keep original game assets and third-party MODs out of commits. Use small, self-authored fixtures instead.
- Do not add network access, telemetry, dynamic code evaluation, raw script execution, or implicit installation.
- Keep `core.js` schema version 1 unless the change includes an explicit migration and compatibility tests. Wrapper project format version 2 is separate from that core schema.
- Unknown native statements must produce a located rejection; never silently discard them.

## Local checks

Use Node.js 22 or newer. No npm install is needed.

```sh
node --check core.js
node --check app.js
node --check project.js
node --check native-import.js
node test-core.cjs
node test-project.cjs
node test-native-import.cjs
```

The real-browser suite (`node test-browser.cjs`) needs Chromium/Edge with CDP. See `README.md` for the isolated, owned-browser setup. The game engine suite is not run by this project and must never be represented as passed.

## Pull request checklist

- [ ] Add a regression test for the requested behavior and negative cases.
- [ ] Test input immutability, bounded parsing, and rejection behavior where relevant.
- [ ] Update `README.md`, `TESTED.md`, schema/import docs, and `CHANGELOG.md` as needed.
- [ ] Verify no personal project, credentials, game files, third-party images/audio, browser profile, or test download entered the diff.
- [ ] State clearly whether a claim is static-only, browser-tested, or game-engine-tested.
