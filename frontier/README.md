# What could the camera never have told us?

Two simulated contact surfaces are indistinguishable until the marble touches the post. In the held-out experiment, **1,877 of 8,640 paired tests reached different gates** even though their source histories matched. One diagnostic release per surface lowered squared probability error from 0.06670 for a no-update control to 0.01848. When we deliberately swapped the two observations the error rose to 0.19993.

[Try layout 29](https://nazeeh111.github.io/Reshoot.blood/#lab) · [Explore the scores](https://nazeeh111.github.io/Reshoot.blood/#study) · [View the frozen design](https://github.com/nazeeh111/Reshoot.blood/tree/twin-study-v1/frontier) · [Submit predictions](CHALLENGE.md)

[![Two matching simulated boards receive the same command. The first bearing rolls to B and the second deflects to A.](../docs/twins.png)](../experiments/hidden-contact/README.md)

All measurements come from simulation. The camera films render measured trajectories. The model consumes coordinates, timing and geometry. It does not infer depth or contact from raw pixels. This study did not test a foundation model, a physical target or an independently built rig.

Two follow-ups test different weaknesses. [The diagnostic comparison](../experiments/probe-choice/README.md) repeats a learned-model failure after changing only the diagnostic command on a selected setup. [The optical transfer study](../optics/transfer/README.md) supplies probe observations from compressed movies before forecasting untried commands. Their measurements and costs are separate from the comparisons below.

[A subsequent transfer study](../adapt/README.md) corrected for diagnostic motion and estimated population spread from calibration setups. It lowered squared probability loss on a fresh B sample while making more confident mistakes than random. It is a separate evaluation and does not replace these results.

## What is identified

The [protocol](PLAN.md) and implementation were tagged [before the full run](https://github.com/nazeeh111/Reshoot.blood/commit/442bf875af476c49f09970d160eb88ee7b648310). The [weight file](results/models.json) was saved and hashed before the transfer evaluation. The [lock](results/lock.json) binds the files. Public Git history provides an inspectable sequence of versions. These are not blinded third-party tests.

The source misses the post under every allowed C disturbance. Its path and appearance are identical for the two hidden responses. On a pair with different outcomes, any common probability incurs a mean squared error of at least 0.25. The best common answer for that pair would be 0.5. Averaging that constraint over **all** matched cases gives an empirical lower bound of **0.0543113** for any predictions constrained to agree within pairs. The two calibrated forecasts can differ because each sees a new measurement. They beat this bound by 0.03583 on average, with a paired 95% bootstrap interval of 0.03422 to 0.03743, conditional on the fitted model.

This is a deliberately constructed information limit. It applies only to identical forecasts on these source pairs. A real surface could reveal material through texture, sound, deformation or earlier contact. Changing the measurement changes the question. The demonstration was selected for clarity after analysis. It is documented [with the selection rule](../experiments/hidden-contact/README.md).

## Acquisition at equal cost

C1 contains 256 layouts with two material responses each. Every method sees every layout, receives eight controls and one diagnostic, nominates one different edit and pays for 24 fresh randomized pairs plus three disjoint support releases. All methods spend 30,720 simulated releases. A confirmation requires 23 of the 24 pairs to reverse in the expected direction. The reference forecasters must both confidently predict an unchanged gate.

| Diagnostic policy | Confirmed out of 512 | Mean successful move | Mean motion credit |
| --- | ---: | ---: | ---: |
| Contrast probe | 447 | 9.017 mm | 2.822 |
| Binary information gain | 447 | 9.052 mm | 2.792 |
| Drift bracket score | 447 | 9.180 mm | 2.681 |
| Random probe | 447 | 9.386 mm | 2.500 |
| Uncertainty | 447 | 9.469 mm | 2.428 |
| Disagreement | 447 | 9.469 mm | 2.428 |
| Another control, no update | 447 | 9.474 mm | 2.424 |
| Same probe, gate only | 412 | 9.208 mm | 2.448 |

**The gain was in motion, with no increase in discovery count over the primary controls.** Motion credit is 12.25 minus the absolute move in millimeters when confirmed, zero otherwise. The mean advantage over random was 0.322 mm of credit per attempted site (95% interval 0.285 to 0.360). Against uncertainty it was 0.395 (0.357 to 0.433). The criterion favors short edits and charges a miss one step beyond the maximum search radius. It does not certify minimality.

Contrast approximates the value of measuring a specific post position by the expected reduction in squared prediction error on *other* commands. A nine-point prior covers effective compliance. Six bins approximate the optical exit response. The binary-information comparator uses a two-bin design criterion and **retains the measured coordinate** for inference. The gate-only ablation instead takes the Contrast command and discards the exit coordinate. These two comparisons separate probe selection from measurement precision. See [calibration and ranking](../studio/probing.mjs) and [per-world records](results/training.json).

## Predicting a different command

The learner fits a logistic gate probability and six cross-track positions at stations between the post and exit. Eight controls and a single measured probe precede each test. The scored commands lie on a disjoint half-millimeter grid. C2 changes the response, lateral slope, actuation, noise and restitution. The original B simulator uses the very same new layouts with a different model of impact and no hidden twin.

| Fit and matching test probe | C2 Brier | C2 accuracy | C2 path error | B Brier |
| --- | ---: | ---: | ---: | ---: |
| Contrast | 0.01848 | 97.50% | 4.18 mm | 0.03755 |
| Contrast from confirmed sites | 0.01890 | 97.48% | 4.20 mm | 0.03979 |
| Binary information gain | 0.01780 | 97.48% | 3.81 mm | 0.04106 |
| Gate only | 0.02676 | 95.98% | 6.14 mm | 0.04476 |
| Drift bracket score | 0.04134 | 94.44% | 8.14 mm | 0.03081 |
| Random | 0.05800 | 91.34% | 10.29 mm | 0.03052 |
| Uncertainty | 0.05782 | 90.97% | 10.66 mm | 0.02943 |
| Disagreement | 0.05782 | 90.97% | 10.66 mm | 0.02943 |
| Another control, no update | 0.06670 | 89.14% | 11.51 mm | 0.03058 |

Lower Brier means smaller squared probability error. Path error is the root mean square in millimeters over six stations. All fits use the same [model family](../studio/motion.mjs). The confirmed-sites subset includes its three extra support commands. The public tables contain both held-out successes and failures.

- **C2.** Contrast reduced Brier loss by 0.03952 versus random (paired 95% interval 0.03631 to 0.04272) and 0.03934 versus uncertainty (0.03601 to 0.04255). The simpler binary-information design had the lowest observed loss. Its advantage over Contrast was inconclusive. Uncertainty and disagreement produced equal scores on these menus. They are not two independent replications.
- **Same test input.** Giving all fits the same Contrast observation narrowed the gap against the random fit to 0.00474 (0.00392 to 0.00557). With the same information, the random fit scored 0.02322 and the uncertainty fit 0.04795. This isolates training differences at a particular input distribution. Some methods rarely saw this kind of probe in training.
- **Shift to B.** The ranking reversed. The active method lost 0.00702 against random and 0.00811 against uncertainty. The intervals for both differences exclude zero. The diagnostic that helps distinguish sleeves can mislead a learner when that variation disappears. The experiment establishes the reversal, without isolating its cause.

There are 240 new test layouts. The joint evaluation executed 37,440 releases, including common controls and separate probe requests. One standalone C2 submission is charged 21,600 releases. The six planned comparisons cover C1 motion credit and C2 Brier against three baselines. Each Holm-adjusted two-sided sign-flip p-value was 0.0001831, assuming symmetry of independent block differences. Intervals resample whole layouts and hold the weights fixed. The ablations, original B stress test and comparison below are descriptive. [Full analysis](results/summary.json) · [Layout scores](results/layouts.json)

## How small is reproducible?

[Inspect the ordered audit](https://nazeeh111.github.io/Reshoot.blood/#bound). The question is now whether the probability of a correctly directed **paired** flip exceeds 90% on each simulated build. A 19-of-20 screen alone cannot establish this. A sequence of tests rules out smaller commands, while a separate error budget is spent on entering a fresh upper-endpoint test. It is valid to stop early under the stated sampling assumptions. The method makes no monotonicity assumption about post motion.

On the original grazing layout, the 95% interval is **1.50 to 1.75 mm**. At +1.50 mm the B sample had 940 flips in 1,024 pairs. That was still insufficient to cross the sequential evidence threshold. At +1.75 mm both builds crossed, followed by 20 of 20 fresh reversals on each. The audit used 2,818 releases. [Every pair](results/grazing.json)

On 48 prespecified cases sampled from the 250 original successes, the ordered procedure resolved 33 exact magnitudes, 9 intervals, 3 open bounds and 3 empty sets. Uniform error allocation resolved 28 exact magnitudes, 12 intervals, 5 open bounds and 3 empty sets. The ordered method spent 86,022 releases versus 119,078, a reduction of **27.8%**. The mean saving was 689 per layout (paired interval 532 to 859). Of 42 supported upper witnesses, 40 also passed the short recheck. Coverage is per audit under the stable-draw assumption. The sample is enriched for earlier successes. [Paired costs and outcomes](results/certificates.json)

## Correction to the first study

Version 0.1 checked distinct seeds. Its generator advances each state by the same fixed increment. Two differently seeded streams can therefore use overlapping internal positions. After collapsing the intentional shared release keys, the [audit](legacy-check.mjs) found **275 repeated positions out of 1,869,644**, involving 41 pairs of streams. Twenty crossed acquisition and evaluation. This is a count of repeated generator positions, not 275 duplicated trials. It covers release perturbations and camera readouts. The original scores reproduce exactly but the independence assumption is weakened.

The [replication](replication.mjs) assigns separate bounded blocks to dynamics, tracking and order, retaining the original scene stream, command rules and learning procedure. Each policy again spent 15,360 releases. The seven searches and evaluation used 134,400 releases altogether.

| Policy | Original | Separate streams | Per 1,000 in replication |
| --- | ---: | ---: | ---: |
| Drift bracket | 250 | 246 | 16.02 |
| Random sweep | 116 | 120 | 7.81 |
| Uncertainty | 220 | 219 | 14.26 |
| Disagreement | 199 | 194 | 12.63 |
| Pilot and uncertainty | 249 | 250 | 16.28 |
| Drift without pilot | 230 | 227 | 14.78 |
| Smallest first | 0 | 0 | 0 |

The discovery advantage over the three standard comparisons survived. Early screening plus uncertainty remained competitive. Its margin over Drift is inconclusive. The repeat-trained Drift fit on B scored 0.01307 against random’s 0.01269. That difference is inconclusive as well. **No blanket model-transfer advantage follows.** [Overlap records](legacy-overlaps.json) · [Replicated scores](replication/summary.json)

## Reproduce

Use Node.js 22 or newer at the repository root. No packages or model credentials are needed.

```sh
node frontier/legacy-check.mjs
node benchmark/verify.mjs benchmark/results --replay
node frontier/replication.mjs frontier/replication --verify
node frontier/verify.mjs frontier/results --replay
node tools/certify.mjs --verify frontier/results/grazing.json
node tools/twins.mjs verify experiments/hidden-contact/twin.json
```

The [development guide](../docs/development.md) covers compilation, smoke runs, film regeneration and the original study. The external [submission exchange](CHALLENGE.md) accepts JSON. The file-backed ledgers preserve commands, frozen predictions, counterfactual pairing, sensor values, sampled paths and outcomes. The [ordered-audit ledger](results/bounds.jsonl.gz) also records every intermediate stopping decision. [Training ledger](results/discovery.jsonl.gz) · [Transfer ledger](results/transfer.jsonl.gz) · [Replication ledger](replication/repeat.jsonl.gz)

## Connections to prior work

These papers motivate the design. Their reported scores are not compared to this experiment. Several are recent preprints.

| Work | Decision in Reshoot |
| --- | --- |
| [Image-Space Physical Problem Solving](https://arxiv.org/abs/2612.35777) | Check a visual edit by executing its recovered command and comparing outcomes. Keep motion quality separate from final gate agreement. |
| [Same Look, Different Physics](https://arxiv.org/abs/2612.07122) | A close precedent for active identification of hidden properties in visually matching objects. Here the source movies match byte for byte. We score both a paired information limit and the value of one paid command on other positions. |
| [Observation bottlenecks in predictive world models](https://arxiv.org/abs/2610.02860) | Construct a physical ambiguity before rendering. Verify exact trajectory equality and test the information added by a paid observation. |
| [WorldPACE](https://arxiv.org/abs/2612.40834) and [WorldEcho](https://arxiv.org/abs/2608.24885) | Ground predictions in controlled action changes and measure state trajectories, including commands outside the demonstration. |
| [TwinTrial](https://arxiv.org/abs/2612.26425) and [SCAPE](https://arxiv.org/abs/2608.19425) | Keep per-scenario matching, a separate simulator and an explicit transfer failure. |
| [Coverage-aware active evaluation](https://arxiv.org/abs/2608.13719) and [nonmyopic active search](https://proceedings.mlr.press/v70/jiang17d.html) | Compare useful discoveries under fixed testing costs. Distinguish the cost of finding a failure from the value of a training set. |
| [Robust level sets](https://proceedings.mlr.press/v139/inatsu21a.html), [betting for bounded means](https://arxiv.org/abs/2010.09686), [confidence sequences](https://arxiv.org/abs/1810.08240) and [sequential multiple testing](https://arxiv.org/abs/1307.7667) | Define a probability threshold and use evidence that permits stopping. Protect a prefix of exclusions and a separately nominated upper witness. |
| [Splittable generators](https://gee.cs.oswego.edu/dl/papers/oopsla14.pdf) and [counter-based simulation](https://www.thesalmons.org/john/random123/) | Reserve disjoint generator positions and test their ownership, including camera draws. |

The specific probe, mechanical twins and two-ended procedure are proposals in this project. The information identity, regression methods, likelihood ratios and error-control principles are established tools. This work does not establish priority over all previous research.
