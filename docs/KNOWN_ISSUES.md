# Known issues and limits

## 0.5.0 expedition

- Existing worlds open with their original terrain and a Peaceful default. The coastal survey installs only if all plots are clear of previous edits. Back up a world before using the survey if you want to keep a copy of its earlier exploration state.
- The three creature types use local heading and terrain checks. Positions and attack wind-ups restart on reload. Pathing and environmental pacing have automated coverage on representative seeds.
- Automation covers finite drilling, belts, processing, storage and stock control. Separate assemblies, broader crop farming, vehicles, construction blueprints and additional encounters are deferred. Network blueprints and fast travel between the two restored relays are available.
- The cached production app requires one successful visit on the origin you will use. The browser can evict offline data. Production source, dependencies and the local server still provide a self-contained way to run the game.
- Independent novice play, physical touch, screen readers, browser installation prompts, Firefox hardware acceleration and long-session thermals remain open.

## 0.4.0 infrastructure

- Network cap is 48 data machines, 192 physical conduits, 128 patches and 64 configured aggregate requests per virtual second. Larger real-world fleets, per-link bandwidth, persistent synthetic database contents and cross-world automation are outside this simulation.
- Older worlds use existing terminals for contract access, with newly authored yards supplied by fresh worlds. The infrastructure inspector needs the WebGL Alder Coast client. The legacy Workshop keeps its own 2D map.
- Independent novice play, physical touch, screen readers, hardware Firefox and long-session thermal or High-preset performance remain open.

## Existing Alder Coast and Workshop

- FieldScript 1 is the supported editor language. The additional 11 missions share a test bench and use fixture indicators, while the two route controllers animate dedicated service vehicles. Axle is the general-purpose programmable companion.
- Editor drafts, live route logs, and undo history are session state. World construction, dispatched queues, stock, progression and settings persist. A stale tab must reload before resuming writes.
- Development requires its local server. Warm the production cache to reload offline.
- Alder Coast uses WebGL2. Copperwake Workshop retains the functional 2D fallback. Physical touch devices, a screen reader pass, Firefox hardware acceleration and independent novice playtesting remain open.
- Low is the measured integrated-GPU preset. Broad High-preset, thermal and long-session measurements remain open.
