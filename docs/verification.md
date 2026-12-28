# What was verified

The released measurements come from simulation. There has been no fabrication, motor test, real camera experiment, independent laboratory replication or validation of a foundation model.

## Simulation and build

The reference environment was Apple Silicon, Node.js 24.14.0 and Blood 0.0.25 with wasm-ld. The studio itself has no npm dependencies. See the [command guide](development.md) for reproduction.

| Check | Evidence |
| --- | --- |
| Three clean Blood builds | 9 engine, 4 laboratory and 2 optical tests executed. Check and lint passed for each. The rebuilt WebAssembly binaries matched byte for byte. Each package had a fresh database. |
| Host tests | 63 tests passed across editing, storage, motor feedback, study design, camera processing, study archives, forecasts, file round trips and the standalone bundle. |
| First benchmark | Regenerated 107,520 acquisition and 26,880 evaluation releases with every prediction, fitted weight, sample and randomized order. The [legacy overlap audit](../frontier/legacy-overlaps.json) describes the independence issue. |
| Corrected replication | Replayed 134,400 charged releases after assigning separate generator positions. The full [results](../frontier/replication/summary.json) retain both stronger and weaker comparators. |
| Learning and transfer | Replayed 245,760 training and 37,440 held-out releases, 48 paired probability audits and the example certificate. [Study](../frontier/README.md) |
| Fresh transfer test | Replayed the entire study after publishing the model and prediction commitments. An independent Python implementation recounted 32,757 distinct releases, 23,040 scored labels and all six adjusted comparisons. [Measurement and scope](../adapt/README.md) |
| Challenge | The reference JSON submission reproduced 0.018477 Brier loss and 97.50% accuracy on the 240 public layouts at a cost of 21,600. [Exchange](../frontier/CHALLENGE.md) |
| Diagnostic comparison | Verified the full forecast commitment, 2,400 simulated releases and all 100 randomized blocks. Recounted the joint event directly from the records. [Selected setup](../experiments/probe-choice/README.md) |
| Case browser | 250 historical layouts. Reconstructed a source and an edited take for each from the 500 corresponding sensor records. |
| Controller | Replayed one release and delayed pin return from the simulated log. Tests cover unsafe feedback, unknown home, contradictory beams, stale sampling and missed position. |

The recorded probability audit bounds the minimum conditional on accepted inputs and the sampling assumptions. A passing screen is a selection rule. Repeating it until a favorable result appears invalidates the stated interpretation.

## Camera and recordings

- The original raw source and rerun each have 144 exposures at 60 Hz. Exit lights first appear 3 ms and 2 ms after the corresponding simulated sensor edges. The 26-second [continuous replay](../experiments/grazing-contact/continuous-replay.mp4) decodes to 780 frames at 30 Hz. Thirteen checkpoints were compared with the renderer.
- The twin replay has 900 frames. Six synchronized clips each have 144 frames. All 1,764 frames decoded. A total of 89 checkpoints were compared with the original scene. The two source movies are byte-identical. [Replay and captions](../experiments/hidden-contact/)
- The [original detector](../optics/README.md) resolved all six unique demo validation clips. It abstained on four deliberate corruptions. It then abstained on all 48 new stressed clips despite tracking the sphere throughout. The failure is part of the archive.
- In a second, [prospective study](../optics/transfer/README.md), two fresh builds matched all 96 compressed movies and feature series. After predictions were made public, the test generated 1,728 new target releases. Independent recounts from the recorded outcomes checked the exact forecasts, 480 altered feature series, each layout and every aggregate.

Local checksums protect integrity and allow replay. Neither a file hash nor a public commit proves the origin of a video or provides independent custody. The two clean acquisitions are deterministic rebuilds with shared code.

## Interaction and accessibility

The first editor was exercised at 390, 768, 1,280 and 1,440 pixels with decoded footage, frame seeking, dragging, undo, rig selection, randomized pairs, case replay, branching, export and reimport.

The extended studio was checked with keyboard, pointer and accessibility-tree interaction. Tests included dragging a proposal from 26.25 to 27.75 mm, magnifying contact, stepping the paired views, locking and replaying both tests, reopening the custom replay at 320 pixels and verifying that its complete record matched. The 390-pixel view showed the vertically stacked cameras. The exported default twin receipt matched the repository copy exactly, and the studio verified it after import. The 100-block chart reached its final column with the End key. Public block links 1 and 11 were checked against their stored forecasts.

A browser scan of the original clip read all 144 frames. Opening the recovered setup and increasing the post by 0.25 mm compiled to ten motor steps on A. A single simulated reversal in that session passed only 10 of 20 randomized pairs. The studio withheld confirmation. A fresh scan of compressed clip 02 recovered B and preserved the earlier unresolved verdict for comparison. The single-file edition performed the same scan. This is a functional check, not a formal accessibility audit.

## Hardware boundary

The M1 plans include the [mechanical layout, calibration guide and controller rehearsal](../hardware/README.md). The printable meshes and hole spacing were checked programmatically. The OpenSCAD assembly has not been rendered or fabricated. The cost estimate excludes the camera and host and is subject to availability. The native control port operates on supplied feedback. Physical release needs an independently commissioned interlock, local watchdog and a validated driver.
