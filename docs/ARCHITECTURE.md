# Decisions

1. Use strict TypeScript for a pure engine with seeded world state and deterministic rules. Vite hosts a static browser client. Begin with a single npm package and separate source boundaries.
2. Keep local saves behind a versioned, validated persistence adapter. Use IndexedDB transactions so a failed write cannot discard the previous revision. No account or network dependency for play.
3. Represent early robot programs with bounded, whitelisted instructions interpreted as game commands. No source evaluation or runtime with host privileges. External language runtimes require the isolation gates in the [architecture spec](../specs/ARCHITECTURE.md).

See the [architecture spec](../specs/ARCHITECTURE.md) and [roadmap](../README.md) for later phases.

The static client uses TypeScript DOM controls and lazy-loads the Three.js world. The 2D map shares the same engine and receives the same world state. The build plot and avatars are presentation-independent, with dynamic movement sampled at 60 Hz and swept one axis at a time. IndexedDB compares revisions inside each write transaction. Expedition and Creative Workshop use separate slots and share graphics preferences.

API references used during implementation are [Vite 8](https://vite.dev/blog/announcing-vite8.html), [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), and [MDN IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).


## Phase 03 infrastructure

`packages/sim/network` owns the pure TypeScript scheduler, workload, component behavior, bounded metrics and seeded trials. `packages/sim/voxel/infrastructure.ts` bridges placed blocks and wired power to that engine. It caches conduit walks until physical topology changes. Configuration and power updates keep the running engine where possible. The browser batches virtual-time advances and reads a bounded presentation sample. Rendering uses one batch each for conduit parts, indicator lights and packet shapes. The inspector samples the engine at most four times a second. [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)

World backup schema 2 carries a nested infrastructure schema 1. Persisted voxel coordinates are canonical grid keys. The validator cross-checks every infrastructure entry against terrain, validates directed roles and rejects duplicate or excessive nodes and links. A blueprint has a separate schema 1 and uses bounded relative coordinates with validated physical patch paths. Existing IndexedDB save transactions still own revision conflicts. [MDN IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)

Runtime state stays on the game thread under explicit event, graph, traffic and observation budgets. No general-purpose execution path was introduced. FieldScript still interprets bounded opcodes and uses the existing typed robot dispatch boundary. See the [Phase 03 field guide](PHASE_03.md) for metric semantics.

## Phase 04 state boundaries

The shared voxel engine owns survival, fixed-step creature behavior, terrain changes, campaign actions and physical inventories. Factory processing and transport reuse the world’s quarter-second machine clock. Per-item stock remains separate from the Phase 03 request simulator. A factory controller reads the adjacent locker through a condition gated by a powered monitoring station and bounded face-adjacent data paths. A world save preserves the machine’s output direction, stock target, buffers and processing progress. The renderer samples current transfers without modifying inventory.

Adventure state has its own version inside the existing schema-2 envelope. Earlier backups load with default state and retain all original edits. Installing the coastal survey checks every proposed change and applies the layout only after the whole plot set passes. The browser renderer and local cache consume the engine and saved data. Movement, health, defeat and recovery, resource edits, inventory transfers, Axle, power and campaign transitions would need server authority in a future online mode.
