# Reshoot.blood

Pause a marble run, drag the red deflector and rerun the experiment. Two models commit to an outcome before each release. You can step through the result frame by frame, change rigs and test the same edit against fresh randomized controls.

**Simulation edition.** The apparatus, recordings, measurements and benchmark results here are synthetic. No physical trial has been run.

## Try the studio

With Node.js 22 or newer, run the following from the repository root.

```sh
node tools/serve.mjs
```

Open [localhost](http://127.0.0.1:8731/). No package install, credentials or model downloads are required. You can also build one self-contained file with `node tools/standalone.mjs` and open `build/Reshoot.blood.html`.

1. Select **Play demo** for a guided replay of a recorded failure.
2. Pause the source. Drag the post vertically, press **[** or **]** or enter a Y coordinate in the inspector. The time marker records where you edited. The carriage moves before a new release.
3. Pick **Lock & run**. Compare the predictions to the recorded exit. Choose **Test 20 pairs** for a fresh test.
4. Press **3** to search for a small reversal. Use **Export** to save the portable edit, locked take or trace samples.

## One missed collision

The source rolled into gate A. A **+1.25 mm** move made the marble miss the post and reach B. Impulse and Transfer map each assigned a lower bound above 99% to no change. Both assume a level transverse axis. The simulated board has a slight crossfall.

| Tested edit | Fresh pairs flipped on A | Fresh pairs flipped on B |
| --- | ---: | ---: |
| +1.25 mm | 20/20 | 10/20 |
| +1.75 mm | 20/20 | 20/20 |

The smaller edit was the first pass on A in a separate finite-grid audit. The larger one was the first shared pass in a follow-up sweep. A pass requires 19 of 20 matched reversals. A new set of pairs produced the figures above. These are grid-specific results.

Inspect the [recorded edits, predictions and per-millisecond samples](experiments/grazing-contact/). Regenerate the experiment using `node tools/reel.mjs build/reel` in a fresh output directory.

## Benchmark

Each policy spent 15,360 simulated releases across ten paired campaigns. Every screening shot, failure and randomized repeat counts. Each layout can score once.

| Collection policy | Confirmed layouts | Per 1,000 releases |
| --- | ---: | ---: |
| Drift bracket | 250 | 16.28 |
| Uncertainty sampling | 220 | 14.32 |
| Model disagreement | 199 | 12.96 |
| Random sweep | 116 | 7.55 |

With the same early screening step, uncertainty sampling reached 249. That comparison leaves little evidence of a yield advantage from ranking alone. The common calibration set used 912 additional rolls. All seven policies and the inclusive rates are in the [results](benchmark/results/summary.json).

**Transfer was mixed.** The classifier trained on Drift bracket data improved over the frozen ensemble on 240 unseen layouts on both builds. Compared with the three equal-budget alternatives, it had lower Brier loss on B and higher loss on A. The difference against uncertainty on B was inconclusive.

Read the [locked protocol](benchmark/PROTOCOL.md). To check the published ledgers, rerun each acquisition, refit the classifiers and score the holdout set, run the following.

```sh
node benchmark/verify.mjs benchmark/results --replay
```

## Source

Blood 0.0.25 implements the [timeline](src/timeline.blood), [compiler](src/compiler.blood), [controller](src/runtime.blood), [simulation](src/world.blood), [forecasts](src/forecast.blood) and [search score](src/search.blood). Browser and command-line tools share the compiled WebAssembly module. JavaScript handles the interface, recording, experiment orchestration and analysis. The camera assets come from an [original ray tracer](tools/scene/).

To change the engine, install [Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25), Clang with wasm32 support and `wasm-ld`. Run `sh tools/build.sh` from the root. Use `node --test tests/*.test.mjs` for the host checks. The benchmark lock intentionally detects changes to the original engine and protocol.

Released under the [MIT License](LICENSE). See [notices](NOTICES.md) for the runtime and fonts.
