# Can a compressed probe predict a different release?

The [first camera check](README.md) exhausted domain 6 for detector development. Version 2 separates timing by brightness from identification by color. Freeze this plan, its source and the learned C1 weights in public Git history before rendering domain 7. Make the full prediction file public before simulating the scored targets. Do not optimize a threshold on domain 7. A public, deterministic simulator provides no secrecy guarantee.

## Prospective test

Take exactly 24 unfiltered domain 7 C2 layouts, indices 0 through 23, with both sleeves. Check that no geometry repeats the training, previous C2 or previous optical experiment. Call the two surfaces in a pair twins. They share the disturbance draws. Choose one Contrast probe from eight matched instrumented controls before acquiring any probe film. The original forecasters must agree on all eligible diagnostic and target commands. The source must miss the post under the same assumptions as in the [twin study](../frontier/PLAN.md). Use the entire disjoint scored grid and three repetitions per position. Check the Blood controller on every release.

There are two stages of forecasting. The original gate predictions lock before filming the probe. The learned predictions lock before the scored targets. The latter may see the setup, the eight control measurements, the known probe command and the gate and interpolated crossing Y decoded from that probe movie. They get no probe sensor output, exact simulator state or held-out target labels. Keep both sets of control observations, even when identical. Charge each arm for its controls, one probe and every scored test. Comparing filters or weights on the same shots is a paired reanalysis. No alternate policy receives a new probe.

## Observation

Use the same [native and stress encodings](BANK.md) and frozen Blood reader. Measure two additional 5 by 5 pixel patches at the indicator locations. For each channel compute the median off level and median absolute deviation over indices 0 to 23. The on threshold is the larger of an absolute floor and the off level plus a minimum rise. Increase that rise to at least nine times the median absolute deviation. Signal above the threshold counts as on.

| Signal | Absolute floor | Minimum rise |
| --- | ---: | ---: |
| White timing flash | 145 | 60 |
| Exit brightness | 115 | 45 |
| Green minus red | 10 | 30 |

Apply the original timing rule to brightness. Keep its one-frame exit tolerance. Independently require that one indicator stays green through the final eight frames, the other never turns green and the bright and green lamps agree. Reject a bright or unstable background, non-finite samples and all original failures of track, post, timing and crossing. Preserve the raw feature series. Compare both decision rules on that same series. Record failed readings, without dropping the associated targets.

For each encoding score **correct, wrong and unresolved out of 48**. Negative controls operate on the extracted features. Remove the clock, remove both brightness events, remove green confirmation, transpose both lamps or delay both lamp channels by four frames. Count any nonzero decision as a false acceptance. These deterministic perturbations test logic. They do not simulate independent new physical films.

## Predictions and scoring

Use the already trained C1 Contrast fit. For each target score the original and revised camera readers at both quality levels. If a probe is unresolved, use the pre-existing no-update fit for all its targets. Include a no-update forecast for every case. Also evaluate the discovery-only fit with the revised stressed reader and the Contrast fit with the other twin's stressed observation. A swapped observation is a negative control, never an input to another policy.

The primary descriptive comparison is **mean Brier loss on the stressed stream, original versus revised**. Brier loss is the square of the difference between a forecast probability of a gate change and the zero-or-one outcome. Report accuracy and six-station lateral root mean squared error in millimeters. Average each metric over repetitions and commands within a layout, then over both twins and the 24 layouts equally. Take the square root of path error after averaging. Report the count of layouts that improved, worsened or tied, and the change in error after omitting each layout. Also compute the original identical-input lower bound within each layout. No claim of significance or independent replication across laboratories is planned. Stop and disclose any unplanned change to the protocol.

## Acquisition integrity

Use two new, empty workspaces. In each, regenerate the same locked probe trajectories, render the H.264 videos and extract their features in separate processes. Require matching digests for every renderer input, native and stressed movie, manifest and decoded record before freezing forecasts. The duplicate build is deterministic verification of each release, not a new statistical unit. Check the stored source trace digests again from the scoring side. These steps protect against stale and partial files. They cannot detect a bug shared by both builds or prove public timing.

A missing coordinate in a pair of coordinates or a non-finite marker sample cannot establish a gate under reader 2. A valid clip with inconclusive observations keeps the target set and gets the no-update forecast. A wrong input digest, inconsistent rebuild, truncated movie, malformed attachment, impossible controller transition or unparseable file is an acquisition fault. Halt before scoring, retain the fault and never skip a case. If necessary rerun identical frozen inputs in a fresh folder. For the original reader preserve its published logic unmodified. Never pass it manually repaired data.

For every tested command require that both forecasters remain at the same gate, each reports an unchanged-gate lower bound of at least 0.90 and the calibrated motor destinations remain separate. Assert zero source contact and matched measured histories and paths. The [geometric clearance calculation](../frontier/PLAN.md#observational-twins) applies to the same C2 domain generator. Verify the C1 model file against the published original study hash before making a new menu.

## Preflight correction

The first public version of this plan halted before generating layouts. The manually copied model digest in the preflight check was incomplete. The corrected value was computed from the original published weights at commit 4ed312a and checked against the historical study summary, the live model file and the existing twin catalog. No weight, threshold, score or selection rule changed. Both versions remain in Git history.
