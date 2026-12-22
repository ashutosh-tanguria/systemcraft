# Phase 08: Engineering districts
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Ship meaningful DB lab with disposable datasets, OS scheduler and memory experiment, network routing/retry simulation, local AI classifier/retrieval experiments. Integrate with missions, glossary and progress. Keep complexity appropriate for low-end hardware.

## Acceptance gate
At least one complete tested experiment per district; no dead buttons; known model simplifications documented; previous campaign still works.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
