# When a small shift prevents contact

[Watch the 26-second replay](continuous-replay.mp4) · [Captions](continuous-replay.vtt) · [Original camera](source.mp4) · [Edited camera](rerun.mp4)

The video is a continuous, silent rendering of recorded simulation states with an explicit scrub and reset. It shows the prediction lock before the edited release. It is neither a live screen capture nor footage of a physical machine. The raw camera streams have no overlays. Each is 144 frames, 1,578 × 816, 60 fps. The white bearing rolls into gate A on the original run. It goes almost straight into gate B after the edit.

| Object | Source | Rerun |
| --- | --- | --- |
| Camera | [MP4](source.mp4) | [MP4](rerun.mp4) |
| Frame-to-tick alignment | [CSV](source.frames.csv) | [CSV](rerun.frames.csv) |
| Measured trace and both forecasts | [CSV](source.csv) | [CSV](rerun.csv) |
| Full prediction and event receipt | [JSON](source.take.json) | [JSON](rerun.take.json) |
| Commanded position | 21.50 mm | 22.75 mm |
| Exit | A at 1,580 ms | B at 1,547 ms |

## A minimum on one board

The [eight initial controls and screen](search.json) put the mean pre-impact drift at −3.80 mm with estimated scatter of 0.27 mm. The position readout SD was 0.046 mm and release SD was 1.85 ms. The search suggested +1.25 mm. Impulse gave an unchanged-outcome bound of 99.957%, Transfer map 99.760%.

The [first audit](grid.json) evaluated every eligible edit through that radius on a 0.25 mm grid, both signs. A positive quarter, half, three-quarter, one and one-and-a-quarter millimeter move yielded 1, 4, 10, 16 and 19 forward flips respectively out of 20 randomized pairs. No eligible smaller negative move passed. The shortest pass was [this edit](experiment.json). The rule requires 19 correct paired reversals out of 20.

On completely fresh draws, [A passed 20/20](repeat-A.json) while [B reached only 10/20](repeat-B.json). We then ran a [separate follow-up ladder](portable-grid.json) through 3 mm on both profiles. The first common pass was [a +1.75 mm edit](portable.json). It passed [20/20 on A](portable-A.json) and [20/20 on B](portable-B.json) in another set of fresh pairs. This is a local grid result. It does not establish a universal minimum or a physical discovery.

All [pre-trial forecast records](locks.jsonl) are preserved. The two searches and video are separate from the held-out benchmark. The executable example uses 11 screening releases, 320 grid releases, 80 fresh single-build checks, 1,200 transfer grid releases, 80 final repeats and two camera rolls. Each sign test uses the originally predicted direction. These examples were chosen during development.

## Reproduce

From the project root, use a fresh directory.

```sh
node tools/reel.mjs build/reel
node tools/reshoot.mjs verify experiments/grazing-contact/rerun.take.json
node hardware/check.mjs
```

See the [portable format](../format.md) and [film scripts](../../tools/scene/) for camera generation and validation. The output `reel.json` summarizes the locks and links the same outcomes used in the studio.
