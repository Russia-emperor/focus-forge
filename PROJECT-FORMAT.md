# Focus Forge project documents (format v2)

`project.js` is the persistence and merge layer for the standalone Focus Forge editor. It does not change the compiler's core `schemaVersion: 1` project shape and it does not claim HOI4 engine verification.

## Wrapper shape

A saved v2 document has exactly these top-level fields:

```json
{
  "format": "focus-forge-document",
  "formatVersion": 2,
  "lineage": { "id": "ff_lineage_…", "root": "ff_root_…" },
  "revision": "ff_rev_<nonce>_<sha256>",
  "ancestors": [
    { "lineageId": "…", "revision": "ff_rev_…", "fingerprint": "ff_rev_…" }
  ],
  "identities": {
    "trees": [{ "uid": "ff_tree_…", "id": "tree_id" }],
    "focuses": [{ "uid": "ff_focus_…", "id": "focus_id", "treeUid": "ff_tree_…" }],
    "ideas": [{ "uid": "ff_idea_…", "id": "idea_id" }],
    "templates": [{ "uid": "ff_template_…", "id": "template_id" }]
  },
  "project": { "schemaVersion": 1, "id": "…", "name": "…", "tag": "GER", "notes": "…", "trees": [], "ideas": [], "templates": [] }
}
```

The `project` field is the exact core schema-1 project. The wrapper currently supports one country tree. Stable UIDs identify entities across edits; engine IDs remain editable IDs. Focus, idea, and template references are resolved by stable UID during merge and rewritten to the resulting engine IDs afterward.

`revision` contains a canonical JSON SHA-256 fingerprint of `lineage`, `project`, `identities`, and `ancestors`, plus an opaque per-process nonce. This detects accidental edits and stale/corrupt files. It is **not** a digital signature: an adversary who controls the whole offline document and can recompute SHA-256 can forge provenance. Use an external trusted manifest/signature when hostile provenance matters.

## APIs

```js
const F = require('./project.js');
const saved = F.newDocument(coreProject);
const loaded = F.importDocument(jsonValue);
const next = F.reconcileDocument(saved, changedCoreProject, {
  renames: [{ kind: 'focus', from: 'old_id', to: 'new_id' }]
});
const plan = F.planMerge(base, localBranch, incomingBranch);
const merged = F.applyMerge(plan, choices);
```

- `newDocument(project)` validates the core shape and creates a new lineage and stable identities.
- `importDocument(value)` accepts a v2 wrapper or a raw core schema-1 project. A raw v1 project receives a **new** lineage; matching IDs do not imply shared history.
- `reconcileDocument(previous, project, {renames})` carries identities from `previous`. Renames require an explicit hint, by `from` or `fromUid`; without it, delete/recreate receives a new UID. References are rewritten for focus, idea, and template IDs. A document keeps a rolling window of the most recent 512 ancestor headers so ordinary long-running editing remains possible; bases older than that retained window are deliberately rejected as stale.
- `planMerge(base, local, incoming)` requires all three documents to have the same lineage (`id` and `root`) and requires the supplied base to be the current revision or an ancestor of **both** branches. It never mutates callers. The returned plan is deeply frozen and must be passed back unchanged.
- `applyMerge(plan, choices)` requires one `local` or `incoming` choice for every reported conflict. Unknown choices, unresolved conflicts, copied plans, and modified plans are rejected.

## Merge rules

Scalar fields merge automatically when only one side changed. If both sides changed a scalar differently, a conflict is emitted. Arrays are atomic merge units; both-sided array edits require an explicit choice. Entity list order is also explicit when both branches reorder. Delete/modify, same-UID additions, and independent additions that collide on one engine ID are explicit conflicts. The merged result is always revalidated by the core semantic validator before being returned.

Conflict IDs are stable within one plan and have the form `kind|uid|path`, for example `focus|ff_focus_…|description`, `project|project|name`, or `focus|__order|$order`. The conflict object includes base/local/incoming snapshots for the UI.

## Safe limits and failure behavior

Input is copied through a bounded JSON-only walker: accessors/getters, prototypes, `__proto__`/`constructor`/`prototype` keys, sparse arrays, non-finite numbers, oversized text, excessive depth, and oversized object budgets fail closed. Draft projects with semantic graph errors may be saved for repair, but only semantically valid branches may be merged. No merge operation performs file, network, game, launcher, or player-profile I/O.

A v2 document is a saved project document, not a deployable MOD. Use the compiler/export path only after inspecting generated files and its explicit `engineVerified: false` boundary.
