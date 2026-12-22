# Phase 04: Offline campaign release
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Integrate 6 infrastructure missions and 5 DSA missions into coherent progression. Add tutorial, creative sandbox, map, save manager, accessibility, onboarding, audio and offline cache. Polish visual consistency and failure feedback; no placeholder districts masquerading as ready.

## Acceptance gate
Q01–Q05 and Q09 applicable pass; offline reload and end-to-end mission journeys verified; package offline source release.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
