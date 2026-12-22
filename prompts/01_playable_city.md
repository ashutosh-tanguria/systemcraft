# Phase 01: Playable city
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Build original low-poly plaza and district entrances, avatar movement/camera, collisions, interaction prompts, build plot, snap grid, ghost preview, rotate/delete/undo, settings and local save. Add procedural assets, lighting, sound toggle and accessible 2D fallback. Use instancing and lazy-load heavy modules.

## Acceptance gate
Browser journey starts game, walks, places/removes buildings, saves/reloads. Screenshot actual world; test settings and collision; record frame metrics.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
