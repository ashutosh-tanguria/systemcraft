# Phase 01.5 · Alder Coast

## Gameplay

Survival starts on the gravel trail south of Alder Relay. Wood and a surface copper deposit near the trail supply Axle's repair. An open doorway leads to the station's locker and power grid. The Lumen Vault offers underground ore and a recovered iron cache. Copperwake Harbor is the coastal engineering settlement and offers access to the original beacon puzzle. Creative has unlimited materials, a time-of-day control and a 64-edit undo history within the current session.

Axle accepts queues of up to eight allowlisted commands. It physically follows a bounded terrain search, removes reachable logs, stores cargo, charges at a live dock, and delivers cargo at base. Axle commands are interpreted as game actions. The Copperwake Workshop's original rover route interpreter is still available.

## Rendering and saves

Pure TypeScript terrain, movement, interaction, inventory and power rules live in `packages/sim/voxel`. Three.js and the interface live in `apps/web/src/voxel`. Terrain and authored landmarks derive from the seed and coordinates. Chunk meshes remove occluded faces and use a nearest-neighbor 16×16 atlas, vertex ambient occlusion and frustum culling. Low draws fewer chunks at a reduced internal resolution. High adds directional shadows.

Schema 2 stores player state, sparse block edits, inventory and equipment, robots, machine fuel and output, discoveries, drops, and time. IndexedDB writes use revision checks and backups pass through the same schema validation used by the local world library. Imports open as independent worlds. Schema 1 retains its original keys and is playable via Copperwake Workshop, including the 2D fallback.

## Verification

See [STATUS.md](../STATUS.md) for final commands, performance and coverage. [Screenshots](evidence/phase-01-5/) are captured from Chromium. The mining, inventory, robot and power captures come from functional browser scenarios. The coast, cave and shelter use validated backup fixtures to frame the locations. The shelter fixture is constructed with the same placement rules that play uses.

## Remaining work

- The coast has two surface settlements and one authored underground vault. Larger ruins, additional landmark varieties, broader field testing, and a human-timed 15-minute playthrough remain open.
- The 2D map serves the original Workshop. Voxel exploration requires WebGL 2. Physical touch controls and accessibility beyond the tested keyboard and UI paths remain unverified.
- Chunk meshing uses hidden-face elimination on the main thread. Greedy meshing and a generation worker remain possible follow-ups if profiling shows a need.
