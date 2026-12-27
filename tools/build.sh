#!/bin/sh
set -eu
cd "$(dirname "$0")/../src"
blood --version
blood test
blood check
blood lint
blood build reshoot --release --emit cdylib --target wasm32-unknown-unknown -o ../studio/engine.wasm
chmod 644 ../studio/engine.wasm
