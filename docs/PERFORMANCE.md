# Performance

## SystemCraft 0.5.0

The final 160-frame Tideworks sample, with the drill, transfer belt, powered press, locker and monitor installed, measured **16.7 ms median** and **33.3 ms p95** at 1280×720 Low. The render buffer was 1075×604 on Mesa Intel UHD TGL GT2. Three.js reported 60 draw calls and 34,006 triangles. A preceding capture of the same layout measured 16.7 ms median and 16.8 ms p95. [Final factory frames](evidence/phase-04/factory-performance.json)

The trailhead measured a 16.6 ms median and 33.4 ms p95 over 120 idle frames. Its 100-frame walking sample measured a 16.7 ms median and 47.8 ms p95, with a 277.1 ms outlier on the shared desktop. The median remained around 60 FPS. The samples cover short gameplay sequences on one integrated GPU and do not characterize long sessions. [Trailhead frames](evidence/phase-04/trailhead-performance.json)

The 160-frame Warden sample ran during an active squall at the same settings. Frame intervals measured **16.7 ms median** and **20.1 ms p95**, with 42 draw calls and 45,456 triangles. [Squall frames](evidence/phase-04/squall-performance.json)

## SystemCraft 0.4.0

The 11-machine engineering yard ran at 1280×720 on Low in headed Chromium 159 with Mesa Intel UHD TGL GT2. The 160-frame sample measured p50 **16.7 ms**, p95 **16.8 ms** and max **21.7 ms**. The renderer reported 37 chunks, 59 draw calls and 46,572 triangles. Traffic reached the Low visual cap of 18 simultaneous packet instances. The counters continued to measure all simulation events. [Raw engineering yard sample](evidence/phase-03/facility-performance.json)

In the browser comparison, tuning the cache dropped the observed rolling error rate from 70% to 45% in the overloaded fixture. A later run isolated the primary, observed reads served by the backup, and restored the primary. [Cache comparison](evidence/phase-03/cache-comparison.json)

The standalone engine was exercised at 8, 24 and 48 machines for 60 virtual seconds in 50 ms batches, with 16, 40 and 64 configured requests per virtual second. The largest case processed more than 3,800 requests with 135 pending events at its busiest observed step. This is a scheduler workload with a load balancer and compute pool. The rendered GPU sample used 11 machines. [Raw simulation scale data](evidence/phase-03/simulation-scale.json)

```sh
npm run build
SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/network.spec.ts --project=chromium --workers=1
```

## SystemCraft 0.3.0

On Intel UHD TGL GT2, headed Chromium 159 and the Low preset at 1280×720, measured p50 was 16.7 ms at rest and during rescue activation. The short trailhead walk measured p50 17.9 ms and p95 20.2 ms. The Lumen rescue reported 34 draw calls and 42,692 triangles.

```sh
npm run build
SYSTEMCRAFT_HARDWARE=1 SYSTEMCRAFT_EVIDENCE=1 npm run test:browser -- tests/voxel.spec.ts --project=chromium --workers=1
```

See [release measurements](../STATUS.md#integrated-gpu-measurements) for trial sizes and raw frame data.

## Original Copperwake measurement

Headed Chromium 159, Ubuntu 26.04.1, Intel UHD Graphics TGL GT2 via Mesa/ANGLE, 1280×720 viewport, Low preset. After restoring the beacon with nine bus tiles, an idle 90-frame sample measured p50 16.7 ms and p95 16.8 ms. Three.js reported 38 draw calls for the sampled scene. This is an idle frame-cadence sample at approximately 60 Hz.

Reproduce the measurement and the browser journey on a Linux desktop with a working display.

```sh
npm run build
SYSTEMCRAFT_HARDWARE=1 npm run test:browser -- --project=chromium --workers=1 -g 'new expedition'
```

The production output is about 720 KiB on disk. World geometry uses instanced boxes and octagonal cylinders. The Three.js renderer loads separately, so the 2D client can run without WebGL. Movement uses fixed 60 Hz updates with bounded catch-up.
