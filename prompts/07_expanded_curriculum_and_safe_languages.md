# Phase 07: Expanded curriculum and safe languages
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Expand DSA topics using curriculum template and original authored challenges. Add isolated local Python/JS only after threat model and boundary tests; C++ judge optional and gated. Add pair coding and private races; label client scores untrusted.

## Acceptance gate
Every released challenge has oracle and tests; Q04/Q08 pass for enabled runtimes; no unsupported language or secure leaderboard claims.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
