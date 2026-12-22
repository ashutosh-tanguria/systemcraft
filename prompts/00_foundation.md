# Phase 00: Foundation
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Inspect environment; scaffold minimal workspace and lockfile; choose compatible versions; write ADRs for TS-first engine, offline storage, and execution isolation. Add lint/typecheck/test/build scripts, minimal browser page and CI.

## Acceptance gate
Fresh install, typecheck, unit test and production build succeed; README has exact commands; STATUS exists; no unnecessary server or paid API.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
