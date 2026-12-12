# Focus Forge project documents (format v3)

[project.js](project.js) is the persistence and merge layer for the standalone editor. Current saved documents use `formatVersion: 3` around a core `schemaVersion: 2` project. Legacy wrapper v2/schema 1 documents and raw core schema 1/2 projects remain importable under the migration rules below. The document is not an installable MOD or a game-engine verification certificate.

## Wrapper shape

A saved v3 document has exactly these top-level fields:

```json
{
  "format": "focus-forge-document",
  "formatVersion": 3,
  "lineage": { "id": "ff_lineage_…", "root": "ff_root_…" },
  "revision": "ff_rev_<nonce>_<sha256>",
  "ancestors": [
    { "lineageId": "…", "revision": "ff_rev_…", "fingerprint": "ff_rev_…" }
  ],
  "identities": {
    "trees": [{ "uid": "ff_tree_…", "id": "tree_id" }],
    "focuses": [{ "uid": "ff_focus_…", "id": "focus_id", "treeUid": "ff_tree_…" }],
    "ideas": [{ "uid": "ff_idea_…", "id": "idea_id" }],
    "templates": [{ "uid": "ff_template_…", "id": "template_id" }],
    "nativeFiles": [{ "uid": "ff_nativeFile_…", "id": "native_file_1" }]
  },
  "project": {
    "schemaVersion": 2,
    "id": "example", "name": "Example", "tag": "GER", "notes": "",
    "trees": [{ "id": "tree_id", "name": "Example", "nodes": [] }],
    "ideas": [], "templates": [],
    "nativeFiles": [{ "id": "native_file_1", "path": "history/countries/AAA - Example.txt", "content": "# Original sample\n" }]
  }
}
```

The example abbreviates opaque identity tokens with ellipses; use the API to create real documents. The structured core still holds one target country tree. `nativeFiles` can contain multiple countries and other supported native text paths. Every native record is exactly `{id,path,content}`; source text is authoritative and AST edits preserve unselected source spans. The wrapper stores file identity separately from its editable path, so a path rename does not create a new file identity.

`revision` includes a canonical JSON SHA-256 fingerprint of `lineage`, `project`, `identities`, and `ancestors`, plus an opaque nonce. It detects accidental edits and stale/corrupt files. It is **not** a signature or proof of hostile provenance: someone who can replace the whole offline document and recompute its hash can forge its history.

## APIs

```js
const core = require('./core.js');
const F = require('./project.js');
const saved = F.newDocument(core.createProject());
const loaded = F.importDocument(jsonValue);
const next = F.reconcileDocument(saved, changedCoreProject, {
  renames: [{ kind: 'focus', from: 'old_id', to: 'new_id' }]
});
const plan = F.planMerge(base, localBranch, incomingBranch);
const merged = F.applyMerge(plan, choices);
```

In the browser load [native-states.js](native-states.js), [native-characters.js](native-characters.js), [native-workspace.js](native-workspace.js), [core.js](core.js), and then [project.js](project.js).

- `newDocument(project)` validates the supported core shape, migrates it to schema 2 if needed, and creates a new lineage and stable identities.
- `importDocument(value)` accepts wrapper v3, legacy wrapper v2, or raw core schema 1/2. Raw core projects always receive a **new** lineage; matching text IDs do not imply shared history.
- `reconcileDocument(previous, project, {renames})` carries identities forward. Supported kinds are `tree`, `focus`, `idea`, `template`, and `nativeFile`. An ID rename needs an explicit `from` or `fromUid` hint and `to`; otherwise deletion and recreation get a new UID. Keeping a native file's `id` while editing only its `path` or `content` retains its UID automatically.
- Focus, idea, and structured template ID references are rewritten through stable identities during merge. Native text references are not globally guessed or rewritten by the document layer. The OOB UI separately handles its explicitly scoped template rename.
- A document keeps a rolling window of the most recent **512 ancestor headers**. Editing continues after the window rolls; a base outside the retained window cannot be used for a later merge.
- `planMerge(base, local, incoming)` requires one lineage (`id` and `root`) and a supplied base that is the current revision or retained ancestor of **both** branches. It does not mutate callers. The returned plan is deeply frozen and must be passed back unchanged.
- `applyMerge(plan, choices)` requires one `local` or `incoming` choice for every conflict. Unknown choices, unresolved conflicts, copied/modified plans, and semantically invalid output are rejected. The UI also refuses a plan whose local revision has changed since preview.

## Legacy migration

A legacy v2 wrapper must contain the exact schema 1 core and the four original identity arrays. Its revision fingerprint and ancestry are checked **before** adding fields or changing versions. A valid migration then:

1. Adds `nativeFiles: []` to core and identities, and writes wrapper v3/schema 2.
2. Preserves the original lineage and every old UID.
3. Appends the original v2 head as an ancestor, respecting the rolling limit.
4. Uses a deterministic migration revision of the form `ff_rev_migrate3_<sha256(oldRevision)>_<newFingerprint>`.

Repeatedly importing the same valid v2 wrapper produces the same migrated revision. The merge layer recognizes that migration head when an old branch retained the original base head, allowing genuine old/new mixed branches to keep their common base. It does not infer history from matching object IDs or grant ancestry to independently imported raw JSON. Subsequent schema 2 edits use their actual revisions. Unknown fields, unsupported versions, tampered old fingerprints, and malformed identities fail before migration.

The core compiler still accepts exact schema 1 to verify historical embedded native packages. A native package embeds core JSON, not wrapper UID/ancestry; reimporting it creates a new lineage. Preserve the saved wrapper v3 file when continuing a mergeable branch.

## 0.3.1 native text compatibility

The country-number form correction keeps core schema 2 and wrapper format 3. Forms read/update `set_research_slots`, `set_stability`, `set_war_support`, and `set_political_power`; `capital` is unchanged. Existing source identifiers `research_slots/stability/war_support/political_power` are preserved with `native_opaque` warnings, not silently treated as canonical setters.

Loading, saving or exporting an old document does not rename/delete those source identifiers or regenerate native file IDs, UIDs or paths. The creator must inspect the correct execution scope and explicitly repair intended commands through AST/full-source editing. Such an edit changes normal native `content`, creates a regular reconciled revision and follows the same whole-file conflict rules. Do not manually edit wrapper JSON or hashes to disguise a changed source as its old revision. The unchanged [0.3.0 evidence](TESTED-0.3.0.md) does not validate this correction; see [0.3.1 evidence](TESTED-0.3.1.md) for the current verification state.

## 0.4 state and territory compatibility

State forms edit the existing authoritative `nativeFiles[].content`. Core schema 2, wrapper format 3, file IDs, stable UIDs, paths and whole-file merge rules remain unchanged. State IDs and province lists are read-only in the forms. Saving/reopening does not rebuild native source from a reduced model; unknown source, comments, BOM and untouched line endings remain intact.

New native state packages carry `focus-forge-state-workspace.json`, an exact compiler-profile sidecar rather than a wrapper field. Historical unmarked packages first match the historical serializer byte-for-byte, then undergo current state validation. Newly diagnosed errors remain repairable draft content and block current compile/merge. Native-package import still creates a new lineage; open the saved wrapper document to continue original branches. See [STATE-FORMAT](STATE-FORMAT.md) and [0.4 evidence](TESTED-0.4.0.md).

## 0.5 character compatibility

Character forms keep core schema 2, wrapper 3, native file IDs/UIDs, paths and whole-file merges. Character IDs keep their exact Unicode spelling; loading never normalizes composed/decomposed names or rewrites references. Person roots, repeated instances and roles are selected by explicit AST indices. Shared advisor tokens retain all candidates; conditions are not evaluated.

Current character packages add `focus-forge-character-workspace.json`. Package verification chooses current, state-only 0.4, or earlier serialization by exact sidecars, checks every expected byte and refuses missing/extra/changed files, then revalidates historical source using current rules. New semantic errors stay intact in repairable JSON drafts and block current compilation/merge. Sidecars do not change wrapper identities. See [CHARACTER-FORMAT](CHARACTER-FORMAT.md) and [0.5 evidence](TESTED-0.5.0.md).

## Merge rules

Scalar fields merge automatically when only one side changed. Different changes on both sides conflict. Arrays are atomic merge units; both-sided edits require a choice. Entity order, delete/modify, same-UID additions, and independent entities colliding on an engine ID are explicit conflicts.

For native files, `id`, `path`, and `content` are separate fields. `content` is an **entire text string**, including comments and line endings; two different text edits produce a whole-file conflict, even when a line-based merge might appear possible. A path edit on one branch and a text edit on the other can merge without inventing a new identity. Different stable files that converge on the same case-insensitive native path produce an explicit path-collision conflict; the user must choose which file survives. Nothing is silently discarded to satisfy path validation.

Conflict IDs are stable within one plan and use `kind|uid|path`, such as `nativeFile|ff_nativeFile_…|content`, `project|project|name`, or `focus|__order|$order`. Collision conflicts carry their own collision path and the competing candidates. The merged result is revalidated before returning it; choosing conflicts cannot override syntax, path, reference, or core semantic errors.

## Safe limits and failure behavior

A bounded JSON-only walker rejects getters/accessors, unsafe keys/prototypes, sparse arrays, non-finite numbers, excessive nesting, and oversized objects/text. Native file content has a separate UTF-8 budget: **1024 files, 4 MiB each, 16 MiB total**. Ordinary metadata retains its smaller limits. Browser project-file opening allows at most 128 MiB for JSON escaping and wrapper overhead; this is not a larger source-text allowance. Detailed core and path limits are in [SCHEMA.md](SCHEMA.md).

Structurally valid drafts with native syntax/finite semantic errors or graph errors may be saved for repair. Unsafe shapes and paths are rejected; only semantically valid branches may be merged or compiled. The document layer performs no file, network, game, launcher, or player-profile I/O. Browser recovery is quota dependent and is not a backup; download the wrapper JSON for persistent work. All export evidence remains `engineVerified: false`.
