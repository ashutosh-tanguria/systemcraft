# Phase 05: Private multiplayer
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Add authoritative Colyseus server and protocol versioning. Private codes, max 4 initial players, input validation, interpolation, build permissions, text chat, host kick, reconnect and room cleanup. Keep solo independent.

## Acceptance gate
Q06 passes with two independent browser contexts; unauthorized edits, invalid messages and room isolation tested; actual LAN run instructions.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
