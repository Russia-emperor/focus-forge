# Security policy

Focus Forge is a static, offline-first browser application. It does not intentionally make network requests, run arbitrary game script, install mods, inspect saves, or read the game directory.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository when available. If it is unavailable, contact the repository owner privately through GitHub. Do not publish an exploit or include private project files, access tokens, passwords, recovery codes, or game assets in an issue.

Include the affected file/version, browser/OS, a minimal self-authored reproduction, impact, and whether the issue requires a crafted project or native text input. Do not test against another person's project or game installation.

## Security boundaries

- Project and native imports are untrusted input. They must be size-bounded, schema checked, and rendered with DOM text APIs; never use `eval`, `innerHTML` with imported data, or dynamic script execution.
- Native import supports finite grammars. Default strict mode rejects constructs it cannot fully represent; explicit workspace mode preserves accepted unknown source text, comments, BOM and line endings. Unsupported grammar, unsafe paths and oversized inputs still reject with context. Never remove unknown content to manufacture a successful import.
- Source-span edits must not comment out, concatenate or erase neighboring statements. Repeated fields and ambiguous scopes need explicit selection. Descriptor path edits must preserve dependencies and adjacent unknown fields; generated/native path or definition collisions must reject or become visible merge conflicts.
- Source text is data for the editor, not executable JavaScript. Workspace grammar/finite checks do not validate every game command or external reference. Text export is deliberately limited; binary assets, direct ZIP input and arbitrary complete MOD compatibility are not supported.
- State forms edit explicit history/date/conditional scopes and keep state IDs and province lists read-only. A versioned state-profile sidecar is compared byte-for-byte with the complete package. Historical serialization only recognizes old packages; current errors remain repairable drafts and block compile/merge.
- Character forms use explicit person/instance/role and country-history scopes. Preserve exact Unicode identifiers, decimal cost spelling and all shared advisor candidates; do not infer mutually exclusive conditions. Opaque trait punctuation/variables stay in source and cannot be silently simplified by list forms. Current character and historical state/earlier package profiles still require exact complete-file verification.
- Three-way merge requires an explicit common base and one lineage. Conflicts must remain visible until resolved; invalid output must not be committed.
- Legacy wrapper v2 fingerprints must be checked before schema2/wrapper3 migration; preserve stable identities and genuine ancestry. Native content merges as a whole file; two different file identities may not silently occupy the same case-insensitive path.
- Automatic browser recovery is quota dependent and is not a backup. Save important work as wrapper JSON. Native source budgets (1024 files, 4 MiB each, 16 MiB UTF-8 total) remain independent of larger package/JSON receiving limits.
- Public releases use an explicit reviewed standalone allowlist, regular files and hashes. Exclude game/MOD data, Terra Dawn private builds, personal projects/notes, browser profiles and credentials; inspect before upload and read back uploaded attachments to verify hashes. Do not overwrite old release assets or old test results.
- Static and browser tests do not prove that generated content works in the game engine.
