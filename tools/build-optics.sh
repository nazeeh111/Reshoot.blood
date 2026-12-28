#!/bin/sh
set -eu
cd "$(dirname "$0")/../optics"
blood --version
blood test
blood check
blood lint
blood build optics --release --emit cdylib --target wasm32-unknown-unknown -o ../studio/reader.wasm
chmod 644 ../studio/reader.wasm
