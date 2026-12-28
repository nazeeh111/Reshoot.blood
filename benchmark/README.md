# Reading the benchmark

**Randomness correction for version 0.1.** All original logs replay exactly. Distinct release keys still shared 275 of 1,869,644 internal random-number positions beyond the intended pairing. Twenty overlaps crossed acquisition and evaluation. This weakens the independence assumption. See the [overlap audit](../frontier/legacy-overlaps.json) and [replication design](../frontier/PLAN.md).

The unit of discovery is one layout where a small edit **repeatedly changes which gate the marble reaches**. All releases are simulated. The two gates are outcomes. The two rigs are different simulated builds that can each produce either outcome.

## Why one wrong prediction is insufficient

Suppose both models predict gate A before and after an edit.

| Source gate | Edited gate | What this pair establishes |
| --- | --- | --- |
| A | A | Neither model missed the outcome |
| A | B | The edit reversed the recorded outcome in the predicted direction of failure |
| B | B | Both models missed both outcomes. The outcome stayed the same |
| B | A | The outcome changed in the reverse direction |
| Missing | Either | The pair is incomplete |

Only the second row contributes a forward reversal here. Reverse the gate names if the forecast was B. Every candidate needs fresh confirmation after screening. The pass rule requires at least 19 forward reversals in 20 complete randomized pairs. Every pair costs two releases. A pass is evidence of a directional change under the test assumptions. It does not estimate the population success probability to within five percentage points.

## How to read the numbers

- **Confidence floor.** For each model, the two forecasts must leave at most ten percentage points of combined error probability for the proposed common gate. The cutoffs are applied to the model’s own probabilities. In the source screen each model has to put at least 95% on the original gate.
- **Failures per 1,000.** Divide the number of different confirmed layouts by the charged releases, then multiply by 1,000. Drift bracket found 250 in 15,360. That gives 16.28 after rounding. Include the 912 shared reference rolls once and the rate becomes 15.36.
- **Median move.** Half the successful edits are smaller than or equal to this distance and half are larger than or equal to it. The benchmark optimizes discovery within a budget. The example’s exhaustive minimum check is a separate experiment.
- **Brier loss.** Assign gate A a value of one and gate B zero. Square the difference between the probability of A and this value, then average. A prediction of 0.9 costs 0.01 when A happens and 0.81 when B happens. Lower is better.
- **Paired intervals.** Each method faces the same sequence of proposed layouts. The analysis resamples whole matched campaigns for discovery and whole test layouts for transfer. An improvement interval that crosses zero leaves the direction uncertain. Intervals on the transferred models condition on the fitted weights.
- **Holm p.** The three planned comparisons use sign flips of the campaign differences. With the null assumptions in the protocol, the p-value describes how often differences at least as extreme would occur. Holm's adjustment accounts for testing three comparisons. Other comparisons are descriptive. No physical inference follows from these simulation scores.

## Where to look

| File | What it contains |
| --- | --- |
| [Protocol](PROTOCOL.md) and [settings](protocol.json) | Cost, selection, statistics and seeds, recorded before the test |
| [Lock](results/lock.json) | SHA-256 fingerprints for the code, settings and numerical module |
| [Reference data](reference.csv) | Calibration data for the transfer map |
| [Campaigns](results/campaigns.json) | Per-campaign costs, outcomes and signed distances |
| [Raw acquisition records](results/drift.jsonl.gz) | Original ordered events for Drift bracket. The other six files use the same schema |
| [Fitted weights](results/weights.json) | Feature names, fitted coefficients and training sample counts |
| [Raw evaluation records](results/holdout.jsonl.gz) | Calibration releases, test predictions and sensor readouts |
| [Held-out scores](results/held-out.json) | Loss per unseen layout, method and simulated build |
| [Summary](results/summary.json) | All rates, differences, intervals and ledger hashes |

Use `node benchmark/verify.mjs benchmark/results --replay` from the repository root to regenerate the original event stream. See the [comparison and limitations](../docs/research.md) for interpretation. To evaluate a proposed policy, choose a new namespace for development and an independent test split. The published seeds are visible and can no longer serve as a hidden test for further tuning.
