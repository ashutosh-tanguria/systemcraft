# Phase 06: Spatial calls and study rooms
Read AGENTS.md, STATUS.md (if present), relevant specs and existing implementation. Do not regress completed features.

## Implementation
Implement consent-based WebRTC signaling, distance attenuation for authorized nearby peers, push-to-talk/mute, private voice/video and screen-share with explicit controls, track cleanup. Yjs editor and whiteboard with scoped permissions; mock interview room, spectator permissions.

## Acceptance gate
Q07 passes in automated portions; actual two-device test if available, otherwise list manual steps; cross-room isolation and track cleanup verified; TURN limitation documented.

## Workflow
Inspect current code and dependencies; list a short plan; implement a working slice; add unit/integration/browser tests appropriate to the phase; run real commands and fix failures. Record changed files, exact commands, exit status, measurements, unresolved issues and next phase in STATUS.md. Mark unavailable tools or devices explicitly. Avoid unnecessary dependency changes and broad refactors. If ChatGPT has file tools, produce a source ZIP (exclude secrets, dependencies and caches). If Codex is operating in the repo, leave changes in place and checkpoint locally only if configured. Do not deploy or push. Stop rather than bypass a security gate.
