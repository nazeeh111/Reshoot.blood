# One source, two different exits

[Open this layout in the lab](https://nazeeh111.github.io/Reshoot.blood/#lab) · [30-second film](twin-replay.mp4) · [English captions](twin-replay.vtt)

Layout 29, scored target 5, repetition 1 on simulated build C2. The post has the same visible shape and two different impact responses. Both original forecasters expect gate B. The experiment first spends one release per twin at a different post position, Y = 26.25 mm, then predicts Y = 27.00 mm before running either scored target.

| View | Twin 1 | Twin 2 |
| --- | --- | --- |
| Source | [B](source-1.mp4) | [B](source-2.mp4) |
| Diagnostic release | [B](probe-1.mp4) | [A](probe-2.mp4) |
| Learned probability of switching to A | 0.08% | 97.67% |
| Test | [B, +3.73 mm](test-1.mp4) | [A, −67.05 mm](test-2.mp4) |

The two raw source streams have identical bytes. Each film has 144 frames sampled at 60 Hz from the 1 kHz trajectories. The longer film continuously shows the source, preview, probe, locked forecast and two simultaneous reruns. It explicitly resets the clock for each new take and slows playback. It is an animation driven by the recorded numerical simulation. There was no physical apparatus.

This illustration was selected after the study for a clear split. It is the first positive-side layout in archive order with a target more than 0.26 mm away from the selected probe, opposing probe and target gates, all three target repeats matching each other within each twin, predicted switch probabilities below 4% and above 96%, and exit separation above 55 mm on the first repeat. The aggregate [test results](../../frontier/results/summary.json) include all 240 layouts.

## Replay

Use Node.js 22 or newer in the repository root.

```sh
node tools/twins.mjs verify experiments/hidden-contact/twin.json
node tools/twins.mjs record build/paired-example 29 contrast 5 1
```

The second command writes a new directory. Compare the [probe lock](probe-lock.json), [target lock](forecast-lock.json), [camera metadata](cameras.json), [receipt](twin.json) and [trajectory CSV](motion.csv). The two numbers after the strategy are one-based indices for the target and repetition. The paired observations use the same disturbance tape. Each role has separate random positions.

To rebuild the videos use the camera dependencies in [development](../../docs/development.md), then run `python3 tools/scene/twin_film.py` followed by `python3 tools/scene/twin_film.py --check` in a separate checkout. The check decodes all 1,764 frames, compares 89 of them to trajectory-derived images and verifies source byte equality. Do not regenerate the historical inputs when testing a new method.
