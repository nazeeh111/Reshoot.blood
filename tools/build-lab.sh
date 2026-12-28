#!/bin/sh
# Separate module. The original benchmark fingerprints the v1 binary.
set -eu
cd "$(dirname "$0")/../lab"
blood --version
blood test
blood check
blood lint
blood build laboratory --release --emit cdylib --target wasm32-unknown-unknown -o ../studio/lab.wasm
chmod 644 ../studio/lab.wasm
