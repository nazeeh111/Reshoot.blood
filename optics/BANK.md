# Can we recover the gate from a video alone?

This is a follow-up test of the fixed M1 pixel reader. The [calibration and initial checks](PLAN.md) used existing clips. Freeze the same reader, calibration and thresholds before generating this set. No newly generated clip may change those thresholds. The goals are to measure the optical error floor of this renderer, to distinguish a wrong answer from an abstention and to check whether 60 Hz is sufficient for this exit measurement.

## Set and presentation

Generate 24 layouts in domain 6, indices 0 through 23. The split is separate from both the training and transfer streams. Run both hidden C2 sleeves at each geometry. Use the first target replicate at a post-to-chute gap of 27, 27.5, 28, 28.5, 29 or 29.5 mm, cycling in that order. No screening by gate, contact, measurement confidence or agreement. Each clip is sampled at 60 frames per second for 2.4 seconds with the same calibrated projection. The two sleeves reuse exogenous draws. The 48 takes are not independent across twins.

Encode each take twice with the same fixed frame times. First encode H.264 at 1,052 × 544 and constant rate factor 28. For the stress condition, downsample this already encoded take by two in both dimensions, set contrast to 0.96 and brightness offset to −0.05 and re-encode at rate factor 30. This deliberately changes several image properties together. It cannot identify any one of their causal effects.

## Inputs and decision

The observation process receives an alias, the compressed clip and the scoring split in millimeters. Its interpreter is fixed. It searches a bearing patch and red post, estimates crossing by interpolation, checks a separate indicator and requires two flashes. Save every track and decision before the scoring process regenerates the 1 kHz reference paths. The alias order is public and the test is deterministic. The source files show what the reader used. The protocol provides information separation in the implementation, not protection against a participant who chooses to reconstruct the simulator.

## Outputs

Report **correct, incorrect and unresolved out of all 48** in each condition. Also report both paired changes of status and the fraction of the 6,912 frames with a track. Compare measured centers to the closest controller millisecond at the actual frame times. Mean Euclidean localization error is computed on tracked frames. Absolute exit position and crossing-time errors use all available interpolated crossings, including crossings on an unresolved clip. Report missing denominators. The crossing estimate has sub-frame numeric resolution, which does not imply sub-frame physical precision. Pairwise comparisons are descriptive only.

No result here is an optical qualification of physical hardware. A physical instrument would require optical registration, rolling-shutter and lens checks, synchronization characterization, separate material models and an independently measured error budget.
