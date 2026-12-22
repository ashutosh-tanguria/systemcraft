# Build status

## Phase 04 · The Silent Network, release 0.5.0

The workspace has no Git metadata. The verified pre-edit checkpoint is `releases/SystemCraft-0.4.0-pre-phase-04.zip`. The original 0.4.0 ZIP also passed `unzip -tq`. Baseline lint, 48 unit tests and production build passed. The baseline Chromium/Firefox run passed 27 scenarios with nine configured skips.

### Acceptance and verification

| ID | Delivered |
| --- | --- |
| 04-A · Audit | Reviewed Phase 03 implementation, save evidence, integrated graphics timings and the 13 captures. Preserved the original source and releases. |
| 04-B · Survival | Three difficulty presets, health, nourishment, sprint energy, falls, camp and respawn, armor, three authored creature types and melee feedback. |
| 04-C · Exploration | Deterministic approach ramps and survey plots, discovered-site journal, original site logs, renewable alderberries, night behavior and bounded squalls. |
| 04-D · Production | Finite drills, directional belts, powered presses and cargo lockers. Verified blockage, finite buffers, conservation and reload of in-progress production data. |
| 04-E · Automation and Axle | Wired monitoring and configurable stock targets, plus supported Axle inspection and spillway repair via existing commands and FieldScript. Phase 03 circuits retain their original simulation and blueprint behavior. |
| 04-F · Campaign | Five playable chapters from shelter through restored communications, the Broken Warden with two side systems and line-of-sight cover, and five optional algorithm missions and six optional infrastructure commissions that contribute to repairs. |
| 04-G · Presentation and controls | Field journal and technology progress, procedural creature and equipment visuals, readable effects and keyboard controls, reduced motion and independent audio levels. |
| 04-H · Release | See the measured release checks below. |

### Save compatibility

The test fixture was created by the archived **0.4.0** engine. The migrated copy retains a placed plank, a powered and patched network, a commissioned First Request contract, the BFS rescue and inventory. A clear migrated world can install the coastal survey. A conflicting edit leaves the entire survey unapplied. Schema 2 retains its existing world keys plus adventure version 1. Creature positions and combat animation are transient. Health, camp, world changes, player inventory, factory stock, output configuration and chapter state persist. [Fixture provenance](docs/evidence/phase-04/)

### Build and browser checks

| Command | Observed result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Exit 0. 54 unit tests passed with two test workers. Production output was about 1 MiB. Vite retained the existing warning for the separately loaded ~546 kB Three.js chunk. |
| `npm run test:browser -- --workers=2 --output=/tmp/systemcraft-05-release-browser` | 33 passed and 12 configured skips. The single failure was a quota-override probe: Chromium accepted the update under the override. The deterministic test below replaced that probe. The completed expedition, offline reload of both entries and narrow keyboard journal passed on Chromium and Firefox. |
| `npm run test:browser -- tests/adventure.spec.ts --workers=2 -g 'aborted storage' --output=/tmp/systemcraft-05-storage-final` | Exit 0. Both browsers preserved the saved world, reported the injected transaction abort and exported the unsaved session. Across these runs, all 35 applicable default browser scenarios passed. Actual browser disk-quota exhaustion remains unmeasured. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/adventure.spec.ts tests/voxel.spec.ts --project=chromium --workers=1 -g 'headed downpour\|timed first' --output=/tmp/systemcraft-05-weather-onboarding` | Exit 0. Both passed. The automated route from a fresh world mined wood and copper, crafted planks and repaired Axle in 39.848 seconds. [Raw onboarding milestones](docs/evidence/phase-04/onboarding.json) |
| Headed Chromium feature and visual reruns | Seven distinct scenarios passed across runs: first-person movement, mining/build/reload, Creative and cave capture, the completed expedition, migration with offline reload, the squall and fresh onboarding. Early runs caught a signal-desk interaction priority issue and route/test selector problems. The corrected journeys passed. |
| `npm run dev -- --port 5173 --strictPort` | Served the entry point and transformed TypeScript on `http://127.0.0.1:5173/`, both HTTP 200. |
| Clean extraction of the 0.5.0 source ZIP, then `npm ci --offline --no-audit --no-fund`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` | Exit 0. Installed all 31 locked packages from the local npm cache. All 54 unit tests passed in the extracted source. Vite reported a 379 ms build. |

### Integrated graphics

Headed Chromium on Ubuntu 26.04.1 LTS, Intel Core i3-1115G4, Mesa Intel UHD TGL GT2, 7 GiB RAM, 1280×720 Low. The render buffer was 1075×604.

| Scene | Frames | Median | p95 | Draw calls |
| --- | ---: | ---: | ---: | ---: |
| Trailhead idle | 120 | 16.6 ms | 33.4 ms | 57 |
| Trailhead short walk | 100 | 16.7 ms | 47.8 ms | — |
| Working foundry | 160 | 16.7 ms | 33.3 ms | 60 |
| Warden Spillway during a squall | 160 | 16.7 ms | 20.1 ms | 42 |

The trailhead walk had a 277.1 ms outlier. An earlier foundry run measured 16.8 ms p95 with the same median. [Performance and raw files](docs/PERFORMANCE.md) · [Reviewed captures](docs/evidence/phase-04/)

### Manual review and limits

Independent novice play, physical touch, assistive technology, browser installation prompts, Firefox hardware acceleration and long High-setting or thermal runs remain open. The campaign browser journey uses imported checkpoints to skip long travel between sites. Prior fresh-world onboarding and other input flows are measured separately. The campaign uses the authored cave and four new plots, two regular species and one guardian. Vehicles beyond relay travel, larger farms, separate assembly machines, reusable architectural templates, additional bosses and new multiplayer services are deferred.

Source release is `releases/SystemCraft-Copperwake-0.5.0-source.zip`. It includes the pinned source, fixture, field guide and reviewed evidence. The prior release ZIPs remain available.

Changed files span `packages/sim/voxel/` (survival, adventure, factory, one schema extension), `apps/web/src/voxel/` (world and interfaces), `apps/web/` (offline build, manifest and icons), `tests/adventure.*`, `tests/voxel.spec.ts`, `tests/fixtures/`, `package*.json`, `tsconfig.json`, and the documentation and evidence. Next manual review starts with a fresh world, the journal route through the Warden, and an offline reload from a warmed production origin. [Ubuntu commands](README.md) · [Phase 04 field guide](docs/PHASE_04.md) · [Known issues](docs/KNOWN_ISSUES.md)

---

## Phase 03 · Programmable infrastructure, release 0.4.0

Manual review gate. The workspace has no Git metadata. The original 0.3.0 release ZIP and the separate pre-edit source checkpoint `releases/SystemCraft-0.3.0-pre-phase-03.zip` both passed `unzip -tq`. Reproduced the 0.3.0 baseline with 34 unit passes, 21 default browser passes and five configured skips, and nine headed Chromium passes. The reproduced fresh Survival run repaired Axle in 41.318 seconds. The previous 39.873-second result remains in the Phase 02 evidence. Both are route-informed automated runs.

### Phase 03 acceptance

| ID | Delivered and verification boundary |
| --- | --- |
| 03-A · Baseline and compatibility | Pre-edit checkpoint; repeated Phase 02 tests and timed first expedition. Versioned migration preserves prior world edits and earlier terminals offer access to the new contracts. |
| 03-B · Deterministic simulation and Q03 | Timestamp/sequence heap, request conservation, exact serial timing, percentile oracle, seeded replay, bounded capacity and graph validation. Comparisons exercise all routing policies, cache behavior, backpressure, virtual timeout and retry, replica lag and recovery. |
| 03-C · Physical infrastructure | Ten machine types, data conduit, power generator and bus. In-world placement from an empty yard, contextual port patching, cable removal, cached discovery, power isolation and recovery. |
| 03-D · Feedback and controls | In-world packets and lamps, queue backlog and fault signals, scanner, measured report, run/pause, event stepping, speed, reset, seed and reduced-effects mode. |
| 03-E · Contracts | Ten playable contracts at three sites, with meaningful targets and a live failure model. Tested passing and failing layouts across three seeds each in the engine. First Request commissioning and Traffic Overload diagnosis, tuning and commissioning passed in Chromium and Firefox. |
| 03-F · Axle and progression | Mission-gated Survival recipes and maintenance. FieldScript can read bounded machine snapshots and emit typed inspection and repair orders. Axle walks existing paths, with optional maintenance patrol. |
| 03-G · Sandbox and persistence | Standalone Creative lab and in-world entry, local save/reload, speed and seed, fault controls, four local blueprint slots, checked import/export and atomic terrain placement or undo. Runtime requests and synthetic data start fresh on reload. |
| 03-H · World presentation | Original machine textures and voxel facilities, sampled instanced data effects, optional scanner, original synthesized audio and clean screenshot mode. |
| 03-I · Release verification | See measured commands, reviewed captures and release notes below. |

### Browser and release checks

| Command | Observed result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Exit 0. 48 unit tests passed. The workspace build took 466 ms and reported the shared Three.js chunk-size warning. |
| `npm run test:browser -- --output=/tmp/systemcraft-040-verified-browser` | 25 passed, nine configured skips, two Firefox timeouts on the memory-constrained laptop. |
| `npm run test:browser -- tests/voxel.spec.ts tests/network.spec.ts --project=firefox --workers=1 -g 'Survival relay\|voxel mining yields' --output=/tmp/systemcraft-040-firefox-recheck` | Exit 0. Both timed-out Firefox journeys passed serially. Across the default browser runs, 27 distinct scenarios passed. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts tests/network.spec.ts --project=chromium --workers=1 --output=/tmp/systemcraft-040-verified-hardware` | 11 of 14 passed on the first headed run. The construction test needed tighter observation of the current grid column. Two older evidence journeys also needed retesting. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts tests/network.spec.ts --project=chromium --workers=1 -g 'empty sandbox\|Survival relay\|capture the coast\|timed first expedition' --output=/tmp/systemcraft-040-hardware-recheck` | Three passed, including construction, Survival commissioning and the previous world captures. The scripted onboarding waypoint needed additional position correction. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts --project=chromium --workers=1 -g 'timed first expedition' --output=/tmp/systemcraft-040-onboarding` | Exit 0. The fresh Survival route passed. Across the headed runs, all 14 distinct scenarios passed. |
| Clean source ZIP extraction followed by `npm ci --offline --no-audit --no-fund`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` | Exit 0. The extracted source passed 48 unit tests and built with the pinned local dependencies. |

### Performance and save migration

- The 0.4.0 route-informed fresh Survival run collected wood, crafted planks, mined copper and repaired Axle in 35.596 seconds. [Raw onboarding timing](docs/evidence/phase-03/onboarding.json)
- The 11-machine engineering yard measured 16.7 ms median and 16.8 ms p95 over 160 frames at 1280×720 Low, with 59 draw calls and up to 18 visible packets. The short trailhead walk measured 16.7 ms median and 33.4 ms p95 over 100 frames during the same shared-machine test session. [Yard frames](docs/evidence/phase-03/facility-performance.json) · [Trailhead frames](docs/evidence/phase-03/trailhead-performance.json)
- In the standalone scheduler probe, 48 machines generated 3,842 logical requests and completed 3,812 during 60 virtual seconds. The schedule peaked at 135 pending events. The benchmark also exercised 8 and 24 machines. [Scale data](docs/evidence/phase-03/simulation-scale.json)
- In the browser fixture, cache tuning reduced the observed rolling error rate from 70% to 45%. The primary was isolated, a backup served actual reads, and the primary was restored. [Cache data](docs/evidence/phase-03/cache-comparison.json)
- A save generated using the archived 0.3.0 source compiled on this machine retained a placed block, inventory and certified BFS progression after 0.4.0 migration. The updated application retained the original Workshop regression paths. [Migration result](docs/evidence/phase-03/save-migration.json)
- Reviewed all 13 screenshots of the infrastructure journeys. [Capture index](docs/evidence/phase-03/)

### Test environment and limitations

Ubuntu 26.04.1 LTS, Node 22.22.1, npm 9.2.0, Intel Core i3-1115G4, 7.0 GiB RAM, Mesa Intel UHD TGL GT2. Standard browser tests run with two workers. The headed run uses one worker. Independent novice play, physical touchscreen interaction, screen readers, Firefox acceleration and long-session thermals remain unmeasured. The local server can serve the game without external requests. Installable cold-start offline mode remains for Phase 04. The runtime caps are 48 machines, 192 data conduits, 128 directional patches and 64 configured requests per virtual second. The simulation runs in bounded batches on the game thread.

### Changed files and manual review

- Engine and contracts `packages/sim/network/`. World bridge, placement, crafting, pathing, saves and FieldScript `packages/sim/voxel/` and `packages/runner/fieldscript.ts`.
- Rendering, contextual interface, input and audio `apps/web/src/voxel/`. Tests `tests/network.test.ts`, `tests/network.spec.ts` and the timed navigation harness in `tests/voxel.spec.ts`. Package and lockfile version is 0.4.0 with the original dependency pins.
- Manual review starts with First Request in Survival, followed by cache tuning or Database Down and a blueprint copy in the Sandbox. The next phase has not started.
- Source release `releases/SystemCraft-Copperwake-0.4.0-source.zip` contains the tested source, pinned lockfile, docs and reviewed captures.
- [Run commands](README.md) · [Phase 03 guide](docs/PHASE_03.md) · [Changelog](docs/CHANGELOG.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Gameplay evidence](docs/evidence/phase-03/)

---

## Phase 02 · Field engineering, release 0.3.0

Manual review gate. The main world remains Alder Coast at `/`, with the original Copperwake Workshop at `/?workshop=1`. Node 22.22.1, npm 9.2.0, Ubuntu 26.04.1 LTS, Intel Core i3-1115G4 and 7.0 GiB RAM. The supplied workspace has no Git metadata. The local pre-edit source checkpoint is `releases/SystemCraft-0.2.0-pre-phase-02.zip`. The existing 0.2.0 source archive and the checkpoint both passed `unzip -tq`.

### Phase 02 acceptance

| ID | Delivered and checked |
| --- | --- |
| 02-01 | Original guided BFS, Dijkstra, binary search, binary heap and 0/1 knapsack missions use independent oracles. Eleven additional missions cover the requested curriculum through topological sorting. Valid and invalid submissions were tested for all 16. |
| 02-02 | The FieldScript 1 editor has starter programs, public cases, syntax highlighting, hints, trace scrubbing, starter reset, complexity notes and comparable same-case instruction counts. Binary search also shows a linear baseline and enforces a scan budget. |
| 02-03 | Instruction, expression, source, memory, order, output and trace limits were tested. Host commands, network, application storage and general-language calls have no FieldScript capability. |
| 02-04 | Authored and seeded cases replay deterministically. Browser journeys exercise rescue validation, world activation, visible rover movement, replay generation and save/reload. |
| 02-05 | Axle accepts direct commands, visual blocks and edited FieldScript. Tests cover obstacles, charging, resource gathering, physical delivery and the unlockable survey coil. |

### Regression and first expedition

- Before Phase 02 edits, lint, strict type checking, 13 unit tests, and the production build passed. The original browser suite passed 17 scenarios with three configured skips.
- The fresh Survival journey uses real browser movement, mining, inventory crafting and repair. The player starts without a fixture or preloaded materials. The timing is from an automated, route-informed playthrough. Novice completion time is still unmeasured.
- The early HUD now points to a trail-side log, plank crafting, the copper outcrop and Axle. Esc and P both pause. A headed Chromium pointer-lock attempt was intermittent. The hardware route can be exercised with arrow-key look, and the normal browser suite checks pointer capture.

### Release verification

| Command | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test` | Exit 0. 34 unit tests passed. |
| `npm run build` | Exit 0. Vite built in 346 ms. It reported the existing 543.56 kB shared Three.js chunk size warning. |
| `npm run test:browser -- --output=/tmp/systemcraft-030-final-browser` | Exit 0. Chromium 159 and Firefox 159, 21 passed and 5 configured skips, two workers, 1.0 min. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts --project=chromium --workers=1 --output=/tmp/systemcraft-030-final-hardware` | Exit 0. All 9 passed in 1.4 min. Five Phase 02 screenshots captured and inspected. |

### Integrated GPU measurements

Headed Chromium 159, Intel UHD TGL GT2 through Mesa/ANGLE, Low preset. The viewport was 1280×720, rendering to 1075×604. Frame numbers are browser animation-frame intervals.

| Journey | Samples | p50 | p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| Trailhead idle | 120 | 16.7 ms | 16.8 ms | 16.8 ms |
| Trailhead short walk | 100 | 17.9 ms | 20.2 ms | 33.3 ms |
| Timed approach to Alder Relay, including brief checkpoints | 160 | 16.7 ms | 16.7 ms | 16.8 ms |
| Lumen rescue activation and courier animation | 120 | 16.7 ms | 16.7 ms | 16.8 ms |

The trailhead sample reported 37 chunks, 53 draw calls and 37,508 triangles. The vault sample reported 37 chunks, 34 draw calls and 42,692 triangles. The guided keyboard onboarding run collected wood at 7.6 s, crafted planks at 7.8 s, took copper at 25.8 s, reached the relay at 38.0 s and repaired Axle at **39.9 s**. An earlier successful scripted pointer-aim run repaired Axle at 22.4 s. The raw final measurements are in [trailhead](docs/evidence/phase-02/performance.json), [onboarding](docs/evidence/phase-02/onboarding.json) and [rescue](docs/evidence/phase-02/rescue-performance.json).

### Changed files and review

- Core changes are in `packages/runner/fieldscript.ts`, `packages/curriculum/`, `packages/sim/voxel/{engineering,game,save,terrain}.ts`, and `apps/web/src/voxel/`. Browser and oracle coverage lives in `tests/voxel.spec.ts`, `tests/engineering.test.ts` and `tests/field-programs.ts`. Package and lockfile versions advanced to 0.3.0 with the same dependencies.
- Source ZIP `releases/SystemCraft-Copperwake-0.3.0-source.zip` includes pinned source, the runbook and screenshot evidence. It excludes caches, dependency trees, generated builds, prior archives and local saves. ARCHIVE_| Command | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test` | Exit 0. 34 unit tests passed. |
| `npm run build` | Exit 0. Vite built in 346 ms. It reported the existing 543.56 kB shared Three.js chunk size warning. |
| `npm run test:browser -- --output=/tmp/systemcraft-030-final-browser` | Exit 0. Chromium 159 and Firefox 159, 21 passed and 5 configured skips, two workers, 1.0 min. |
| `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts --project=chromium --workers=1 --output=/tmp/systemcraft-030-final-hardware` | Exit 0. All 9 passed in 1.4 min. Five Phase 02 screenshots captured and inspected. |
- Manual review starts at Alder Relay, the Lumen Vault rescue and a two-order Axle delivery. Independent novice play, touch hardware, screen readers, hardware-accelerated Firefox and longer High-preset or thermal runs remain open.
- [Local run commands](README.md) · [Phase report](docs/PHASE_02.md) · [Changelog](docs/CHANGELOG.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Gameplay evidence](docs/evidence/phase-02/)

---

## Previous checkpoint · Phase 01.5, release 0.2.0

The primary game is the first-person Alder Coast at `/`. Copperwake Workshop is linked from the title and the harbor terminal at `/?workshop=1`. This section records the pre-Phase 02 baseline.

The supplied directory has no Git metadata. Before editing, the original 0.1.0 release archive passed `unzip -t`, and a separate pre-edit workspace source backup was created and verified at `releases/SystemCraft-Copperwake-0.1.0-workspace-backup.zip`. The old Workshop isometric capture in `docs/evidence/copperwake-beacon.png` provided the comparison because the user attachment contained the text prompt only.

### Acceptance mapping

The following IDs follow the order of the phase prompt's objective acceptance list.

| IDs | Verified behavior |
| --- | --- |
| 01.5-01 to 01.5-04 | First-person default, physical exploration, 16×16 original textures and seeded chunk terrain. Forest, coastline and cave captures. |
| 01.5-05 to 01.5-08 | Movement and collision, mining and placement, Creative build/undo, drag-and-drop, collection and crafting. |
| 01.5-09 to 01.5-11 | Axle repair and physical wood collection, generator-to-cable-to-dock/worklight routing, local save and reload, validated JSON imports. |
| 01.5-12 to 01.5-14 | Rendered title menu, minimal HUD and screenshot mode. Browser journeys assert zero uncaught errors and console errors on the available WebGL path. |
| 01.5-15 to 01.5-17 | Recorded frame timing, original Workshop and saves preserved, repeatable exploration and build loop exercised. |

### Commands and measured results

- `npm ci --offline --no-audit --no-fund` passed using the existing npm cache (31 packages). Node 22.22.1 and npm 9.2.0 on Ubuntu 26.04.1 LTS.
- `npm run lint`, `npm run typecheck`, and `npm test` passed. All 13 unit tests passed, including the six original Workshop tests.
- `npm run build` passed in 406 ms. Vite reported a 543.56 kB shared Three.js chunk (134.48 kB gzip) and its standard size warning.
- `npm run test:browser` passed in 42.7 s with two workers. Chromium 159 and Firefox 159 passed 17 scenarios. The legacy Chromium-only 3D smoke is skipped in Firefox, and the two optional evidence scenarios are skipped without an evidence request.
- `SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts --project=chromium --workers=1 --output=/tmp/systemcraft-020-evidence` passed all six scenarios in 31.6 s. Ten captured views were visually inspected.
- Chromium 159 Low, Intel UHD TGL GT2 via Mesa/ANGLE, 1280×720 viewport with a 1075×604 internal buffer. The trailhead had 37 loaded chunks, 53 draw calls and 37,120 triangles. The median was 16.7 ms (about 60 FPS). P95 was 16.7 ms for 120 idle frames and 16.8 ms for 100 frames sampled during a short walk. The largest observed frame interval was 50 ms idle and 16.8 ms during the walk. [Raw timing](docs/evidence/phase-01-5/performance.json)
- Stable source release is `releases/SystemCraft-Copperwake-0.2.0-source.zip`. It contains source, lockfile, play instructions, the prior Workshop mode and evidence. Dependency trees, caches, local saves, traces, generated builds and earlier archives are excluded. `unzip -t` passed. A fresh extraction passed `npm ci --offline --no-audit --no-fund`, `npm run typecheck` and `npm run build`.

### Save compatibility and source

- Voxel worlds use schema 2 in separate IndexedDB keys. Schema-1 saves use the existing Copperwake Workshop keys and are still opened and exported there. Schema-2 imports create a new local world. Save writes check the expected revision in the same transaction.
- Files changed include the new `packages/sim/voxel/` and `apps/web/src/voxel/`, the web entry point, shared local-storage adapter, legacy return link, `package*.json`, Playwright configuration and scenarios, and release documentation/evidence. No dependency versions changed.
- [Run commands](README.md) · [Phase report](docs/PHASE_01_5.md) · [Changelog](docs/CHANGELOG.md) · [Screenshot evidence](docs/evidence/phase-01-5/).

### Open items

- Broader human playtesting, physical touch hardware and screen-reader validation remain open. The five-to-fifteen-minute progression timing is unmeasured. Three.js requires WebGL 2 for the Alder Coast. The 2D fallback opens the original Workshop.
- The core slice includes one authored underground vault. More landmark and event variety, larger-scale engineering playtests, and high-preset performance under load remain open. Mesh generation and face elimination run on the main thread. No multi-client work was started.
- This baseline handed off the pending timed trailhead-to-relay playthrough and Phase 02 implementation.

---

## Previous checkpoint · Gates 00 and 01

Ubuntu 26.04.1, Linux 7.0.0-44, Node 22.22.1, npm 9.2.0, 7.0 GiB RAM, Tiger Lake UHD G4. Git metadata was absent in the supplied workspace.

## Phase 00

- Added package and lockfile, TypeScript checks, minimal static Vite page, a Node unit test, CI and architecture decisions. See `docs/ARCHITECTURE.md`.
- `npm ci --offline --no-audit --no-fund`, `npm run lint`, `npm run typecheck`, `npm test` (1 passed), `npm run build` (119 ms Vite report). All exited 0.
- npm registry requests for uncached lint dependencies timed out. Lint uses explicit TypeScript flow and hygiene rules. Tests compile TypeScript first because this Node build lacks native TypeScript stripping.

## Phase 01 · playable city

- Added Copperwake, a seeded voxel harbor with a third-person orbit camera, sprint, jump, collision, local synthesized audio, and a 2D map that shares the game rules.
- Verified placement, rotation rules, removal and undo, salvage stock, restoring the beacon, and the repeatable rover route. The separate Creative Workshop keeps unlimited stock. The rover runs only bounded game commands.
- Local IndexedDB saves use revision checks. JSON backups validate before replacement. Retrying the conflicting tab requires reopening its world.
- Changed `apps/web/`, `packages/sim/world.ts`, `tests/`, `playwright.config.ts`, `package*.json`, `README.md`, `docs/`, `.gitignore`, `.github/workflows/checks.yml`, and `tsconfig*.json`. Original phase prompts and specs are retained.

### Commands and results

- `npm ci --offline --no-audit --no-fund` passed from the lockfile using the local npm cache, 31 packages.
- `npm run lint`, `npm run typecheck`, and `npm test` passed, including six unit cases.
- `npm run build` passed; the latest run reported 495 ms and warned about the separately loaded 552 kB 3D bundle (139 kB gzip).
- `npm run test:browser` passed in 20.1 s, seven passing scenarios and one project-filtered skip for the Chromium-only 3D smoke. Default workers: two. Chromium and Firefox both exercise the functional 2D journey. The separate headed Chromium run exercises the full 3D journey.
- `npm run dev -- --strictPort` served the game and engine source on port 5173. Browser acceptance tests use the production preview.
- `SYSTEMCRAFT_HARDWARE=1 npm run test:browser -- --project=chromium --workers=1 -g 'new expedition' --output=test-results/hardware` passed in 9.8 s. On Chromium 159 and Intel UHD TGL GT2 (Mesa/ANGLE) at 1280×720 Low, 90 idle frames after harbor restoration measured p50 16.7 ms, p95 16.8 ms and 38 draw calls. Captures are in `docs/evidence/`.
- A final source ZIP excludes generated builds, dependency trees, logs, caches and test traces. No Git checkpoint exists because the supplied workspace has no Git metadata.

### Known issues and next exact action

- Physical touch hardware, screen readers and Firefox hardware 3D are still untested. Chromium software rendering at 1280×720 was about 4 FPS in a diagnostic run. The hardware path and the 2D fallback each passed their applicable checks.
- The local server is needed for a cold reload. Full Q02/Q05/Q09 release coverage remains open.
- Read `prompts/02_dsa_arena.md` and `specs/CURRICULUM.md`, then add the bounded DSL and the BFS rescue mission with an independent oracle and persisted completion. Keep the existing rover route format and Phase 01 saves working.
