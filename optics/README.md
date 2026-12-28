# Can the video independently check the exit?

[Open Camera check](https://nazeeh111.github.io/Reshoot.blood/#optics) · [Input videos](clips/) · [Measured tracks](results/tracks.jsonl.gz) · [Per-take error and decisions](results/scores.json)

**Follow-up.** The [newly frozen camera study](transfer/README.md) tests revised marker logic on different layouts and publishes the forecasts before running the scored positions. It preserves the original result below.

The experiment puts a separate observer between recorded pixels and a claimed outcome. It gets the calibrated M1 projection, an encoded clip and the gate boundary in millimeters. It cannot read the simulator, intended motion, sensor log or forecast. A second program regenerates the model trajectory after measurements are on disk. Both programs still share a synthetic camera design. This is a check on the measurement process within simulation.

## A failure that tracking accuracy hid

A [preregistered compression check](BANK.md) used 24 new layouts, both simulated C2 sleeves and two encodings of every take. [Reader 1 and the plan](https://github.com/nazeeh111/Reshoot.blood/commit/ecd1a1b5a4b910c9e54ff032786469823ded1763) preceded the new renders. All 48 takes per condition enter the table. The 24 layouts are the paired units. Five matching pairs had identical video bytes, leaving 43 distinct clips per condition.

| Original reader | Native | Smaller, dimmer, recompressed |
| --- | ---: | ---: |
| Correct / wrong / unresolved | **48 / 0 / 0** | **0 / 0 / 48** |
| Tracked frames | 6,912 / 6,912 | 6,912 / 6,912 |
| Mean center distance | 0.1696 mm | 0.1944 mm |
| Mean absolute exit Y error | 0.1044 mm | 0.1214 mm |
| Mean absolute crossing time error | 0.1757 ms | 0.1848 ms |
| Mean absolute settled post Y error | 0.2065 mm | 0.2943 mm |

Each condition yielded 48 interpolated crossings and 48 post estimates. The error numbers include abstentions. The timing estimate interpolates a trajectory sampled every 16.67 ms, then compares the result to the simulated clock. Sub-frame numerical differences describe this rendering pipeline only.

All 48 native decisions became unresolved. The compressed tracks still predicted 22 A and 26 B crossings. The two required signals failed together. The brightest clock flash measured at most 205.19 on a 255-point scale, below the fixed 210 cutoff. The maximum green-minus-red signal was 33.6, below the cutoff of 36. The recorder changed size, brightness, contrast and encoding in combination, so this test cannot attribute the failure to any one change.

A post-study check raised a second problem. Adapting the thresholds to the pre-release background alone resolved only 26 stress clips. In 22 others the color signal first cleared its new threshold on frame index 120, 22 to 29 frames after the estimated crossing. The light was already brighter at the crossing in the samples inspected. We therefore separated brightness for timing from the persistent color for identity. These 24 layouts became development data for that change.

## Earlier camera checks

The first calibration uses only the first frame of the grazing-contact source, with the stationary ball at (32, 0) and the post at (222, 21.50) mm. [The optical protocol](PLAN.md) describes normalized cross-correlation, short-range tracking, post estimation, geometric crossing and the two independent timing marks. The [Blood reader](observe.blood) extracts pixel measurements. The [interpreter](../studio/vision.mjs) checks visibility, motion, clock alignment and the crossing against the exit indicator. It returns zero if any check fails.

The [eight demo files](demo/summary.json) include the calibration clip and two byte-identical twin sources. The other six unique validation clips yielded six correct gates and 864 tracked frames. Mean center error was 0.1659 mm. The worst frame had 0.3559 mm error. The largest absolute crossing-time difference was 0.8263 ms. The four negative controls obscured the gate light, removed the clock, hid the marble near contact or blanked the film. All four returned unresolved. These clips were already public and their outcomes were known when designing the check.

## Replay the measurement

Run in the repository root with Node 22 or newer. The first two steps verify the scores and link every measured record to its named video. They do not require FFmpeg.

```sh
node optics/score.mjs --verify optics/results
node optics/review.mjs
```

For a fresh decode, place FFmpeg on PATH or set FFMPEG_PATH to its executable. Use new output directories. The original decoder was the Apple Silicon FFmpeg 7.1 binary distributed with imageio-ffmpeg 0.6.0. Exact rounding and hashes can vary with decoder or platform.

```sh
mkdir -p build
node tools/observer.mjs experiments/grazing-contact/rerun.mp4 --split=-29 --out build/rerun-pixels.json
node tools/optical-evaluation.mjs build/demo-reader
node optics/measure.mjs optics/clips build/observations
node optics/score.mjs build/observations build/scores
node optics/score.mjs --verify build/scores
```

Compare the uncompressed track digest, decisions and errors with the archive. An unresolved single clip produces a report and exit code 2. The original reader examines the first 144 frames at the specified 60 Hz. It assumes the camera contract. It cannot authenticate the clip or infer a valid physical exposure rate from arbitrary input.

To render the original inputs again, install the [camera dependencies](../docs/development.md#render-the-camera), then run the following. The first folder contains privileged state for rendering. Only the second folder goes to the observer.

```sh
node optics/render.mjs build/camera-input
python3 tools/scene/optics_bank.py build/camera-input build/videos
```

## How to interpret the comparison

[Normalized cross-correlation](https://www.scribblethink.org/Work/nvisionInterface/nip.html) is a conventional template measurement. [Learning the 4D World through Point Trajectory Forecasting](https://arxiv.org/abs/2610.28594) evaluates motion as well as image fidelity. [ACWM-Phys](https://arxiv.org/abs/2605.08567) uses controlled shifts in simulated dynamics. Our narrower question is whether a measurement chain preserves the evidence needed to score an action. A stable path can coexist with complete loss of usable timing evidence.

A real camera would require lens and projection calibration, exposure timing, tests for occlusion and rolling shutter, repeated mechanical measurements and a clock independent of the renderer. No optical or motor accuracy is established for hardware.
