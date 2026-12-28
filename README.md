# Reshoot.blood

**Pause a recording. Drag the deflector. Run the edit.** Reshoot compiles the new position into a reset, calibrated motion, release and sensor schedule. Two models commit to their forecasts before the marble moves. Watch the next take beside the original, then check whether the change survives fresh randomized repeats.

[**Open the studio**](https://nazeeh111.github.io/Reshoot.blood/) · [Twin lab](https://nazeeh111.github.io/Reshoot.blood/#lab) · [Check footage](https://nazeeh111.github.io/Reshoot.blood/#optics) · [Download the studio](https://nazeeh111.github.io/Reshoot.blood/v0.2.0/) · [Transfer results](adapt/README.md) · [Benchmark](frontier/README.md) · [Hardware plans](hardware/README.md)

**Simulation edition.** All published recordings, measurements and results are synthetic. The [Blood controller](src/runtime.blood) runs against feedback and rejects unsafe or incomplete sequences. The M1 plans and timing assumptions have yet to be validated on a physical build. No motor is energized by this software.

[![Two identical-looking setups get the same test command. The first bearing reaches B, the second A. Rendered simulation.](docs/twins.png)](https://nazeeh111.github.io/Reshoot.blood/#lab)

[30-second replay](https://nazeeh111.github.io/Reshoot.blood/v0.2.0/twin-replay.mp4) · [English captions](experiments/hidden-contact/twin-replay.vtt) · [Raw camera streams and synchronized evidence](experiments/hidden-contact/) · [Replay the original failure](https://nazeeh111.github.io/Reshoot.blood/#demo)

## Three things to try

### 1. Make both reference models miss

Open [Grazing contact](https://nazeeh111.github.io/Reshoot.blood/#demo). The original reaches gate A. A **1.25 mm** edit sends the next marble to B. Both reference models give more than 99% probability to the gate staying unchanged. Their level-board assumption misses the transverse motion of this setup.

Pause and drag the red post, press `[` or `]` for 0.25 mm steps or type a target in the inspector. Choose **Lock & run**, then **Test 20 pairs**. Use **Use as source** to branch from a completed take. A paused frame chooses where you make an edit. The machine moves the post before the next release.

On the [recorded follow-up](experiments/grazing-contact/), 1.25 mm flipped 20 of 20 pairs on A and 10 of 20 on B. At 1.75 mm, both builds flipped 20 of 20. The [stricter probability audit](https://nazeeh111.github.io/Reshoot.blood/#bound) spent 2,818 simulated releases. Its 95% interval for the smallest eligible shared move was **1.50–1.75 mm**. The lower endpoint remains unresolved. The upper passed fresh rechecks on both builds. An observed 19/20 pass alone cannot establish a true reversal rate above 90%.

### 2. Make the learned model change its mind

[Open layout 29](https://nazeeh111.github.io/Reshoot.blood/#lab). Both source videos are identical down to the last byte. The marble never touches the post, so the recordings cannot reveal how it responds to contact. Choose **Run probe**, then **Lock & test**. Use **Contact** to magnify the impact, or step both cameras together. Compare these two verified replays of the very same test.

| First diagnostic | Learned probability of A on Twin 2 | Actual test |
| --- | ---: | --- |
| [27.75 mm](https://nazeeh111.github.io/Reshoot.blood/#replay=29,27.75,27,1,5e44725faca5e040e4be68fb009714a0971151821ea623820ce5712a1313fdfe) | 2.30% | A |
| [26.25 mm](https://nazeeh111.github.io/Reshoot.blood/#replay=29,26.25,27,1,86113683491eeed2ac4cc6fa38f130fdccf315e3cadbfe3eaaa20519d22afbf3) | 97.67% | A |

The diagnostic differs by 1.50 mm. The test stays at 27.00 mm. We chose this illustration after inspecting the earlier study, then published the [repeat design](experiments/probe-choice/PLAN.md) and [400 new forecasts](https://github.com/nazeeh111/Reshoot.blood/commit/8d4b136882e1a64ea424c3f29aec33cffdc8d877) before running the fresh scored pairs. The first choice led to a confident miss and the second to a confident correct answer in **84 of 100 blocks** on Twin 2. [Inspect all 100](https://nazeeh111.github.io/Reshoot.blood/#choice=1), including [a failed recovery](https://nazeeh111.github.io/Reshoot.blood/#choice=11). [Evidence and limits](experiments/probe-choice/)

### 3. Check what the pixels actually show

Open [the compressed clip](https://nazeeh111.github.io/Reshoot.blood/#clip=02-stress). The original reader tracks the marble in all 144 frames but cannot verify the clock or the exit indicator. Choose **Measure pixels**. The revised reader measures brightness for timing and uses the final color to confirm the exit. Export the feature series or choose **Edit setup** to fit an editable geometry and compare simulated reruns with the video.

On [24 new layouts](optics/transfer/README.md) the old reader abstained on all 48 compressed probe movies. The revised reader resolved all 48 correctly. Those measurements helped a C1 model predict a different position with **97.63% accuracy over 1,728 releases**. All 480 negative checks on altered feature series abstained. Inspect the [raw diagnostic films](optics/transfer/clips/) or the [forecast commit](https://github.com/nazeeh111/Reshoot.blood/commit/9e1396f251b21961dd9d0bc9f134a1071e084231).

The local reader knows the fixed M1 projection and gate split. An arbitrary movie or camera angle does not meet this calibration. Video never leaves the tab. [Original reader, compressed inputs, errors and open data](optics/README.md)

## What did the searches find?

Every paid release counts, including screening, failed proposals and fresh confirmations. The [replication](frontier/replication/summary.json) charged each method 15,360 simulated releases.

| Search policy | Confirmed layouts | Per 1,000 releases |
| --- | ---: | ---: |
| Drift bracket | **246** | **16.02** |
| Random sweep | 120 | 7.81 |
| Uncertainty | 219 | 14.26 |
| Disagreement | 194 | 12.63 |
| Pilot plus uncertainty | 250 | 16.28 |

The proposed search beat the three requested baselines on this simulation. The stronger pilot comparison was competitive. Its four-layout advantage over Drift bracket was inconclusive. In a [separate twin experiment](frontier/README.md), Contrast and the three primary comparisons each found 447 confirmed reversals out of 512. Contrast used shorter moves on average.

**Learning was sensitive to the destination.** After a paid probe on each held-out C2 setup, the Contrast model had 97.50% accuracy and a Brier loss of 0.01848. Brier loss is squared probability error. Lower is better. Random collection scored 0.05800. On the original B simulator, Contrast lost to random, 0.03755 versus 0.03052. The [interactive comparison](https://nazeeh111.github.io/Reshoot.blood/#study) separates the effect of training data from the information the model receives at test time. These predictors are purpose-built for the experiment. This is not a test of a foundation model.

**Fresh transfer test.** A revised estimator corrects for the launch and measured post offset on each probe. It also estimates response variation from 64 separate calibration setups. On [320 new layouts per apparatus](adapt/README.md), Contrast beat the three requested comparisons on probability error. On B its Brier loss was 0.02464 versus 0.03049 for random and 0.02982 for uncertainty or disagreement. Random had slightly higher accuracy and just 2 confident misses to Contrast’s 38. [Inspect the comparisons](https://nazeeh111.github.io/Reshoot.blood/#transfer) and [recount the 23,040 targets](adapt/recount.py).

**Version 0.1 correction.** The [original archive](benchmark/README.md) replays exactly. It reused 275 of 1,869,644 random-number positions beyond intended pairing, including 20 overlapping pairs across acquisition and evaluation. This weakens its independence assumption. We preserved every original record and [repeated the experiment with separate generator blocks](frontier/README.md). The [250-case visual catalog](https://nazeeh111.github.io/Reshoot.blood/#case=9-27) is the historical archive.

## Run from source

Use Node.js 22 or newer. No package installation, model download, account, camera or hardware is needed.

```sh
git clone https://github.com/nazeeh111/Reshoot.blood.git
cd Reshoot.blood
node tools/serve.mjs
```

Visit [the local studio](http://127.0.0.1:8731/). Press **⌘ / Ctrl K** for commands and **?** for shortcuts. Download the [single-file edition](https://nazeeh111.github.io/Reshoot.blood/offline.html) or build your own. Run `node tools/standalone.mjs` and open `build/Reshoot.blood.html`.

```sh
node tools/prove.mjs
node tools/prove.mjs --all
node tools/reshoot.mjs discover --seed 99
node tools/reshoot.mjs confirm build/discover-A-99/experiment.json --seed 99
node tools/reshoot.mjs minimum --seed 99
```

The first check verifies example receipts, control logs and recorded measurements. The second reruns all host tests and replays the numerical studies, including model fitting. A fresh video decode uses optional FFmpeg. See the [command guide](docs/development.md) and [verification report](docs/verification.md).

## Build and extend

- [Portable experiment](experiments/format.md) and [JSON Schema](experiments/reshoot.schema.json). A +1.75 mm move compiles to +70 steps on A and −140 on B. The document contains neither count.
- [M1 hardware](hardware/README.md). The US$114 design estimate includes two printable parts, drawings, a drill template, a feedback interface and a controller rehearsal. The physical design is untested.
- [Model challenge](frontier/CHALLENGE.md). Commit a probe and forecasts using only JSON. Recreate the reference score for 21,600 simulated releases.
- [Research, unfavorable results and related work](frontier/README.md). See the [first study](docs/research.md) for its assumptions and prior art.

Blood implements the [timeline](src/timeline.blood), [compiler](src/compiler.blood), [hardware state machine](src/runtime.blood), [first simulator](src/world.blood), [reference models](src/forecast.blood), [search score](src/search.blood), [second contact solver](lab/surface.blood), [sequential evidence](lab/bets.blood) and [camera features](optics/observe.blood). JavaScript handles the interface, recording, policies, fitting and orchestration. Both the browser and CLI run the same three WebAssembly modules. The [scene renderer](tools/scene/) produces the camera assets.

[Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/nazeeh111/Reshoot.blood/issues) · [MIT license](LICENSE) · [Notices](NOTICES.md)
