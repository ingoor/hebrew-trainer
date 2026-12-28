#!/bin/sh
# Runs all tests at the same time. Usage: PLAYWRIGHT=/path/to/node_modules/playwright-core sh test/all.sh
cd "$(dirname "$0")" || exit 1
rc=0; pids=
for t in *.test.js ../google-sheet/test/*.test.js; do node "$t" & pids="$pids $!"; done
for p in $pids; do wait "$p" || rc=1; done
exit $rc
