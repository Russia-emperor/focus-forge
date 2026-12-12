# Contributing to Focus Forge

Thanks for helping improve Focus Forge. It is a dependency-free, offline-first editor for structured Hearts of Iron IV focus patches and bounded native text workspaces. Contributions must state which fields have semantic forms, which are preserved as text, and which remain unsupported.

## Before proposing a change

- Open an issue describing the problem, supported game syntax, expected behavior, and how it will be tested.
- Keep original game assets and third-party MODs out of commits. Use small, self-authored fixtures instead.
- Do not add network access, telemetry, dynamic code evaluation, raw script execution, or implicit installation.
- Current core is schema 2 and saved wrapper is format 3. Any shape/semantic change needs explicit migration, stable identity and merge rules, plus old-format compatibility checks. Legacy wrapper 2 fingerprints must be checked before migration; retain schema 1 compiler compatibility for historical embedded-package verification.
- The state and character adapters are loaded before the workspace parser. State forms edit complete `history/states/*.txt` source files while keeping state IDs and province lists read-only; document external definitions, DLC conditions, and scope.
- Default strict import rejects unrepresentable native statements with locations. Explicit workspace import preserves accepted unknown source text and comments. Unsupported grammar, unsafe paths, or budgets must still reject; never discard unknown fields to claim success.
- Every newly editable feature must connect model, UI, validation, saved document/recovery, native compilation, native import, re-edit and export. Confirm real downloaded files and round trips with self-authored fixtures. A new button or note alone is not implemented game behavior.
- Country history/OOB/state/character exports are complete files at their original paths. Require a complete target baseline and document external definitions, encodings, dependencies, DLC conditions and scope. Preserve unselected source spans, and refuse ambiguous repeated fields or conflicting paths.
- Keep the standalone public package separate from Terra Dawn/private adapters. Publish only an explicit reviewed allowlist; exclude MOD data, game assets, personal projects/notes, browser profiles and credentials. Do not force-push, overwrite existing release assets, or rewrite historical test results. Inspect the package before upload and verify downloaded release assets against local hashes.

## Local checks

Use Node.js 22 or newer. No npm install is needed.

```sh
node --check native-states.js
node --check native-characters.js
node --check native-workspace.js
node --check core.js
node --check app.js
node --check project.js
node --check native-import.js
node --check workflow-ui.js
node --check native-ui.js
node test-core.cjs
node test-project.cjs
node test-project-v3.cjs
node test-native-import.cjs
node test-country.cjs
node test-state.cjs
node test-characters.cjs
node test-browser.cjs
node test-workflows.cjs
node test-country-browser.cjs
node test-state-browser.cjs
node test-characters-browser.cjs
```

The browser suites use an owned Chromium/Edge process with an isolated profile and CDP. They must verify actual JSON/ZIP downloads, CRC/content, unpacked import, re-edit/export and recovery. See [README](README.md), [current 0.5 evidence](TESTED-0.5.0.md) and the unchanged [historical record](TESTED.md). Historical passing counts do not establish a new feature. Game-engine verification requires separate real evidence and explicit authorization; otherwise keep `engineVerified=false` and do not launch the game, modify saves/settings, or change the player's test build.

## Pull request checklist

- [ ] Add a regression test for the requested behavior and negative cases.
- [ ] Test input immutability, bounded parsing, and rejection behavior where relevant.
- [ ] Update [README](README.md), [current test evidence](TESTED-0.5.0.md), schema/import docs, [coverage](COVERAGE.md), and [changelog](CHANGELOG.md); retain historical test results.
- [ ] Verify no personal project, credentials, game files, third-party images/audio, browser profile, or test download entered the diff.
- [ ] State clearly whether a claim is static-only, browser-tested, or game-engine-tested.
