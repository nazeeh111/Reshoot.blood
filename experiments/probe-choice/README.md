# A diagnostic move can make a good model confidently wrong

[Compare the original probes in Twin Lab](https://nazeeh111.github.io/Reshoot.blood/#lab) · [Precommitted rule](PLAN.md) · [All 400 forecasts](results/forecasts.json.gz) · [Randomized tests](results/trials.json.gz) · [Summary](results/summary.json)

Two copies of the same learned model predict the **same future release**. Each gets one diagnostic observation first. The diagnostics differ by just 1.50 mm. In a selected C2 setup, that choice changed a confident error into a confident correct forecast in **84 of 100 fresh randomized blocks**.

## Recreate the surprise

Open [layout 29](https://nazeeh111.github.io/Reshoot.blood/#lab) on the public study. Keep the target at Y = 27.00 mm. Compare **Run probe → Lock & test** at the two positions below. To change the diagnostic, start over and drag a ring or select a different bar.

| Diagnostic Y | Forecast of A on Twin 1 | Forecast of A on Twin 2 | Observed target gates |
| --- | ---: | ---: | --- |
| [27.75 mm](https://nazeeh111.github.io/Reshoot.blood/#replay=29,27.75,27,1,5e44725faca5e040e4be68fb009714a0971151821ea623820ce5712a1313fdfe) | 2.30% | 2.30% | B and A |
| [26.25 mm](https://nazeeh111.github.io/Reshoot.blood/#replay=29,26.25,27,1,86113683491eeed2ac4cc6fa38f130fdccf315e3cadbfe3eaaa20519d22afbf3) | 0.08% | 97.67% | B and A |

At 27.75 mm the two diagnostic observations coincide. Both inputs tell the learner the same story. Moving in to 26.25 mm makes the response informative on this example. The scored pair, disturbances, weights and source geometry stay fixed. Both of the original reference forecasters also assigned at least 99.8% to an unchanged gate on the test.

The illustration was chosen after inspecting the earlier study. The new test asked how often this sequence would recur on the same layout when the calibration, diagnostic and target measurements were fresh. These are simulated releases. The two original replay links are illustrations and are **outside** the following 100 blocks.

## What repeated

The [public design](https://github.com/nazeeh111/Reshoot.blood/commit/471319b00a7ae2a89c24a7a0232f6fec80a9d604) precedes the new observations. The [public forecast file](https://github.com/nazeeh111/Reshoot.blood/commit/8d4b136882e1a64ea424c3f29aec33cffdc8d877) precedes the scored pairs. Each block has two sleeves and costs 24 releases. Each sleeve supplies eight controls, both diagnostic releases in randomized order and then a fresh randomized source and target. Each prediction gets the controls and only its own diagnostic. This comparison charged 2,400 releases in total. Target came before source 51 times. The 26.25 mm probe went first 46 times.

| Fresh result | Twin 1 | Twin 2 |
| --- | ---: | ---: |
| Complete blocks | 100 | 100 |
| B to A reversal | 0 | 100 |
| Reversal with at most 10% predicted by the 27.75 mm probe | 0 | 86 |
| Also at least 90% predicted by the 26.25 mm probe | 0 | **84** |
| Brier loss after the 27.75 mm probe | 0.00093 | 0.81212 |
| Brier loss after the 26.25 mm probe | 0.00001 | 0.00144 |

On Twin 2, 14 blocks missed the error criterion and two more missed the recovery criterion. The exact one-sided 95% lower limit for the **joint event** on this fixed setup is 76.72%, assuming independent, identically distributed blocks. This evidence falls short of a 90% lower limit. The experiment tests two fixed interventions on one selected layout. It cannot estimate the frequency of such failures across layouts or prove an effect on physical hardware. See the [larger transfer comparison](../../frontier/README.md) for different apparatus assumptions.

## Verify

Run from the repository root with Node.js 22 or newer.

```sh
node tools/counterexample.mjs verify experiments/probe-choice/results
```

The verifier rebuilds all source and probe observations, checks the full forecast commitment, resimulates every randomized source and target pair, checks the complete records and reconstructs the table. To generate a separate copy use an unused output directory.

```sh
mkdir -p build
node tools/counterexample.mjs plan build/probe-choice
node tools/counterexample.mjs predict build/probe-choice
node tools/counterexample.mjs score build/probe-choice
node tools/counterexample.mjs verify build/probe-choice
```

Both compressed records are a single gzipped JSON document. The [plan file](results/plan.json) contains the versions and original probabilities. Forecast rows in `frozen.blocks` retain the full eight controls, both observations, probabilities and six predicted path coordinates. The test file stores both controller logs, the sensor values and the component flags used in the joint endpoint. Coordinates are in millimeters. A positive label means a switch to A from nominal gate B.
