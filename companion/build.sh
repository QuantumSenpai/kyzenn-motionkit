#!/bin/sh
set -eu
mkdir -p dist/companion
swiftc -O -target arm64-apple-macosx14.0 -module-cache-path "${TMPDIR:-/tmp}/motionkit-swift-$(id -u)" companion/*.swift -o dist/companion/motionkit
