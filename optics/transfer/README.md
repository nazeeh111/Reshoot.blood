# Predicting another command from a compressed probe movie

**The two readers disagreed on all 48 stressed inputs.** The older reader abstained every time. The revised reader resolved all 48 correctly. A model given the revised measurements predicted a different set of releases with **97.63% accuracy**. Its probability error was lower on all 24 fresh layouts.

[Design](../TRANSFER.md) · [Calibration and menus](menus.json) · [Probe videos](clips/) · [Measurements](tracks.jsonl.gz) · [Forecasts](predictions.json) · [Scored releases](outcomes.jsonl.gz) · [Layout-level scores](report.json)

This experiment uses the same fixed, rendered M1 view as the [earlier camera study](../README.md). Eight simulated control readings are available before each probe. The probe input to the learner is the commanded position, measured gate change and estimated crossing Y. Only that diagnostic comes from video. The predictor receives no exact probe trajectory, hidden material, probe sensor label or future target outcome.

## What happened

Both readers must find the marble, measure the post, see two clock flashes and reconcile the measured crossing with a lamp. The older reader uses fixed thresholds. The revised reader times an increase in brightness relative to the quiet part of the clip, then checks the persistent color separately. A failed check makes the predictor use its no-update fit for every affected target. No case is dropped.

| Diagnostic evidence | Gate decisions, correct / wrong / unresolved | Brier loss | Test accuracy | Path error |
| --- | ---: | ---: | ---: | ---: |
| Original reader, native video | 48 / 0 / 0 | 0.01696 | 97.63% | 4.49 mm |
| Revised reader, native video | 48 / 0 / 0 | 0.01696 | 97.63% | 4.49 mm |
| Original reader, stressed video | 0 / 0 / 48 | 0.06534 | 89.29% | 11.92 mm |
| Revised reader, stressed video | **48 / 0 / 0** | **0.01696** | **97.63%** | **4.49 mm** |
| Confirmed-site fit, revised stressed input | 48 / 0 / 0 | 0.01753 | 97.45% | 4.51 mm |
| Swapped observation between twins | Wrong assignment by design | 0.19736 | 78.88% | 21.88 mm |

Brier loss is mean squared probability error. The primary difference on stressed video was **0.04837**. Removing any one layout gave differences between 0.04717 and 0.04955. This is a sensitivity analysis. It is not a confidence interval. The original stressed condition and the no-update control coincide because every original stressed read failed. Motion error is the root mean squared cross-track error at six stations. Of 864 paired targets, 185 differed between twins. The empirical Brier lower bound for forecasts forced to agree across matched twins was 0.05353.

On each of the 96 extracted series, we removed the clock, removed the brightness events, removed color confirmation, swapped both indicators or delayed both lamps by four frames. All **480 altered feature series** were unresolved. These are five deterministic checks per recording, not 480 independently rendered films. The native and stressed encodings of the same release are paired.

The protocol counts 384 controls, 48 probes and 1,728 scored releases, for 2,160 total. Each of 24 new layouts has two hidden responses, 12 separate test positions and three repetitions per test. Reanalysis of existing shots adds no acquisitions.

## Provenance and reproduction

1. The [final design and code](https://github.com/nazeeh111/Reshoot.blood/commit/52d40ad311ee015908a02e1b4fdda0247899e76b) preceded the calibration stage. The initial model hash check had halted before generating layouts. The correction is disclosed in the [plan](../TRANSFER.md).
2. The [menus and source measurements](https://github.com/nazeeh111/Reshoot.blood/commit/a80a5c906d86f25259923965173dd8c36e2523f2) preceded the probe renders. Two separate builds recreated 96 byte-identical MP4s and matched the full per-frame feature series. [Capture digests](capture.json) link every source, movie and measurement.
3. The [frozen prediction file](https://github.com/nazeeh111/Reshoot.blood/commit/9e1396f251b21961dd9d0bc9f134a1071e084231) was published and checked on GitHub before generating the scored outcomes. The weights were those of the earlier [C1 fit](../../frontier/results/models.json).

Run the following from the repository root with Node.js 22 or newer. This rechecks every input, reinterprets the stored observations, rebuilds every forecast, verifies its commitment and regenerates all scored rolls.

```sh
node optics/forecast.mjs optics/transfer
node optics/experiment.mjs verify optics/transfer
```

For a full render and decode use the [renderer prerequisites](../../docs/development.md#render-the-camera). Set PYTHON and FFMPEG_PATH if your Python 3 and FFmpeg executables have different names. Use fresh directories. The video check compares bytes, so the exact codec and renderer versions matter.

```sh
mkdir -p build
node optics/experiment.mjs plan build/optical
node optics/acquire.mjs build build/optical build/optical-a
node optics/acquire.mjs build build/optical build/optical-b
node optics/acquire.mjs seal build/optical build/optical-a build/optical-b
node optics/forecast.mjs build/optical build/optical-a/measurements
node optics/forecast.mjs build/optical
node optics/experiment.mjs score build/optical
node optics/experiment.mjs verify build/optical
node optics/acquire.mjs verify optics/transfer build/optical-a
```

The two builds protect against stale or partial captures. They share code and cannot reveal every common bug. Git allows inspection of version order. This local public simulator provides no hidden challenge split or neutral timestamping service. The comparison does not identify the separate causal effects of size, luminance and compression, and it gives no accuracy guarantee on a real camera.
