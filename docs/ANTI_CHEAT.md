# Anti-cheat
**Idea:** the phone sends what the player *did* (taps with their physics step), never what they *scored*. The server runs the same `index.html` physics in a worker and works out the result.

## Layer 1: certain, refused at once
| Cheat | What stops it |
|---|---|
| Made-up score, cores, win or stage | Not used. The replay decides |
| Moving, flying, no-hit, teleport, longer freeze | Such actions do not exist in the list; the replay would crash |
| Speed hack, or sending a ready-made run at once | A ticket is given at the start; a run cannot finish sooner than it takes to play |
| Sending a run twice | Ticket works once; the run id counts once, also with 10 requests at the same time |
| Another player's ticket or level | Ticket belongs to one player and one board |
| Old or changed game version | Refused with "update" |

## Layer 2: hints, for a person to judge
`tap_speed` (25 points), `fixed_clock` (30), `claimed_score` (20), `copied_run` (30, and that run is not ranked). Each rule gives at most 40 points in 14 days. **60 points from at least two different rules** holds new scores off the boards. The player can go on playing, is told, and can appeal. The computer never suspends or bans.
A person can release or hold scores, hide one run, or suspend for a number of days. All of it can be undone.

## Limits
- A program that plays well, in real time, with human-like taps is not detected for certain.
- Copies are only recognised with 8 or more taps, because short runs can match by chance. Some levels can be won with 4.
- Replays were exact in Chrome (same engine as the server, and as Android). Firefox and Safari may differ in the last digit of a sine and could, rarely, see an honest run refused. Not tested.
- Runs without internet count as progress but not for the boards.

## Adding a rule
Add one function to `SOFT` in `server/src/anticheat.js`, and one test.
