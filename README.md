# SystemCraft · Copperwake

Explore the Alder Coast in first person. Mine and craft supplies, build a base, repair Axle, automate a real factory and restore the Silent Network. Field terminals also host optional programming and infrastructure work. Each seed generates a different stretch of coast, forest, mountain terrain and caves. Copperwake Workshop is available from the title screen with its original harbor challenge, rover routes and 2D map.

## Run locally

Use Node 22.12+ in the Node 22 line, or Node 24+, and npm.

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [SystemCraft](http://127.0.0.1:5173). All assets, audio and simulation are local. The first dependency install may need internet access. For a production build that can cold-reload offline, use the preview commands below and wait for **Ready offline** at `http://127.0.0.1:4173/`.

```sh
npm run build
npm run preview -- --port 4173 --strictPort
```

| Action | Controls |
| --- | --- |
| Move, sprint, jump, crouch | WASD, Shift, Space, Ctrl |
| Look | Mouse after capture, or arrow keys |
| Mine, place, interact | Hold left-click or R, right-click or T, E |
| Network scanner and report | N, B |
| Field journal and quick snack | J, F |
| Hotbar and backpack | 1–9 or scroll wheel, I |
| Third-person camera and screenshot mode | F5, H |
| Pause and Creative undo | Esc or P, U |

Follow the gravel trail to Alder Relay. Collect wood and copper, craft planks, and inspect Axle to repair it. A spare bus cable in the station locker can link the generator to the charging dock and worklight. Creative Mode adds an unlimited block palette and a time-of-day control in Pause. The [Phase 04 field guide](docs/PHASE_04.md) covers the five chapters, the Warden, survival difficulty and a starter factory layout.

### Build a computing network

Open **System Design Sandbox** to experiment immediately, or read the contract board in the yard east of Alder Relay for a starter kit in Survival. Power a client and compute server with a generator and bus cable. Place them face to face or connect them with data conduit, then inspect the client with **E** and patch its server output. **N** highlights ports in the world. **B** opens live metrics, simulation controls, contracts and Creative blueprints.

The three engineering facilities offer ten network contracts. Further commissions unlock routing, storage and Axle maintenance recipes. See the [Phase 03 field guide](docs/PHASE_03.md) for sites, formulas and simulation limits.

### Engineering terminals

Walk up to a terminal and press **E**. To start with a guided rescue, follow the crystals into the Lumen Vault, open **The Missing Surveyor**, then choose **Hint → Load guided BFS**. Run tests, scrub through execution, and apply the controller to send the surveyor along the route and open the hatch. A completed mission offers a seeded replay.

| Terminal | Where to look |
| --- | --- |
| Alder relay bench | Back of Alder Relay Station, past Axle |
| Lumen survey chamber | Crystal-lined descent west of the trailhead |
| Lumen battery annex | Through the torch-lit passage on the west side of the survey chamber |
| Copperwake dispatch | Inside the harbor station across the dunes to the east |

On repaired Axle, choose **Command queue**, **Logic blocks**, or **FieldScript**. Each interface can dispatch real tasks. FieldScript builds a preview with up to eight orders, which you can dispatch together or one at a time. Keep Follow last in a sequence. The rescue unlocks Axle’s survey coil blueprint. It costs two iron to install.

Worlds save in the browser on the origin where you play. Use **Pause → Export backup** to move a world to a different browser or port. Import from **Continue World** or **Settings → Local worlds & backups**. Import creates a separate world. Older schema-1 saves and backups open in **Copperwake Workshop**, which uses the existing save slots. Voxel worlds use schema 2. Earlier schema-2 worlds acquire versioned defaults on load. To open the new expedition in a 0.4.0 save, choose **Open coastal survey** from the journal. Occupied survey plots keep existing construction.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium firefox
npm run test:browser
SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts tests/network.spec.ts tests/adventure.spec.ts --project=chromium --workers=1
```

```sup gng```

The last command uses a graphical Linux session and Chromium hardware rendering to capture screenshots and measure frame timing. See [build status](STATUS.md), [Phase 04 field guide](docs/PHASE_04.md) and [changelog](docs/CHANGELOG.md).
