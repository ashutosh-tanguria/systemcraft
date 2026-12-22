# Phase 02 · Field engineering

SystemCraft 0.3.0 adds four physical terminals and keeps the original Alder Coast and Copperwake Workshop entry points. Mission completion is optional for exploration, mining, and construction.

| Site | Missions | First completion in the world |
| --- | --- | --- |
| Alder Relay | Binary search, arrays, strings, stacks and queues | Survey relay and station indicators come online. The search has a distinct-scan budget. |
| Lumen survey chamber | BFS, DFS, trees, backtracking | The survey drone traverses the certified BFS route. The rescue hatch opens and the survey coil blueprint unlocks. |
| Lumen battery annex | Knapsack, Union Find, topological sorting | The production output stocks the nearby vault locker. The bench indicators register restored controllers. |
| Copperwake Harbor | Dijkstra, heap, hash maps, sorting, greedy scheduling | The tug traverses the weighted route and lights the beacon marker. Dispatch stocks the physical harbor locker. |

Use **Run tests** to see public cases. **Apply to world** rechecks the program at its terminal, activates the controller, and saves the results. First completions award materials. Payouts that do not fit in the backpack remain claimable at the terminal. **Generate replay** uses the world seed and the next replay number. Best instruction counts compare the original authored case across runs.

## FieldScript boundary

FieldScript 1 exposes arithmetic, variables, indexed input, scratch memory, branches, trace events, and mission output or typed Axle orders. It interprets instructions directly with a whitelist. It has no access to browser storage, networking, host files, shell commands or JavaScript evaluation. Each public case has 12,000 instructions, 120,000 expression evaluations, 64 variables, 1,024 scratch slots, 96 output values and 384 retained trace events. Axle can receive eight typed orders. This release runs FieldScript only. The tests and expected results are local and visible.

The five required Phase 02 missions have their own contracts, public edge cases and independent solvers. The additional 11 lessons reuse the same editor and site infrastructure. Each additional lesson lights its own in-world fixture and awards materials. The two service vehicles run the routes certified by the mission solvers. Axle is the repairable companion with the general command interfaces. Editor drafts and live navigation logs are session-local. Dispatched queues, controller results, reward claims, circuit indicators, and the survey coil persist in world saves.

Existing voxel backups remain on schema 2. The engineering extension has its own version and receives defaults when loading earlier backups. The new annex uses authored terrain fixtures. If the annex walls intersect an older saved player position, the migration moves that player to a clear position at the trailhead. The existing revision checks still apply.

## Verification and manual review

The normal local setup and both browser commands are in [README](../README.md). See [STATUS](../STATUS.md) for executed commands, counts, measurements and open checks. Phase 03 follows the Phase 02 manual review gate.
