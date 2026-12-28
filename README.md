# Reshoot.blood

Pause a marble run, drag the red deflector and rerun the experiment. Two models commit to an outcome before each release. You can step through the result frame by frame, change rigs and test the same edit against fresh randomized controls.

**Randomness correction for version 0.1.** All original logs replay exactly. Distinct release keys still shared 275 of 1,869,644 internal random-number positions beyond the intended pairing. Twenty overlaps crossed acquisition and evaluation. This weakens the independence assumption. See the [overlap audit](frontier/legacy-overlaps.json) and [replication design](frontier/PLAN.md).

**Simulation edition.** The studio runs two virtual rigs. All recordings and measurements are synthetic. The hardware plans have not been physically tested.

[**Open the studio**](https://nazeeh111.github.io/Reshoot.blood/) · [Download the offline studio](https://nazeeh111.github.io/Reshoot.blood/v0.1.0/) · [Play the guided example](https://nazeeh111.github.io/Reshoot.blood/#demo) · [Browse the benchmark](https://nazeeh111.github.io/Reshoot.blood/#study) · [Build the rig](hardware/README.md)

[![Rendered simulation. Both predictions lead to A. The measured marble trajectory crosses the lower optical gate B.](docs/replay.png)](https://nazeeh111.github.io/Reshoot.blood/#demo)

[Continuous replay, 26 seconds](https://nazeeh111.github.io/Reshoot.blood/v0.1.0/continuous-replay.mp4) · [Captions](experiments/grazing-contact/continuous-replay.vtt) · [Raw source](experiments/grazing-contact/source.mp4) · [Raw rerun](experiments/grazing-contact/rerun.mp4)

## Try the studio

The [single-file edition](https://nazeeh111.github.io/Reshoot.blood/offline.html) includes the camera clip, Blood engine and benchmark cases. Download it and open the HTML file in a current browser. To work from source, run this from the repository root with Node.js 22 or newer.

```sh
node tools/serve.mjs
```

Open [localhost](http://127.0.0.1:8731/). No package install, credentials or model downloads are required. You can also build one self-contained file with `node tools/standalone.mjs` and open `build/Reshoot.blood.html`.

1. Select **Play demo** for a guided replay of a recorded failure.
2. Pause the source. Drag the post vertically, press `[` or `]` or enter a Y coordinate in the inspector. The time marker records where you edited. The carriage moves before a new release.
3. Pick **Lock & run**. Compare the predictions to the recorded exit. Choose **Test 20 pairs** for a fresh test or **Use as source** to branch from a rerun.
4. Press **3** to search for a small reversal. Choose **Check both rigs** to test smaller eligible moves and recheck the first shared pass. Use **Export** to save the portable edit, locked take or trace samples.

## One missed collision

On simulated rig A, the original marble reached gate A. A **+1.25 mm** move made the marble miss the post and reach B. Impulse and Transfer map each assigned a lower bound above 99% to no change. Both assume the board is level from side to side. A slight sideways slope in the simulation changed the path.

| Tested edit | Fresh reversals on rig A | Fresh reversals on rig B |
| --- | ---: | ---: |
| +1.25 mm | 20/20 | 10/20 |
| +1.75 mm | 20/20 | 20/20 |

Each pair compares a fresh source and edit in randomized order. At least 19 of 20 pairs must flip from the predicted source gate to the opposite gate. With 0.25 mm spacing, +1.25 mm was the smallest passing edit on rig A. A follow-up sweep found +1.75 mm was the smallest that passed on both. The table uses new pairs after selection.

Try [a one-millimeter failure](https://nazeeh111.github.io/Reshoot.blood/#case=9-27) from the public study. Each of the 250 confirmed layouts has a source and an edited trajectory replayable from its saved random draws.

Inspect the [recorded edits, predictions and per-millisecond samples](experiments/grazing-contact/). Regenerate the experiment using `node tools/reel.mjs build/reel` in a fresh output directory.

## Benchmark

Each policy spent 15,360 simulated releases across ten paired campaigns. Every screening shot, failure and randomized repeat counts. Each layout can score once. Two wrong predictions without a gate change score zero.

| Collection policy | Confirmed layouts | Per 1,000 releases |
| --- | ---: | ---: |
| Drift bracket | 250 | 16.28 |
| Uncertainty sampling | 220 | 14.32 |
| Model disagreement | 199 | 12.96 |
| Random sweep | 116 | 7.55 |

Drift bracket uses three control releases to estimate sideways drift, leaves unpromising layouts early and then narrows the search around observed flips. Giving uncertainty sampling the same early screen brought it to 249 confirmed layouts. Most of the gain appears to come from screening. The [full results](benchmark/results/summary.json) also show rates including the 912 shared calibration rolls.

**Transfer was mixed.** We used each collection method’s data to train the same kind of classifier. After eight calibration releases on each of 240 unseen layouts, the model trained on Drift bracket data improved over the original frozen models on both rigs. Against the three equal-budget alternatives, its probability error was lower on rig B and higher on rig A. The difference against uncertainty sampling on B was inconclusive.

See [how scoring works](benchmark/README.md), [the research and limitations](docs/research.md) and [the locked protocol](benchmark/PROTOCOL.md). This command verifies the logs, reruns the searches, refits the classifiers and scores the held-out layouts.

```sh
node benchmark/verify.mjs benchmark/results --replay
```

## Build, measure and extend

- [Experiment format](experiments/format.md) and [JSON Schema](experiments/reshoot.schema.json). Share millimeters and timing instead of motor steps.
- [Hardware plans](hardware/README.md). A US$114 design estimate, two printable parts, a full-size drill template and a feedback replay port. The physical build is unverified.
- [Developing and reproducing results](docs/development.md). Run a study, audit a lock, change the simulator or regenerate the camera assets.

Try the command-line path in Node.js 22 or newer.

```sh
node tools/reshoot.mjs doctor
node tools/reshoot.mjs discover --seed 99
node tools/reshoot.mjs confirm build/discover-A-99/experiment.json --seed 99
node tools/reshoot.mjs minimum --seed 99
node hardware/check.mjs
```

## Source

Blood 0.0.25 implements the [timeline](src/timeline.blood), [compiler](src/compiler.blood), [controller](src/runtime.blood), [simulation](src/world.blood), [forecasts](src/forecast.blood) and [search score](src/search.blood). Browser and command-line tools share the compiled WebAssembly module. JavaScript handles the interface, recording, experiment orchestration and analysis. The camera assets come from an [original ray tracer](tools/scene/).

To change the engine, install [Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25), Clang with wasm32 support and `wasm-ld`. Run `sh tools/build.sh` from the root. Use `node --test tests/*.test.mjs` for the host checks. The benchmark lock intentionally detects changes to the original engine and protocol.

[Verification report](docs/verification.md) · [Contributing](CONTRIBUTING.md) · [Report a problem](https://github.com/nazeeh111/Reshoot.blood/issues)

Released under the [MIT License](LICENSE). See [notices](NOTICES.md) for the runtime and fonts.
