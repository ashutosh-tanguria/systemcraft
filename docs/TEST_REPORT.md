# Test report

See [STATUS.md](../STATUS.md) for the reproducible commands and outcomes and [PERFORMANCE.md](PERFORMANCE.md) for the headed Chromium measurement.

Browser captures from the production preview:

- [Title screen](evidence/copperwake-title.png)
- [Powered harbor](evidence/copperwake-beacon.png)
- [Narrow 2D title screen](evidence/copperwake-mobile-2d.png)

The Chromium and Firefox matrix covers the complete 2D field order, camera-independent movement and collision, place/remove/undo, save/reload, preferences, rover success and failure, backup validation/restore, and revision conflicts across tabs. Chromium adds a 3D smoke. A separate headed Chromium run covers the full 3D journey and right-click removal.

The first software-rendered run exposed frame-dependent movement. Fixed-step movement resolved it. Software rendering still ran at roughly 4 FPS at 1280×720 in that run, so the regular CI smoke uses an 800×530 viewport and the full hardware run measures 1280×720.

## Phase 03

The network suite checks deterministic replay, exact serial latency, nearest-rank percentiles, request conservation, queue limits, workflows, migration, blueprint validation and physical Axle movement. All ten engineering contracts have passing layouts and empty-layout controls at three seeds. Browser journeys cover construction from an empty yard, a physical commissioning trial, cache tuning, a primary outage with reads served from the backup, and recovery. See [build status](../STATUS.md) for executed commands and [reviewed captures](evidence/phase-03/) for the headed run.
