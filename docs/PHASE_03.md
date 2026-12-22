# Phase 03 · Programmable infrastructure

SystemCraft 0.4.0 adds working computing networks to the Alder Coast. The System Design Sandbox opens a separate Creative world in the same voxel engine. All assets, simulation, contracts and storage run locally.

## Build your first network

1. In a new Survival world, follow the gravel trail toward Alder Relay. Take the east turn before the main relay building and read the engineering yard’s contract board with **E**. Collect the starter kit and move its parts to the hotbar. In the Sandbox the first nine slots already contain network equipment.
2. Place a generator and run copper **bus cable** to a client terminal and compute server. A generator powers face-adjacent machines directly. Its fuel lasts longer when nothing is connected. Creative generators have unlimited fuel.
3. Place the machines face to face or connect them with face-adjacent **data conduit**. Power and data use separate blocks. Inspect the client, find the server under **Outputs**, and select **Patch**. The machine inspector lists reachable compatible ports and the number of hops before you commit.
4. Press **N** to inspect the world. Mint sockets accept traffic, copper sockets send it, and illuminated markers show machine health. Press **B** to open the network report. Green packets represent reads, amber packets writes and blue packets jobs. **H** clears the HUD for screenshots. Reduced motion also hides moving packets and quiets infrastructure audio.
5. Open **Contracts** on a physical board, or practice through **B → Contracts** in Creative. Run a test on the powered layout, read the measured objectives, then commission the facility. The world signal illuminates after a passing local commission.

### Sites and progression

| Site | Contracts | Newly available in Survival |
| --- | --- | --- |
| Alder Relay Engineering Yard | First Request, Traffic Overload, Balanced Kingdom, Budget Architect | First Request opens the balancer, API gateway, message queue and worker. Balanced Kingdom opens the database and cache. |
| Lumen Archive Lab | Cache Rescue, Database Down, Cascading Failure | Cache Rescue opens the backup node. Database Down unlocks Axle maintenance. |
| Copperwake Dispatch Hall | Queue Crisis, The Black Friday Incident, Build Your Own Internet | Queue Crisis also unlocks Axle maintenance. |

The Lumen board is in the battery annex near the original terminal. The Copperwake hall is past the harbor station on the boardwalk. Commissioning also rewards three copper and two iron per first completion in Survival. Earlier schema-2 worlds can open these contracts from the original Alder Relay, battery annex and harbor terminals. The old worlds keep their existing terrain.

## Simulation and measurements

| Component | Modeled behavior |
| --- | --- |
| Client terminal | Seeded key and request-type selection, configurable target arrival rate, attempt deadlines and two optional retries. |
| Compute server | Finite concurrent slots and waiting room. It can finish locally or forward requests through storage and queue patches. It releases its local slot before waiting for a downstream response. |
| Load balancer | Round robin, least connections with rotating tie breaks, and weighted round robin. The interval controls how long it can route using a cached observation of downstream availability. |
| Database and backup | Reads return an in-memory key version. Writes take longer than reads. The primary schedules asynchronous version replication along patched links. Backups serve fallback reads after the primary becomes unavailable. |
| Cache | Read-through lookup, expiration, least-recently-used eviction, and invalidation for writes forwarded through that cache. Misses issue real downstream reads. |
| Message queue and worker | Finite first-in-first-out job backlog, worker reservations while jobs travel, backpressure when the buffer fills, and completion when a worker finishes. |
| Gateway | Directs reads and writes to compute or a balancer and jobs to a queue. |
| Conduit, generator and monitor | Conduit routes are discovered through six neighboring faces. Directional patches persist when a conduit is cut and reconnect when a valid path returns. The existing bus supplies power. The monitor opens live counters. |

Virtual time is integer milliseconds. The scheduler orders events by timestamp and insertion sequence. The client arrival clock and queue polling use 50 ms pulses. Each resolved path contributes `12 ms + 10 ms × hops` in each direction. Queue wait, processing, replication, timeouts and return travel accrue virtual time. Retry attempts reuse the logical request and add actual traffic. Terminal counts obey generated = completed + failed + in flight. Fault gates cover finite capacity, wiring, power and isolation. Seeded contracts include a four-second surge or a primary outage near the middle of the test.

The report shows counters since reset. Throughput divides successful completions in the latest ten virtual seconds by the elapsed part of that interval. Completed-request latency uses the mean or nearest rank `ceil(p × n)` among successful observations. Error rate divides terminal failures by resolved logical requests in the same interval. Empty latency, error, utilization and availability samples display a dash. Node windows sample online state and occupied slots every 250 ms. Energy accumulates modeled watts at 50 ms intervals. Cost uses fictional part prices, including attached generators, bus cable and data conduit. Contracts grade a fixed copy of the submitted layout with eight seconds of arrivals and up to 4.5 seconds of drain. Pending requests count against the error budget.

Real services involve behavior beyond this teaching model. Transport has deterministic hop delay and no per-link bandwidth model. The existing bus rules and fuel determine power availability. Wattage describes modeled energy draw. Replica lag can leave recent writes missing after failover. Retry can duplicate write or job work because the model has no idempotency keys. Cache writes may leave another cache stale until its TTL expires. Backups hold their values through a temporary power interruption. Their synthetic data, queues, requests and metric samples reset when the world reloads. Nodes, fuel, wiring, configuration, isolation, blueprints, progression, Axle assignments and the replay seed remain in the save.

## Axle and blueprints

Inspect a machine and send repaired Axle to it. Axle walks using the existing pathfinder and reports an unpowered machine, a local isolation, open patches or current backlog. With the maintenance unlock, Axle can reset isolation and patrol for accessible isolated machines. Restored service requires a functioning power connection.

FieldScript supports `emit inspect x, y, z` and `emit repair x, y, z`. Input 4 gives the number of machine records. Each record has seven values starting at input 5 in a stable coordinate order. The values are x, y, z, powered, isolated, queue length and interrupted patch. A program can scan this bounded snapshot, prioritize a repair and emit existing typed orders. Logic blocks retain the original movement, supply and delivery commands.

In Creative, **B → Blueprints** exports the current circuit as versioned JSON and can store four named copies in the world. Import previews the block and patch counts. Choose an unobstructed anchor within 14 blocks to build a duplicate. The circuit export includes network machines, conduit, attached bus and generators. Interrupted patches are omitted from exported designs. A blueprint placement can be undone with **U**. Blueprint validation enforces the file size, bounds, allowed block types, compatible ports, physical paths and workload budget before changing terrain.

## Verification

See [build status](../STATUS.md), [performance](PERFORMANCE.md) and [gameplay captures](evidence/phase-03/). Verification includes real player placement from an empty sandbox, a separate physical-board commission, measured cache tuning, actual backup reads after primary isolation, recovery, queue pressure, Axle repair, blueprint validation and local reload. The ten authored contract configurations have passing and failing deterministic engine cases.
