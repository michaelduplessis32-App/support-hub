#!/bin/bash
# Runs every AHT Support Hub test. Usage: bash tests/run_all.sh
cd "$(dirname "$0")"
fails=0
run() {
  if out=$(timeout 300 "$@" 2>&1); then
    score=$(echo "$out" | grep -oE '[0-9]+/[0-9]+ passed' | tail -1)
    if [ -n "$score" ] && [ "${score%%/*}" != "$(echo "$score" | sed -E 's#^[0-9]+/([0-9]+).*#\1#')" ]; then
      echo "FAIL  $*  $score"; echo "$out" | grep -E '^FAIL' | head -5; fails=$((fails+1))
    else echo "ok    $*  $score"; fi
  else echo "FAIL  $*"; echo "$out" | grep -E 'FAIL|Error|Traceback' | head -5; fails=$((fails+1)); fi
}
run node engine.test.js
run node assign_engine.test.js
run node teams_engine.test.js
run node work_engine.test.js
run node auto_engine.test.js
run node sl_test.js
run node sl_v3_test.js
run node sl_sched_test.js
run node portal.test.js
run node teams_portal.test.js
run node work_portal.test.js
run node auto_portal.test.js
run node assign_portal.test.js
run node day_portal.test.js
run node people_case.test.js
run node autolink.test.js
run node auto_more.test.js
run node status_waiting.test.js
run node leave_links.test.js
run node day_everyone.test.js
run node roles_activity.test.js
run node kpi_custom.test.js
run node strategic_clients.test.js
run node dev_team.test.js
run node hosted.test.js
run node day_perf.test.js
run node api.test.js
run node anytype.test.js
run node build_version.test.js
run node pics_sched.test.js
run node newcase.test.js
run node calls.test.js
run node msauth.test.js
run node nsbg.test.js
run node ns_dash_test.js
run node prod_test.js
for t in legacy/*.js; do run node "$t"; done
for t in legacy/*.py; do run python3 "$t"; done
echo "----"; [ $fails -eq 0 ] && echo "All tests passed" || echo "$fails test file(s) failed"
exit $fails
