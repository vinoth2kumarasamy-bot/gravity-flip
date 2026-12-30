#!/usr/bin/env bash
# Plays with the finished app on an Android emulator, the way a person would.
set -uo pipefail
P=com.escapezyra.game.trial; A=$P/com.escapezyra.game.MainActivity; O=${1:-out}; mkdir -p "$O"; F=0
ok(){ echo "PASS  $1" | tee -a "$O/result.txt"; }; bad(){ echo "FAIL  $1" | tee -a "$O/result.txt"; F=1; }
shot(){ adb exec-out screencap -p > "$O/$1.png"; }
ui(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
has(){ for i in 1 2 3 4 5 6; do ui | grep -q "$1" && return 0; sleep 3; done; return 1; }
# tap the middle of the item whose text contains $1
spot(){ ui | tr '>' '\n' | grep -E "(text|content-desc)=\"[^\"]*$1" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p'; }
tap(){ local b="" n; for n in 1 2 3 4 5 6 7 8; do b=$(spot "$1"); [ -n "$b" ] && break; sleep 2; done; [ -z "$b" ] && return 1; set -- $b; adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); sleep 2; }
top(){ adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | grep -q $P; }
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell svc wifi disable; adb shell svc data disable
echo "Android $(adb shell getprop ro.build.version.release), WebView $(adb shell dumpsys webviewupdate | grep -m1 'Current WebView')" | tee "$O/result.txt"
adb install -r "$APK" && ok "installs" || bad "installs"
adb logcat -c; adb shell am start -W -n $A | grep -E "Status|TotalTime" | tee -a "$O/result.txt"; sleep 30
has "Play" && ok "opens with no internet" || bad "opens with no internet"; shot 1-menu
tap "Settings" && has "Difficulty" && ok "settings open" || bad "settings open"; shot 2-settings
tap "Normal"; has "Hard" && ok "setting changes" || bad "setting changes"
adb shell input keyevent BACK; sleep 2; has "Play" && ok "Back returns to the menu" || bad "Back returns to the menu"
tap "Play"; sleep 1; adb shell input keyevent BACK; sleep 2; has "Resume" && ok "Back pauses the game" || bad "Back pauses the game"; shot 3-pause
tap "Resume"; sleep 1; adb shell input tap 1100 500; shot 4-flip; adb shell input keyevent BACK; sleep 2
adb shell input keyevent HOME; sleep 2; adb shell am start -n $A >/dev/null; sleep 4; (has "Resume" || has "Try again") && ok "returns after leaving the app" || bad "returns after leaving the app"
adb shell am force-stop $P; sleep 1; adb shell am start -W -n $A >/dev/null; sleep 8; tap "Settings"; has "Hard" && ok "progress and settings kept after closing" || bad "progress and settings kept after closing"
adb shell input keyevent BACK; sleep 2
# the page loses its own storage: the app's second copy must bring the save back
adb root >/dev/null 2>&1; sleep 4; adb wait-for-device; if [ "$(adb shell id -u | tr -d '\r')" = 0 ]; then adb shell am force-stop $P; adb shell rm -rf /data/data/$P/app_webview; adb shell am start -W -n $A >/dev/null; sleep 14; tap "Settings"; has "Hard" && ok "second copy of the save works" || bad "second copy of the save works"; adb shell input keyevent BACK; sleep 2; fi
for i in 1 2 3; do top && { adb shell input keyevent BACK; sleep 4; }; done; top && bad "Back closes the app from the menu" || ok "Back closes the app from the menu"
adb shell am start -W -n $A >/dev/null; sleep 6; timeout 240 adb shell monkey -p $P --pct-touch 100 --throttle 60 -s 7 1500 > "$O/monkey.txt" 2>&1; tail -2 "$O/monkey.txt"; { grep -q "Monkey finished" "$O/monkey.txt" || ! grep -qE "CRASH|NOT RESP" "$O/monkey.txt"; } && ok "random touches: no crash" || bad "random touches: no crash"; grep "Events injected" "$O/monkey.txt" | tee -a "$O/result.txt"; shot 5-after
adb shell dumpsys meminfo $P | grep -E "TOTAL PSS|TOTAL:" | head -1 | tee -a "$O/result.txt"
adb logcat -d > "$O/log.txt"; grep -E "FATAL EXCEPTION: main|ANR in $P|Fatal signal" "$O/log.txt" | head; grep -qE "FATAL EXCEPTION: main|ANR in $P" "$O/log.txt" && bad "no crashes in the phone's log" || ok "no crashes in the phone's log"
grep -E "chromium.*(Uncaught|Refused|error)" "$O/log.txt" | head -5; grep -qE "INFO:CONSOLE.*(Uncaught|Refused)" "$O/log.txt" && bad "no errors in the game page" || ok "no errors in the game page"
exit $F
