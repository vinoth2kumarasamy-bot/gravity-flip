# Test report, v3.5.0 (30 December 2026)

| Test | Result |
|---|---|
| A bot finishes all 50 levels, readable copy and app copy | 50/50 and 50/50. Run before the last small changes to slow-phone handling and menu layout, which do not touch movement |
| Damaged saves opened on every menu screen | 306/306 |
| Menus fit six screen sizes, 568x320 to 1280x800 and upright | Passed |
| Slow-phone protection at 600, 90, 30, 16.7 and 8.3 ms a picture | Passed |
| Web copy opens and plays with internet and server off | Passed |
| Built app: permissions, debugging, secrets, addresses, signature | Passed |
| Virtual phone, Android 10 and 14 (no internet) | 13/13 on each |
| Virtual phone, Android 16 (no internet) | All 10 normal-use checks passed. Random touches and the log check did not finish: the virtual phone froze |

**Not tested:** a real phone (speed, heat, battery, sound, vibration, shake, share menu), 3D inside the Android app (virtual phones have no graphics chip and switch to classic graphics), the signed Play Store file, iPhone.
