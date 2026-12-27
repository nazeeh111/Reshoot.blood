# Start here

The M1 archive contains reference plans and a feedback rehearsal. Read [the full build notes](README.md) before choosing components. The design has only been tested in simulation.

From the extracted Reshoot-M1 folder run the following with Node.js 22 or newer.

```sh
node hardware/check.mjs
node --test tests/runtime.test.mjs
```

To regenerate the drilling template and STL files, run `python3 hardware/parts.py`. The dry port does not energize the mechanism. The [full project](https://github.com/nazeeh111/Reshoot.blood) includes the video editor, camera recordings, experiments and benchmark.
