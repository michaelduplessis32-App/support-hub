#!/bin/bash
# Runs every AHT Support Hub test. Usage: bash tests/run_all.sh
cd "$(dirname "$0")"
fails=0
run() { if out=$(timeout 300 "$@" 2>&1); then echo "ok    $*  $(echo "$out" | grep -E 'passed' | tail -1)"; else echo "FAIL  $*"; echo "$out" | grep -E 'FAIL|Error|Traceback' | head -5; fails=$((fails+1)); fi; }
run node engine.test.js
run node sl_test.js
run node portal.test.js
run node ns_dash_test.js
run node prio_accept2.js
run node prod_test.js
for t in legacy/*.js; do run node "$t"; done
for t in legacy/*.py; do run python3 "$t"; done
echo "----"; [ $fails -eq 0 ] && echo "All tests passed" || echo "$fails test file(s) failed"
exit $fails
