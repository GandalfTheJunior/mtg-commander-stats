#!/usr/bin/env bash
# Runs inside the reference container.
set -euo pipefail
tesseract --version 2>&1 | head -1
java -Djava.awt.headless=true -Xmx512m -cp /classes Benchmark load
# Stand-ins for a hanging OCR process: one reads its input and never answers, the other never reads.
mkdir -p /tmp/silent /tmp/stuck
printf '#!/bin/sh\ncat >/dev/null\nexec sleep 60\n' >/tmp/silent/tesseract
printf '#!/bin/sh\nexec sleep 60\n' >/tmp/stuck/tesseract
chmod +x /tmp/*/tesseract
for kind in silent stuck; do
  PATH="/tmp/$kind:$PATH" java -Djava.awt.headless=true -cp /classes Benchmark hang "$kind"
done
