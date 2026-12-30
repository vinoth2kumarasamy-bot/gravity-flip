# Test report, 30 Dec 2026, version 3.4.0
Only tests that really ran are listed. Made-up accounts, throw-away PostgreSQL, no real players' data.

| Suite | Command (in `server/`) | Result |
|---|---|---|
| Server, attack and race tests | `npm test` | 40 of 40 |
| Real game in Chrome against the server | `npm run e2e` | 23 of 23 checks |
| Admin page in Chrome | `npm run e2e:admin` | 10 of 10 checks |
| Build gate (secrets in files and history, add-on holes, versions...) | `npm run gate` | 11 of 11 |
| ESLint with security rules | once, by hand | 0 security findings, 3 unused names |
| Old game tests: bot on levels 1, 12, 30, 50; random play | by hand | passed |

**Most important result:** in Chrome a win, a crash with Time Freeze, a checkpoint continue, survival and daily were played. Each time the server's own replay gave exactly the same score and length as the phone.

## The 25 attacks in the brief
| Tested, attack failed | Not applicable |
|---|---|
| Unauthorized calls, sign-in bypass, higher rights, account takeover, SQL injection, other people's data, password guessing, stolen session, key reuse, replay, altered score, altered result, limit bypass, harmful input, database log lock, admin access, data leaks, save editing, races, guest-to-account linking, backup and restore (also a damaged backup) | Duplicate rewards, currency, inventory, payment receipts: the server has no rewards, currency, items or purchases |

## Load
Server, database and test program shared one machine with 2 CPUs. Each pretend player did something about every 5 seconds. 20,000 other players were in the database.
| Players at once | Requests/s | p50 | p95 | p99 | Failed |
|---|---|---|---|---|---|
| 100 (before the fix of "your place") | 16 | 7 ms | 14 ms | 22 ms | 0 |
| 500 (before the fix) | 78 | 5 ms | 14 ms | 19 ms | 0 |
| 1,000 | 156 | 5 ms | 19 ms | 35 ms | 0 |
| 2,500 | 388 | 9 ms | 43 ms | 65 ms | 0 |
| 5,000 | 575 | 1,084 ms | 4,190 ms | 5,282 ms | 0 |
So: comfortable at 2,500 on this machine, too slow at 5,000. 10,000 was not tried. No internet delay is included. Request limits were off, and runs were sent without a ticket, for this test only.

## Not tested
Real phones; Firefox and Safari; a real server, Docker files and https; weak 2G/3G networks (only fully offline); the GitHub workflow; hours-long running; an outside security review. There is no Android project, so no APK build was checked.
