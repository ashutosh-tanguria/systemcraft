# Phase 09: Hardening and release
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Run full matrix, optimize loading/frame time, validate migration, review licenses/security and accessibility. Add self-hosting instructions, deployment cost caveats, backup/recovery, moderation prerequisites. Optional Tauri build only if core passes and tooling available.

## Acceptance gate
Q01–Q10 reviewed with evidence and honest skips; public execution disabled unless reviewed; source ZIP, checksums, release notes, real screenshots and reproducible commands.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
