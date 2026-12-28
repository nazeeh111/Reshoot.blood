# A confident failure of the learned model

This is a targeted repeatability check on a case chosen after seeing the original outcomes. It is not a new test of generalization. A manual drag during interface testing moved the diagnostic from Y = 26.25 mm to 27.75 mm on simulated C2 layout 29. On that public repetition the two new diagnostic readouts matched. The learned model then gave the same 2.30% probability of a switch to A in both worlds. Yet on the target command at Y = 27.00 mm, the second twin reached A. The original reference models also expected B to persist. With the original diagnostic, the same learner gave the second twin 97.67% probability of A.

The scientific question concerns the **whole sequence**. If the calibration, diagnostic and test are all acquired again, how often does one command lead to a confident mistake that the other diagnostic would have corrected?

## Commitments

Keep the previously published eight-control calibration method, C1 Contrast weights, hidden surfaces, exact geometry and both requested positions fixed. Do not reselect either diagnostic in response to the new controls. Before the first fresh roll, publish this file, the code, a digest of the C1 weights, the baseline and target model predictions, and the two original example receipt IDs. Verify that both original models expect gate B for the source and target, with lower bounds above 0.90 for no change. These are small specialized models.

Run exactly 100 blocks in domain 12 with block index 0 to 99. Reuse the original layout **geometry** from domain 13, index 28. Fresh random positions come from domain 12 throughout. Its index range is distinct from training, transfer, replication, probability audits and both optical studies. The comparison uses matched disturbances across the two simulated sleeves. Treat a whole block as one sampling unit.

In each block on each sleeve pay for eight calibration controls and two distinct diagnostics, then a new source and target. Randomize the diagnostic order and the source-target order separately. The model gets the fresh controls and **only one** diagnostic at a time. Write all 400 learned probabilities to a commitment in public version history before generating the 400 scored releases. Verify every input and probability at readback. Compare both predictions with the very same source-target pair. The apparatus resets between rolls with no carryover. There are 2,400 simulated releases including the 1,600 controls. Each single-diagnostic alternative would cost 2,200 including the controls and test pairs.

## Primary endpoint

A block succeeds only if all of the following occur on **Twin 2**.

1. All 12 required controller runs finish with a single valid gate.
2. A fresh source reaches B, and a fresh target reaches A.
3. The learned switch probability from the 27.75 mm diagnostic is at most 10%.
4. Its probability from the 26.25 mm diagnostic is at least 90%.

Count invalid or censored measurements as failures. Neither a previously favorable outcome nor a failed fresh repeat changes the denominator. A corrupt file or invalid commitment halts verification. No early stopping. Report one exact, one-sided 95% binomial lower limit on the joint success probability. Invert the probability of seeing at least the observed number of successes in 100 trials, setting that tail to 0.05. The [NIST exact binomial method](https://itl.nist.gov/div898/software/dataplot/refman2/auxillar/exacbino.htm) requires independent blocks with a fixed success probability. Here that is a sampling assumption about the simulated noise law. A deterministic generator cannot establish independence by itself.

Report the component counts, results on Twin 1 and mean squared probability errors descriptively. The prediction target is a change relative to the **nominal** gate B. Charge a loss of one for an invalid block. This test is conditional on an intentionally selected setup. It does not compare adaptive policies or show which probe works on a random layout, on hardware or in another laboratory.

## Development history

The preflight test for a missing prediction file inadvertently computed the calibration and probe stage for draft domain 5 in memory before rejecting the missing file. It never called the scored source or target, showed no aggregate and persisted no trial data. Domain 5 is retired. The program now checks for the file first. Domain 12 is reserved exclusively for this experiment. No diagnostic position, endpoint, comparison, weight or threshold changed.
