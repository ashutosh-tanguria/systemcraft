# Phase 02: DSA arena
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Implement bounded DSL and five original playable missions from curriculum (BFS, Dijkstra, binary search, heap, knapsack). Add editor, test fixtures, hints, trace playback, progress and challenge reset. Teach exact limits; no fake Python/C++ support. Implement independent reference solvers.

## Acceptance gate
Correct and incorrect submissions tested for every mission; loop limits; deterministic replay; user can complete BFS and see progress persist.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
