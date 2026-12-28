# Transferring a model when impact response varies less

The original one-probe model helped on the simulated C2 rig and lost to random collection on B. **Can an estimator that measures how much contact varies repair that reversal?** On 320 fresh layouts, the updated Contrast predictor had lower squared probability error than all three requested baselines on both installations. On B it also made **more confident mistakes**. The two findings matter together.

[Interactive comparison](https://nazeeh111.github.io/Reshoot.blood/#transfer) · [Protocol](PLAN.md) · [Frozen model](results/model.json) · [Every forecast](results/predictions.json.gz) · [Outcomes](results/outcomes.json.gz) · [Layout scores](results/layouts.json.gz) · [Summary](results/summary.json)

These are simulations of a narrow task. Training, model development, calibration and evaluation are separate. Existing public C2 and B layouts informed model development. The [earlier unfavorable comparison](../frontier/README.md) remains a result of the original method.

## What changed

Suppose the measured marble missed the post. One explanation is a different contact response. Another is that this particular marble arrived slightly off course. We first estimate the launch and position error on the actual diagnostic using the approach line, velocity, timing and post readout. We then turn the measured deviation from the expected free path into a provisional offset in millimeters. A miss constrains one side of that estimate. A large bounce can be ambiguous.

Next we estimate the typical offset and the spread of responses for each installation. We use 64 separate calibration layouts with eight controls and one diagnostic each. We can see the **diagnostic outcome** but never the scored command on those layouts. The calibration group is shared across subsequent tests of one policy. Each policy has its own observations. No input names the simulator, sleeve or hidden response.

When offsets vary widely, the individual observation carries more weight. When the offsets cluster tightly, the model moves its estimate toward the group mean. This is a working approximation to empirical Bayes shrinkage. It is not a measurement of physical compliance or a calibrated posterior. A regularized logistic regression with three coefficients predicts the chance of changing the nominal gate. No model retrains on the destination.

| Contrast estimate | C2 | B |
| --- | ---: | ---: |
| Usable calibration setups, out of 64 | 57 | 64 |
| Working mean | −0.101 mm | −0.153 mm |
| Working spread | 0.637 mm | 0.070 mm |
| Nominal weight on local offset for a clear reading | 96.0% | 22.5% |

The [estimator](estimator.mjs) discounts likely rebounds and ignores local estimates far from the intended contact range. The effective calibration counts for Contrast, random, uncertainty, disagreement, binary information gain, drift and another control were 57, 15, 20, 20, 63, 34 and 0 on C2. They were 64, 26, 36, 36, 64, 36 and 0 on B. Only the extra-control policy fell back to the fixed default. The uncorrected ablation had 58 and 64 usable setups.

## Prospective results

Each policy used **30,720 C1 training releases**, then **14,976 releases per installation** including calibration, one probe and eight controls at each scored layout, and 11,520 scored releases. All methods used the same commands for evaluation. One C2 surface was sampled per layout. Across both installations the simulator executed 32,757 distinct releases, sharing identical commands, controls and targets where intended.

Brier loss is the mean squared difference between predicted probability and the observed zero-or-one gate change. Lower is better. A confident miss is a wrong gate prediction with at least 90% confidence. Counts below use every scored release.

| Collection and matching estimator | C2 Brier | C2 accuracy | C2 confident misses | B Brier | B accuracy | B confident misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Contrast | **0.01505** | 97.96% | 19 | **0.02464** | 96.55% | 38 |
| Random | 0.05846 | 91.68% | 218 | 0.03049 | 96.57% | 2 |
| Uncertainty | 0.06225 | 91.55% | 309 | 0.02982 | 96.55% | 3 |
| Disagreement | 0.06225 | 91.55% | 309 | 0.02982 | 96.55% | 3 |
| Binary information gain | 0.01657 | 97.59% | 14 | 0.02546 | 96.42% | 38 |
| Drift bracket score | 0.02962 | 96.04% | 122 | 0.02511 | 96.55% | 19 |
| Another control | 0.07144 | 88.89% | 120 | 0.03401 | 96.35% | 3 |

On B the comparable accuracies conceal different behavior. Contrast gave fewer large probability penalties on average but crossed the confident-error threshold more often than random and uncertainty. The primary endpoint was probability error. These results do not establish a best method for applications where a confident miss carries a special cost.

### Six prespecified contrasts

Values below are baseline Brier loss minus Contrast Brier loss. Positive values favor Contrast. Each 95% interval resamples 320 whole layouts 4,000 times, conditional on the fitted weights and calibration group.

| Installation | Baseline | Mean gain | Paired interval |
| --- | --- | ---: | ---: |
| C2 | Random | 0.04341 | 0.03921 to 0.04775 |
| C2 | Uncertainty | 0.04719 | 0.04139 to 0.05319 |
| C2 | Disagreement | 0.04719 | 0.04147 to 0.05307 |
| B | Random | 0.00585 | 0.00514 to 0.00656 |
| B | Uncertainty | 0.00519 | 0.00448 to 0.00585 |
| B | Disagreement | 0.00519 | 0.00449 to 0.00586 |

Each Holm-adjusted two-sided p-value was 0.0001831 from the 65,536 sign assignments of 16 layout blocks. This assumes independent sign-symmetric differences under the null. Uncertainty and disagreement produced identical aggregate scores and are dependent. Their slightly different bootstrap endpoints reflect resampling draws. These tests do not quantify variation across independent training campaigns, calibration populations or physical laboratories.

## Separating the effects

| Contrast variant, same target releases | C2 Brier | B Brier |
| --- | ---: | ---: |
| Earlier model applied to these layouts | 0.01797 | 0.03749 |
| Updated model with fixed prior | 0.01502 | 0.02789 |
| Updated model with calibration group | 0.01505 | 0.02464 |
| Updated model, confirmed sites only | 0.01510 | 0.02457 |
| Without the per-probe motion correction | 0.01602 | 0.02661 |
| Random fit given the same Contrast inputs | 0.02023 | 0.03045 |
| Uncertainty fit given the same Contrast inputs | 0.01975 | 0.02997 |

Pooling itself lowered loss on B by 0.00325 and slightly increased it on C2 by 0.00003. Much of the gain against the earlier model predates pooling. Holding the test information fixed reduced the gap against random on C2. On B the training difference persisted even with the same probe. These are descriptive comparisons.

The confirmed-only fit uses 447 confirmed sites with four commands each, including three disjoint support commands per site. It pays the same collection budget as the full model. The very small difference between the two fits does not establish a benefit from filtering.

## Reproduce or audit

The [model and protocol commit](https://github.com/nazeeh111/Reshoot.blood/commit/5aa952d8a88b2017d1762c0ade4b9f020f336aaf) was checked on GitHub before calibration. The [forecast commit](https://github.com/nazeeh111/Reshoot.blood/commit/191bde7246e538188ab2403d0ca1572bc72e8997) was checked before scoring. Local receipts record the [model](results/model-publication.json) and [forecast](results/predictions-publication.json) checks. This is an inspectable version sequence in an open simulator, without a blind third-party evaluator.

```sh
python3 -B adapt/recount.py
node adapt/run.mjs verify adapt/results
```

The first command uses only the Python standard library. It checks the public file identities, input hashes, test coverage, control eligibility, disjoint releases, paired scores and six sign-randomization tests. It reads the committed probabilities and gates directly. The Node.js verifier additionally refits every model and replays every simulated release and bootstrap resample. Reproduce in a fresh folder without GitHub credentials using the following.

```sh
mkdir -p build
node adapt/run.mjs train build/transfer
node adapt/run.mjs forecast build/transfer
node adapt/run.mjs score build/transfer
node adapt/run.mjs verify build/transfer
```

Use `node adapt/run.mjs recover build/transfer` for incomplete score outputs after the full prediction commitment exists. This verifies existing bytes against deterministic replay, then fills missing results. It refuses a mismatch.

## Related work

[BayesSim](https://arxiv.org/abs/1906.01728) studies inference over simulator parameters from trajectories. [Dynamics randomization for robot control](https://arxiv.org/abs/1710.06537) motivates evaluating different dynamics despite similar geometry. [Same Look, Different Physics](https://arxiv.org/abs/2612.07122) uses interactions to identify hidden object properties. [Empirical Bayes estimation](https://academic.oup.com/biomet/article-abstract/59/2/335/325580) provides a statistical precedent for learning how much to share across observations. The offset approximation and calibration experiment here are specific to this apparatus. No claim of general superiority or priority is intended.
