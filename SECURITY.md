# Security policy

Focus Forge is a static, offline-first browser application. It does not intentionally make network requests, run arbitrary game script, install mods, inspect saves, or read the game directory.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository when available. If it is unavailable, contact the repository owner privately through GitHub. Do not publish an exploit or include private project files, access tokens, passwords, recovery codes, or game assets in an issue.

Include the affected file/version, browser/OS, a minimal self-authored reproduction, impact, and whether the issue requires a crafted project or native text input. Do not test against another person's project or game installation.

## Security boundaries

- Project and native imports are untrusted input. They must be size-bounded, schema checked, and rendered with DOM text APIs; never use `eval`, `innerHTML` with imported data, or dynamic script execution.
- Native import intentionally supports a finite grammar. Unknown constructs must be rejected with file/line context rather than dropped.
- Three-way merge requires an explicit common base and one lineage. Conflicts must remain visible until resolved; invalid output must not be committed.
- Automatic browser recovery is not a backup. Important work should be saved as a local JSON file.
- Static and browser tests do not prove that generated content works in the game engine.
