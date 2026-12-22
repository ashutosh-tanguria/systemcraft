# Quality and release gates
Record actual commands, exit codes, test counts, environment and limitations in STATUS.md. Never invent benchmark numbers. Suggested targets, not guarantees: integrated-GPU 720p low preset median 45 FPS or better on small map; initial offline assets under 30 MB excluding optional runtime packs; 2 worker default; avoid long main-thread tasks; benchmark p50/p95 frame time, memory and draw calls. If target hardware unavailable, state that and report measured environment. No emulator required.
- Q01: fresh install and documented dev/build commands work; lockfile committed; strict typecheck/lint/unit tests pass.
- Q02: actual browser can move, build, connect, run, save, reload, complete mission; no uncaught console errors. Capture real screenshots if browser available.
- Q03: deterministic replay, event ordering, request conservation, failures/retries, percentile oracle, invalid graph rejection, bounded workloads.
- Q04: DSA reference solutions pass; wrong solutions fail; limits terminate loops; traces and hidden/visible test labels accurate; no unsupported language claims.
- Q05: offline reload after initial setup, save migration, corrupted input and quota handling; no remote dependencies in offline core.
- Q06: two independent browser contexts join, move, edit permissions, disconnect/rejoin; malformed messages and spam rejected; server authority tested.
- Q07: mic denied, mute, push-to-talk, leaving room stops tracks, cross-room signaling rejected, reconnect; real two-device/audio tests explicitly distinguished from mocks.
- Q08: code runner isolation tests for network, storage, host FS, runaway loops, output floods; public judge off if any boundary unverified.
- Q09: keyboard navigation, contrast, reduced motion, screen resize, settings persistence; 2D fallback; no dead UI controls.
- Q10: dependency/license review, no secrets, no generated artifacts in Git, source ZIP, runbook, screenshots, known issues, versioned release notes.
Test matrix: Chromium and Firefox desktop; mobile UI smoke only unless full mobile support implemented; network delay/loss, LAN and NAT separately; Linux low-memory target. Use unit tests for pure logic, integration tests for saves/protocol, Playwright for user journeys. Do not claim physical audio, mobile, or NAT validation without actual devices.
