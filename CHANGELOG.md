# Changelog

## 0.5.0-alpha — character roles and country appointments

- Adds source-span forms for person/instance names, four portrait references, five role kinds, traits, role addition/removal, new characters and five country-history appointment commands. Repeated branches/roles are independent AST selections; unknown conditions stay opaque.
- Preserves exact Unicode character IDs and finite decimal advisor-cost spellings; shared advisor tokens retain every person/role/instance candidate with warnings. Comma/variable traits stay untouched and block guessed list edits.
- Keeps core schema 2, wrapper 3 and native-file UIDs. Current character-profile packages and exact historical state/earlier packages have distinct serializers; all files are compared before current draft revalidation.
- Adds wholly original character examples, a portable actual 0.4 serializer fixture and dedicated module/browser round-trip tests. Current evidence is in [TESTED-0.5.0.md](TESTED-0.5.0.md); static/browser checks do not imply engine verification or publication.

## 0.4.0-alpha — state and territory source editing

- Adds source-preserving state forms for five root properties, six resources, owner/controller, individual core/claim commands, eleven state-level and four province-level building types. State IDs and province lists remain read-only; dates and conditions are explicit scopes rather than computed effective ownership.
- Adds state ID/province collision checks, assignment and shape validation, calendar checks, building-scope checks, reference-limit warnings, and opaque handling for unknown/TAG blocks. Unknown source, comments, BOM and CRLF remain intact.
- Keeps schema 2, wrapper format 3, stable native-file UIDs and whole-file merge. New state packages carry a versioned `focus-forge-state-workspace.json` sidecar; historical unmarked packages are byte-checked with the legacy serializer and then revalidated under current rules.
- Adds original state fixtures, portable historical-compatibility evidence, 24 state unit checks and 47 state-browser checks. `engineVerified=false`; publication and engine verification remain separate gates.

## 0.3.1-alpha — correct country-history setters

- Corrects country-number forms and finite checks to use `set_research_slots`, `set_stability`, `set_war_support`, and `set_political_power`; `capital` stays unchanged. These are country-history setters, separate from focus increase effects and trigger conditions.
- Reads and updates only the canonical setters in the forms. Existing `research_slots/stability/war_support/political_power` source text remains unchanged and is reported as `native_opaque`; opening an old file does not rename or delete unknown identifiers. Creators must explicitly inspect and repair intended country-history commands in AST/full-source editing.
- Keeps schema 2 / wrapper 3, native file IDs, stable UIDs, paths and whole-text merge rules. Explicit content edits create normal revisions; no implicit semantic migration is performed.
- Records the four setter symbols from official local effect documentation and the 0–1 stability/war-support convention from actual base-game history files. Documentation examples differ in scale; no game-engine verification is inferred.
- Adds targeted regression coverage for the corrected native output and preserved old text. Current results and publication status must be checked against [0.3.1 evidence](TESTED-0.3.1.md); the unchanged [0.3.0 evidence](TESTED-0.3.0.md) is historical and does not prove this fix. `engineVerified=false`.

## 0.3.0-alpha — country and native text workspace

- Adds an offline Help / FAQ toolbar entry covering installation paths, descriptors, native scripts/localisation, saved JSON, dependencies and common round-trip questions. Help opens in a separate tab while the current project stays open.
- Adds schema 2 with exact `nativeFiles: [{id,path,content}]` and a source-preserving UTF-8 workspace, alongside the existing single-tree structured editor.
- Adds multi-country politics, diplomacy, initial land OOB templates/deployed divisions, and initial technology level forms; other accepted native text uses AST/full-source editing. All game content is not yet covered by semantic forms.
- Adds wrapper format 3 with stable native file UIDs, verified deterministic v2 migration, 512-head rolling ancestry, atomic whole-text content merge and explicit native path collision handling. Legacy schema 1 compiler output remains supported for old-package verification.
- Preserves accepted unknown fields, repeated blocks, comments, BOM and CRLF; source-span edits and descriptor path updates retain adjacent content and dependencies. Default strict import remains closed; workspace import is explicit. Mixed structured/native packages must be fully imported rather than partially extracting their source files.
- Exports native files at original paths, with complete baseline and external dependency warnings. A native-only project does not emit a replacement generated focus tree. OOB template renames synchronize scoped deployed references and reject shadowing ambiguity.
- Adds self-authored country fixtures and new module/browser round-trip suites. Actual results and source hashes are recorded separately in [0.3 test evidence](TESTED-0.3.0.md); old [test records](TESTED.md) remain historical. No passing count or publication state is implied by this change list.
- Source budgets remain 1024 files / 4 MiB each / 16 MiB total UTF-8, with separate larger package and JSON receiving limits. No direct ZIP input, binary asset editing, natural-language compilation, arbitrary full-MOD promise or game-engine verification. `engineVerified=false`.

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
