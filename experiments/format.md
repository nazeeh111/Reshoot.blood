# reshoot/1

A document specifies a desired experiment independent of the actuator, camera and drive direction. [Open an example](grazing-contact/experiment.json) or [get the JSON Schema](reshoot.schema.json). Use UTF-8 JSON. Unknown fields, non-finite numbers, an empty title and unsupported versions fail closed.

| Field | Meaning |
| --- | --- |
| `format` | Exactly `reshoot/1` |
| `title` | Short human-readable experiment name |
| `postX` | Longitudinal center of the post in mm, set before the take |
| `chuteY` | Cross-track launch center in mm |
| `splitY` | Gate A if Y is strictly below this value at X = 410 mm. B includes equality |
| `acceleration` | Nominal effective downhill acceleration in mm/s² |
| `startY`, `targetY` | Transverse source and proposed post center in mm |
| `releaseMs`, `durationMs` | Elapsed command times after recording begins |
| `fps` | Integer camera frame rate |
| `cursorUs` | Edit anchor in the source clip in microseconds |

X increases downhill from the left datum. Y increases toward the lower rail. The rolling surface spans Y = −104…+104 mm. The 18 mm sphere center starts at X = 32 mm. The 34 mm post is a fixed circle during the actual roll. A drag at frame 68 edits the next reset and release. It never attempts to interrupt a flying marble. The edit anchor identifies the observation, independent of when the actuator must move.

## Validation and compilation

1. Parse the [schema](reshoot.schema.json). The JavaScript host also checks title length in UTF-16 code units. Keep both offsets at least 13 mm from the launch axis on the same side. The take must extend at least 1,500 ms beyond release. The cursor must be strictly inside the take.
2. Compile on the destination profile. A two-point affine map converts millimeters to nearest integer steps and back. Reject out-of-travel edits, collapsed nonzero moves, excessive quantization, an unverified home, an open guard or insufficient time to settle. Files do not carry permission to energize a motor.
3. A plan includes both encoder targets, realized Y, a movement deadline, settle deadline, two flashes, release and gate-close requests, stop, edit frame and total frames. A receiving driver must defer the pin return until the entry beam has cleared. See the [hardware notes](../hardware/README.md).
4. For each model, store P(A) and its most likely gate before and after the edit. Store the plan, build identifier, module and transfer-map digests, seed and perturbation profile. Serialize the frozen fields using sorted object keys and ECMAScript JSON number formatting, then compute SHA-256 over their UTF-8 bytes. The [implementation](../studio/core.mjs) is the canonical encoder. Await durable write or explicit session storage before evaluating the outcome.
5. The capture receipt binds those inputs to sensor events, measured and exact simulated values and controller commands. The outer `receiptHash` is over `receipt`, which includes the forecast ID. Replaying reconstructs all fields from the seed and compares the result. This is an integrity and repeatability check. A local digest does not establish public time, authenticity or physical provenance.

## Time conventions

Each time starts at recording arm. Controller ticks are milliseconds. Video PTS and the two clock anchors are integer microseconds. With controller flashes at t₀,t₁ and image flashes at p₀,p₁, the corrected camera position is p₀ + (tick − delay − t₀)(p₁ − p₀)/(t₁ − t₀). Subtract the camera origin for elapsed time. The timeline rejects invalid anchor order and drift beyond ±2%. Camera frame indices begin at zero in data and one in the editor.

The raw frame maps pair each video exposure with the nearest controller sample after clock correction. The trace CSV has one row per controller millisecond, inclusive of the final endpoint. Its `frame` is a nominal exposure bin at the authored frame rate. Use the frame maps for decoded video. The other columns hold the marble X/Y and both model X/Y traces in millimeters. A zero exit code is censored. It must never be converted to a gate.

## Porting a take

```sh
node tools/reshoot.mjs plan experiments/grazing-contact/portable.json --rig A
node tools/reshoot.mjs plan experiments/grazing-contact/portable.json --rig B
node tools/reshoot.mjs run experiments/grazing-contact/portable.json --rig B --seed 73
node tools/reshoot.mjs verify build/run-B-73/record.take.json
```

The same +1.75 mm edit requests +70 steps on A and −140 steps on B. Position, duration and scoring rule stay in the document. A new build can have a different outcome. Keep the demonstration's specific crossfall and launch perturbations in the accompanying receipt when replaying the exact synthetic scene. The simple CLI uses that example's site by default.

## Branched recordings

Selecting **Use as source** preserves the completed recording and sets its target as the next starting position. A studio take export can include a top-level `source` object containing the previous receipt and hash. Both the importer and `node tools/reshoot.mjs verify` replay both records and require matching geometry, profile, disturbance settings and source position. Only one generation is included. The simple experiment JSON always stays independent of the recording.

## Versioned records

The command format stays at `reshoot/1`. Simulation records are separate artifacts. Avoid merging a receipt or a camera calibration into a portable command.

| Record | What it preserves | How to check it |
| --- | --- | --- |
| Single or branched take | Controller settings, forecasts, observation, trace identity and optional parent | `node tools/reshoot.mjs verify FILE` |
| `reshoot-twin-record/1` | Matched controls, diagnostic lock, measured responses, target lock, test and loss | `node tools/twins.mjs verify FILE` |
| `reshoot-bound/1` in the frozen section | Candidate grid, audit, evidence updates and randomized recheck | `node tools/certify.mjs --verify FILE` |
| `reshoot-choice-block/1` | Both eight-control histories, diagnostics, scored pairs, four forecasts and a full-block digest | Open saved record in the studio |
| `reshoot-optical/1` or `reshoot-optical/2` | Frame measurements, calibrated split, clock and lamp checks, decision and file digests | `node tools/verify-clip.mjs FILE MOVIE` |

New simulation captures identify their sampling as `splitmix-blocks/1`. A saved capture without that field replays the legacy stream to preserve historical evidence. Replaying an archive and performing a fresh trial are separate actions. The [overlap disclosure and rerun](../frontier/README.md) explain the change.

Measured video records expose any missing coordinates as null. `choice` is zero for unresolved, one for gate A and two for gate B. `gate` holds the interpolated crossing. `trajectory` is the geometric gate and `gateLight` is the lamp-based gate. The revised reader uses brightness for timing and a separate `colorGate` for the end latch. `levels` records off values and detection thresholds. `sha256.clip` binds the original video bytes. Coordinates are millimeters, `ms` is milliseconds and frame indices start at zero. The row named `light` measures the white synchronization patch. `upper` and `lower` are green minus red at the two indicator positions.

The browser can load a recorded experiment, twin record, comparison block or repeatability certificate with its file menu. Optical reports are measurement evidence. To edit a scene derived from a movie, open the movie in **Camera check**, set its boundary and use **Measure pixels** followed by **Edit setup**. A local reference clip remains separate from any simulated result.
