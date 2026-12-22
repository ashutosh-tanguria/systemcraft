# Phase 03: System simulation
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Implement deterministic discrete-event engine with clients, load balancer, compute, database, cache, queue and workers; graph editor, validation, worker metrics, run/pause/step/reset and seeded failures. Start with serial fixtures then multi-node topology.

## Acceptance gate
Q03 passes, build and repair overloaded API mission through UI, observed metrics match fixtures, export/import scenario and replay.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
