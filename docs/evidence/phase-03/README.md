# Phase 03 gameplay evidence

These captures show the production build running in headed Chromium on the integrated Intel GPU. Browser tests drove building, patching, inspection, trial commissioning, cache tuning, failure injection and repair.

| Gameplay | Capture |
| --- | --- |
| Enter the empty System Design Sandbox | [Sandbox](01-sandbox.png) |
| Place the first room’s power bus and machines | [Construction](02-building.png) |
| Watch traffic move between a client and a server | [Live packets](03-live-packets.png) |
| Verify traffic through two servers attached to a balancer | [Traffic distribution](04-balancer-distribution.png) |
| Diagnose a constrained cache and its database connection | [Initial cache](05-cache-before.png) |
| Observe measured cache activity after adjusting the capacity and TTL | [Tuned cache](06-cache-improved.png) |
| Inspect a real worker queue under load | [Queue backlog](07-queue-backlog.png) |
| Switch to nighttime and hide the gameplay HUD | [Facility at night](08-nightyard.png) |
| Dispatch Axle to repair an isolated machine | [Axle maintenance](09-axle-maintenance.png) |
| Isolate the primary database | [Primary outage](10-primary-outage.png) |
| Bring the primary back online after real reads reach the backup | [Primary recovery](11-primary-recovery.png) |
| Start a contract at the physical yard board | [Commissioning contract](12-world-contract.png) |
| See the local signal illuminated after the circuit passes | [Restored relay](13-restored-relay.png) |

Raw measurements are linked in the [performance report](../../PERFORMANCE.md). The [Phase 03 field guide](../../PHASE_03.md) explains the virtual network and its limits.
