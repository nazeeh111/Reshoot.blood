# Which apparently harmless edits expose a shared failure?

**Randomness correction for version 0.1.** All original logs replay exactly. Distinct release keys still shared 275 of 1,869,644 internal random-number positions beyond the intended pairing. Twenty overlaps crossed acquisition and evaluation. This weakens the independence assumption. See the [overlap audit](../frontier/legacy-overlaps.json) and [replication design](../frontier/PLAN.md).

A marble just grazes a cylindrical post. Two predictors expect a small motion of the post to preserve the exit. A sideways drift of only a few millimeters can remove the collision altogether. The prediction error is easy to localize, easy to measure and expensive to verify if every measurement needs another release.

Reshoot studies this question in a **simulation**. It has no physical data and makes no performance claim about a named foundation model. The results concern its two small, deliberately interpretable forecasters, a specified family of layout perturbations and a separate numerical simulator. This document explains the design choices. The [analysis plan](../benchmark/PROTOCOL.md) and [code fingerprints](../benchmark/results/lock.json) were frozen before the held-out run.

## Research that shaped the experiment

| Prior work | How it affects this design |
| --- | --- |
| [V-JEPA 2](https://arxiv.org/abs/2506.09985) and [Cosmos Policy](https://arxiv.org/abs/2601.16163) | Action-conditioned latent predictions and video-based planning suggest comparing futures for multiple commands from a shared prefix. This experiment makes the action a physical displacement. The primary output is an exit probability that can be scored without a video judge. |
| [What-If World](https://arxiv.org/abs/2605.27589) | A plausible single rollout can conceal failure to respond to a changed detail. Preserve the layout, intervene on one position and score the difference between paired outcomes. |
| [TwinTrial](https://arxiv.org/abs/2612.26425) | Aggregate policy rankings can look good while individual rollouts disagree. Retain every paired decision, compare it to within-build variability, and publish clean, high-confidence mistakes. This is a recent preprint. |
| [Cost-aware discovery of contextual failures](https://proceedings.mlr.press/v305/parashar25a.html) | Treat expensive experiments as the limiting resource. Count calibration, abandoned searches, negative screens and randomized confirmation attempts explicitly. Limit credit for repeated failures in one context. |
| [Active learning and predictive information gain](https://proceedings.mlr.press/v206/bickfordsmith23a.html) and [adaptive online experimental design](https://proceedings.mlr.press/v235/elahi24a.html) | High information gain can target a different objective than the one the user values. Use entropy and committee divergence as controls, then measure the intervention's downstream predictive value separately. |
| [SIMPLER](https://proceedings.mlr.press/v270/li25c.html) and [RoboArena](https://arxiv.org/abs/2506.18123) | Simulator-to-reality correspondence needs evidence. Separate location-specific calibration from the shared command. Preserve site differences and demand replication before interpreting a simulation finding as physical. |

These works motivate choices. No model checkpoint, score or training video from those projects is bundled here. A broad novelty claim would require a more exhaustive survey. The proposed contribution is a specific combination of pre-impact residual transport, early site screening, cost-aware contraction and held-out paired validation.

## Dynamics and two distinct errors

The [simulator](../src/world.blood) integrates position and velocity every millisecond on a tilted plane. It resolves normal and capped tangential impulses at a circular post and restitution at the rails. The outcome is the marble center's Y coordinate at X = 410 mm relative to the gate split. Sensors measure the trajectory near X = 144 mm, before the earliest possible post contact. Timing jitter, release and post errors, crossfall, contact properties and the velocity readout vary across releases or sites. This reduced model omits explicit sphere spin, rolling-slip transitions, true camera noise and lens distortion, motor backlash hysteresis, contact deformation and thermal drift. A synthetic camera draws the sampled motion. It cannot validate the dynamics.

[Impulse](../src/forecast.blood) uses analytic rigid impact. [Transfer map](../tools/fit-map.mjs) learns a piecewise-linear response map from 912 reference rolls on a level build. Both use fixed uncertainty models. Their lower bound for a common gate is the larger of zero, p + q − 1 and 1 − p − q, where p and q predict gate A on the two arms. Both omit the transverse mismatch intentionally. Confidence here means a model's numerical assertion. It does not guarantee calibration. A shared blind spot is central to the task.

The [search](../studio/search.mjs) gets a *measurement* that the frozen predictors have not seen. For approach time t, position error y and lateral speed v, infer a constant lateral acceleration of 2(vt − y)/t². Propagate it to the post, estimate repeat scatter and shift each model's **search copy** over five plausible errors. Prefer an edit with a safe signed distance to the opposite side of the gate, stopping the reward for excess margin and penalizing distance. The forecast used for scoring stays untouched. The last phase contracts an observed miss/flip bracket on the eligible grid and subjects a candidate to 20 new randomized pairs.

This is a comparison of acquisition policies under equal release budgets. The pilot and ranking can both matter. Published ledgers allow an independent investigator to test whether the result changes with different assumptions. The original program makes a local commitment before observing outcomes. Hashes detect changed inputs and record order, without proving a third-party timestamp.

## Held-out failures per release

[Source freeze](https://github.com/nazeeh111/Reshoot.blood/commit/6f45c85fdd26d064ab44906a85963aba8bc407d8) · [Measurements](../benchmark/results/) · [Paired campaign records](../benchmark/results/campaigns.json) · [Analysis](../benchmark/analysis.mjs)

Each row used 10 × 1,536 simulated releases. The first rate charges every acquisition release. The second includes the shared 912-shot reference experiment once per policy. The same scene, arm, stage and replicate reuse noise across policies. The seven budgets sum to 107,520 charged acquisition releases. Shared draws make them paired observations.

| Policy | Confirmed / attempted | Per 1,000 | With reference | Median mm | Drift minus comparator, 95% interval per 1,000 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drift bracket | 250 / 258 | 16.28 | 15.36 | 8.25 | — |
| Random sweep | 116 / 127 | 7.55 | 7.13 | 8.25 | 7.88 to 9.44 |
| Uncertainty | 220 / 231 | 14.32 | 13.52 | 8.75 | 1.50 to 2.41 |
| Disagreement | 199 / 209 | 12.96 | 12.23 | 8.50 | 2.73 to 3.91 |
| Smallest first | 0 / 1 | 0.00 | 0.00 | — | 15.89 to 16.67 |
| Pilot + uncertainty | 249 / 255 | 16.21 | 15.30 | 8.75 | −0.20 to 0.33 |
| Drift without pilot | 230 / 241 | 14.97 | 14.13 | 8.25 | 1.04 to 1.56 |

The three planned contrasts each had raw two-sided sign-flip p = 0.001953125 and Holm-adjusted p = 0.005859375, under campaign-difference symmetry. Percentile intervals resample ten matched campaigns, so tails are coarse. The three ablations are descriptive. The near-tie with pilot + uncertainty is important. Much of the advantage appears to come from abandoning unpromising sites earlier. There is little evidence in these data of a separate discovery-rate advantage for the ranking step. The mean successful distance was 7.487 mm for Drift and 7.276 mm for random. Yield and minimum edit size are different objectives.

The 1.25 mm example is deliberately small and was used during design. It does not count as evidence of typical search distance. [Inspect the separate distance audit](../experiments/grazing-contact/README.md). Out of the first 305 proposed transfer layouts, three were excluded by the additional confidence-at-source condition even with sufficient other eligible targets.

## Does discovery data teach a better model?

All fits use the same [regularized logistic model](../studio/learning.mjs), fitted on post-control observations. At test time eight source releases supply pre-contact calibration features before forecasting an edited release. The split contains 240 new layouts on A and the corresponding layouts on the altered simulated B, each with 16 edited targets and three fresh outcomes. The evaluation bill is 26,880 additional releases including controls. Layout membership, model weights, held-out predictions and losses are recorded separately.

| Training data | Unique training settings | Brier A | Brier B | Accuracy A | Accuracy B |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frozen pair, mean probability | — | 0.095052 | 0.081306 | 90.36% | 91.74% |
| Drift bracket | 699 | 0.010364 | 0.012573 | 98.68% | 98.39% |
| Drift, confirmed sites only | 549 | 0.011410 | 0.013054 | 98.53% | 98.27% |
| Random sweep | 3,078 | 0.009756 | 0.013378 | 98.72% | 98.26% |
| Uncertainty | 1,455 | 0.009601 | 0.012960 | 98.72% | 98.35% |
| Disagreement | 1,789 | 0.009451 | 0.014262 | 98.75% | 98.25% |
| Pilot + uncertainty | 929 | 0.009470 | 0.012439 | 98.77% | 98.41% |

**The equal-budget transfer result depends on the rig.** Drift data gave lower Brier loss than all three primary collectors on B. On A each had lower loss than Drift. The B interval for improvement over uncertainty includes zero (−0.000249 to 0.001028). The B interval against random barely excludes zero (0.000004 to 0.001646) and these secondary comparisons have no multiple-comparison adjustment. The pilot + uncertainty fit slightly outscored Drift on both builds. Intervals are conditional on fitted weights and do not capture variation from retraining. See [all results](../benchmark/results/summary.json).

The large gain relative to the frozen pair includes the benefit of new pre-contact measurements. Only the collector-to-collector comparisons isolate collection strategy at matched nominal cost. Repeated discoveries concentrate data around specific boundaries, while broad exploration supplies more distinct settings. That explanation remains a hypothesis.

## Independent reproduction

Run `node benchmark/verify.mjs benchmark/results --replay` with Node 22 or newer. This checks the lock, decompressed SHA-256 chains and full command identities, reconstructs paired order and outcomes, re-executes policies and refits the classifiers. The original verification counted 1,452 distinct training layouts, 240 unseen layouts, 66,773 distinct draw keys and 67,627 intentional reuses. No independent laboratory has replicated these results.

A real study should add a second builder, a neutral timestamp witness, blinded video adjudication, measured misses and calibration drift, operator and day blocking and a separate optical error budget. The software does not silently treat physical observations as more simulated evidence.
