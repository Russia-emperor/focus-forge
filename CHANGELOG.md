# Changelog

## 0.2.0-alpha — independently verified release candidate

- Introduces a separate project wrapper format version 2 with explicit lineage and stable entity identities; the compiler's core schema remains version 1.
- Adds explicit-base, fail-closed three-way merge and a preview/resolve flow; no automatic common ancestor is guessed.
- Adds finite, read-only native file import preview. Unsupported syntax is reported with locations and blocks replacement.
- Adds legacy v1 import/recovery migration without inferring identity ancestry from matching IDs.
- Adds independently tested modules, project/import format notes, repository security/contribution guidance, and CI static/core checks.
- Game-engine verification remains false until a real isolated game test is performed.

## 0.1.0-alpha

- Initial offline single-country/single-tree editor, structured finite compiler, local recovery, project JSON, notes, and static MOD ZIP export.
- Core and browser test results are recorded in the original alpha package's `TESTED.md`.
