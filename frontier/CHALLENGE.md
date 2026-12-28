# Submit your own forecasts

Use the same one-probe budget as the published comparison. The exchange uses JSON only. The scorer never executes a participant’s code. These 240 layouts are public. Scores on them are reproducibility or development results. For a genuinely blind competition an independent host would need a new split.

## Full example

Run from the repository root with Node.js 22 or newer. Use a fresh directory.

```sh
node tools/challenge.mjs prepare build/contest
node tools/challenge.mjs choose build/contest
node tools/challenge.mjs probe build/contest
node tools/challenge.mjs predict build/contest
node tools/challenge.mjs score build/contest
node tools/challenge.mjs verify build/contest
```

The reference submission scored 0.018477 Brier loss and 97.50% accuracy. Each participant is charged 21,600 simulated releases. Add a count after the directory in the first line for a smaller prefix, such as `prepare build/five 5`. The example selector also accepts `random`, `median`, `uncertainty`, `disagreement`, `drift` or `repeat`. Changing the probe while using the default predictor keeps Contrast weights fixed. This is a different comparison from refitting each method.

## Bring a model

**Host.** Run `prepare`. Send only questions.json. Keep key.json and the working directory private. Aliases are randomized per exchange. All geometry and times use the units in [the portable format](../experiments/format.md).

**Participant.** Replace `choose` with your own selector. Each row contains a layout ID, geometry, eight measured source controls, source gate, allowed positions and an ordered array of scored positions. Original model entries list Y followed by the two vectors of source gate A probability, edit gate A probability and no-change lower bound. Return requests.json as an object from layout ID to one numeric position from allowed. The same position runs on the two twins. The source position requests a ninth control.

**Host.** Put requests.json in the working directory. Run `probe` and send readings.json. This stage freezes the request and returns two observations per layout with independent opaque names. No target release is included.

**Participant.** Replace `predict` with your model. For each observation, use that observation and the corresponding question. Return predictions.json as an object from observation ID to an array of probabilities in target order. Each probability is for **switching away from the source gate**. A source at gate B means the label is one for A. Ignore the other observation for that layout. IDs, order, simulator internals and public target receipts are not permitted features. The local scorer does not enforce information isolation against a dishonest participant.

**Host.** Copy predictions.json into the working directory. Run `score` and then `verify`. The scorer validates coverage and numeric range, saves and reads back the prediction lock, then regenerates all three target repetitions. It averages squared probability error within each layout and then over layouts. The original key, proposals, observations, locks, predictions and scores must agree. Rerunning verification does not replace these files. Changing any committed answer fails the check.

For a model predicting trajectories, see [motion.mjs](../studio/motion.mjs) for the six stations and the motion loss reported in [the protocol](PLAN.md). The exchange currently scores gate probabilities only.
