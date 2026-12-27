# Release checks

The simulation edition was checked on Apple Silicon with Node 24.14.0 and Blood 0.0.25. Its executable and study are reproducible without a camera. There has been no physical build, motor test, second laboratory or validation of a foundation model.

| Check | Observation |
| --- | --- |
| Fresh GitHub clone | Doctor, discovery, confirmation, hardware replay, standalone build and ledger audit completed |
| Clean compiler cache | All 9 Blood tests executed. Type check and lint passed. Rebuilt WebAssembly matched the published SHA-256 |
| Entire study replay | Regenerated 107,520 charged acquisition releases and 26,880 evaluation releases, including predictions, fitted weights, orders and measured outcomes |
| Camera decoding | Both source and rerun have 144 frames at 60 fps. Exit indicators first appear 3 ms and 2 ms after their sensor edges respectively |
| Continuous demonstration | Decoded 780 frames at 30 fps. Compared 13 frames to generated scene samples. [Caption track](../experiments/grazing-contact/continuous-replay.vtt) |
| Case archive | 250 confirmed layouts. Reconstructed a verified matched pair for each against 500 individual sensor records |
| Electronics boundary | Simulated input log. Confirmed one release and delayed pin return. Faults include unsafe feedback, unverified home, contradictory beams, stale sampling and missed position |
| Comparators | Random, uncertainty, disagreement, smallest-first and the two pilot ablations all share the same cost limit |
| Interface | Inspected the public editor at 390, 768, 1280 and 1440 pixels. Exercised the decoded source, frame seeking, dragging and undo, rig switching, locks, randomized repeats, case browsing, branching, JSON export and reimport |

The [research protocol](../benchmark/PROTOCOL.md) remains the authority on sampling, eligible sites and inference. [The score discussion](research.md) explains why counting failures and improving a model are separate outcomes. The software verification can be repeated from [the command guide](development.md).

## Interface decisions

A dark, precision-oriented editing surface keeps attention on the machined plate, the post and the trajectory split. Public Sans carries the controls. IBM Plex Mono keeps timecode, sensor readings and probabilities vertically aligned. The post’s red marks selection and the playhead. Lines use distinct patterns as well as color.

The editor asks where the edited roll would go. Takes preserves what ran. Search estimates the smallest stable reversal. The benchmark compares confirmed layouts at equal cost. Rig settings translate board geometry to a particular build. The studio uses simulated measurements throughout, including both example builds. An attached local clip is a visual reference only.

Keyboard and visual inspection do not constitute a formal accessibility conformance audit. The mechanical drawing is a parametric reference. Its hole pattern and the printable mesh topology were checked programmatically. The OpenSCAD assembly was not rendered or fabricated.
