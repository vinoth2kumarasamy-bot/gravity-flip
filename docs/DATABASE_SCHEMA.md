# Database (schema `gf`)
Source of truth: `server/migrations/`. Files are applied once, in order. Never edit an applied file; add a new one.
| Tables | For |
|---|---|
| `users`, `recovery_codes`, `sessions`, `refresh_tokens` | Accounts. Only hashes of keys and passwords |
| `login_events`, `login_throttle`, `notices` | Sign-in history, slowing down guessing, messages to players |
| `saves`, `save_versions` | Cloud save: the player's own copy, plus the last 20 snapshots. Never used for rankings |
| `run_tickets`, `runs` | Started and finished runs, with the taps |
| `progress`, `board_best`, `activity` | Checked progress, best score per board and period, daily activity |
| `friendships`, `blocks`, `reports` | Friends and safety |
| `flags`, `appeals`, `security_events`, `admin_mfa`, `audit_log` | Anti-cheat, security, admin |
Boards: `L0`-`L49`, `D<date>`, `S` survival, `T` total. Periods: all, day, week, month, season (3 months), in Indian time. Tie: higher score, then shorter run, then earlier.
Deleting a user deletes all their rows, except the text name inside past admin log rows.
