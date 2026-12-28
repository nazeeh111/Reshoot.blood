# Pixel readback

The optical reader uses only a calibrated camera view and a gate split supplied in millimeters. The test asks whether the exit can be recovered from encoded pixels alone. The forward generator, model predictions, simulator positions, experiment seeds, actuator commands and timing log are unavailable to the detector.

The calibration is the first frame of the original grazing-contact source. A sphere at (32, 0) and a post at (222, 21.50) provide anchors. All inputs use the same fixed orthographic M1 view, resized to 1,052 × 544, 60 frames per second, 144 frames, 520 ms and 2,280 ms flash commands. The camera module in Blood computes the following independent signals.

1. Locate a 121-sample luminance patch with normalized cross-correlation. Search near the previous measured center, refine at pixel resolution and fit a parabola along each image axis. Discard correlations below 0.72.
2. Estimate the center of the red post with a color-weighted centroid. Use a median after the moving interval for its final position.
3. Measure a white timing mark and two green indicator regions. Require two distinct clock pulses and exactly one stable gate light.
4. Interpolate the tracked crossing of X = 410 mm. Reject ambiguous positions, missing measurements, conflicting evidence, timing errors or implausible movement. Emit no gate whenever any check fails.

This is a separate validation of a small, existing collection. The outcomes of these films are known to the project. The algorithm was developed against the original source only. The image files and detector inputs are fingerprinted before execution and each measurement is written before opening the reference traces. The software must report each clip separately. The aggregate excludes the calibration video and byte-identical copies. The negative controls cover an obscured indicator, missing clock, missing marble segment and blank footage. Each must be unresolved.

Projection, lighting and ball appearance are tightly controlled. Precision below a pixel is not a claim of equivalent physical accuracy. There is no real camera calibration, optical distortion test or physical error model here.
