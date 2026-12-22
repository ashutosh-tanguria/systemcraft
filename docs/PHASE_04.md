# Phase 04 · The Silent Network

SystemCraft 0.5.0 adds a coastal expedition to the same Alder Coast used by the workshop, algorithm missions and engineering contracts. Open the **Field journal** with **J**. It shows the current objective, technology, discoveries and optional engineering routes. Build freely or follow the expedition.

## First expedition

1. **The First Spark.** Mine a trail-side alder log and copper from the gravel outcrop. Craft planks and repair Axle at Alder Relay. Craft a camp cot with three planks and two alder leaves. Place it under a roof with a clear space beside it. Aim at the cot and press **E** to rest and set your recovery point.
2. **Signals Below.** Follow the crystals west of the trailhead into Lumen Vault. Mine one Lumen crystal and seat it at the survey chamber terminal. A verified Missing Surveyor or Signal Under Alder solution supplies the calibration as well.
3. **The Forgotten Factory.** Look east of the trailhead for the brick Tideworks Foundry. Claim its kit, build a powered chain and receive alloy in a nearby cargo locker. Commission the foundry at its desk. Save at least three plates for repairs farther along the coast.
4. **The Broken Warden.** The Spillway is northeast of Alder Relay. Its guardian warns before a surge. The two brick screens block a surge when they stand between you and the guardian. Start the coolant pump and ground the surge shunt at the side desks. You can dispatch Axle from either desk or use `emit repair x, y, z` to send it to that station. After both stations are active, seat an alloy plate in the center desk. The restored guardian’s lamps change from amber to green, and the spillway stops discharging.
5. **The Network Awakens.** Reconnect Reedwatch, south of the trailhead, and Alder Crown, northwest of Alder Relay. Each desk accepts a plate or the calibrations listed in the journal. Once both are transmitting, either desk can take you to the other. The journal records the completed arc and the answering signal.

The journal’s engineering routes connect five current algorithm missions and six infrastructure commissions to field repairs. Those routes use certified results already stored in your world. The physical route requires no programming. The working factory is part of both routes.

## Build Tideworks

The exposed copper drill tile is three blocks west and two north of the signal desk, at floor level. **N** shows block coordinates when aiming. East is +X and south is +Z.

| Block | Put it here relative to the signal desk |
| --- | --- |
| Vein drill | On the copper tile at X −3, Z −2 |
| Transfer belt | One block east of the drill |
| Ore press | One block east of the belt |
| Cargo locker | One block east of the press |
| Generator and bus | Put the generator one block north of the drill. Run two bus blocks east of the generator, directly north of the belt and press. |

Inspect each of the drill, belt and press with **E**, set its output east and apply. Presses accept copper and iron for alloy and sand for glass. The drill cuts a finite mineral block into eight loose pieces over 2.5 seconds and leaves stone. Each belt can hold four matching pieces and sends one per 250 ms tick. The press processes one piece every 2.5 seconds when powered. A full or unsuitable next block holds items upstream. Inspect the cargo locker and move alloy from it to the backpack using drag-and-drop or two clicks.

For demand control, power a monitoring station and connect it to the press face-to-face or through data conduit. Set a stock target from 1 to 32 in the press. When the adjacent cargo locker reaches that count, the press waits. Taking alloy from the locker allows production to resume. The monitor shows press input, output and status. Copper bus carries power, data conduit carries the monitor signal, and belts carry physical inventory. Phase 03’s synthetic network requests still have their own clock and metrics.

## Survival and exploration

- **Peaceful** disables damage, hostile attacks and survival pressure. **Normal** adds health, sprint energy, nourishment, long-fall damage and creature activity. **Hard** raises damage and nourishment costs and makes Glitches more active. Switch presets in the journal. Creative carries no survival costs and includes the unlimited palette, undo and time-of-day controls.
- Camp restores health and energy. **F** eats an alderberry. Bushes near the Reedwatch and Alder Crown desks regrow after three active minutes. A riveted jacket reduces incoming damage. Recovering at camp or the trailhead retains inventory.
- Sparklings can be greeted with **E** and briefly follow. Glitches signal their discharge before attacking. Back away, block their line of sight or strike with left-click or **R**. Night and the occasional squall bring out more activity. Roofs protect energy during a squall.
- The seed shapes the coast and approach ramps. Chapter sites occupy reachable plots and remain recognizable across seeds. The Lumen chamber uses the existing cave route. The foundry sits on bench-cut ground, Reedwatch on a boardwalk, and Alder Crown on a ridge perch.

## Offline and saves

To cache the production build, run `npm run build` then `npm run preview -- --port 4173 --strictPort`. Open `http://127.0.0.1:4173/` and wait for **Ready offline**. Both the coast and the `/?workshop=1` entry then cold-reload on that origin without a network connection. Browser installation depends on browser and platform support. Development on port 5173 uses the live source server. Saves belong to the origin, so export a backup to move between ports or browsers.

Voxel backups retain schema 2 and add versioned adventure state. Existing 0.4.0 terrain, Axle, missions, inventory and computing networks are preserved. Open **J → Open coastal survey** to install the new sites into a previous world. If a site intersects player edits or you are standing on a surveyed plot, the installation stops atomically. Move clear of the plot or use a new world if your construction occupies it. Imported backups create separate local worlds.

Health, food, energy, camp, discoveries, chapter progress, weather clock, machinery stock, processing work and output settings survive reload. Local creature positions, combat wind-ups and belt animation restart from their authored locations or current buffers. Future server authority would need to cover movement, creature attacks, block edits and mining, inventory, production, Axle orders, journal progress and validated repair actions. The current runtime is single-player.

- [Measured checks and known limitations](../STATUS.md)
- [Gameplay evidence](evidence/phase-04/)
- [Phase 03 computing guide](PHASE_03.md)
