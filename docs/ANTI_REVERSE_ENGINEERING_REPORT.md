# Anti-reverse-engineering report (v3.5.0)

| Item | Status |
|---|---|
| Release build: Java names shortened (R8), unused code removed, debugging off | IMPLEMENTED AND VERIFIED on the built app |
| Game page inside the app shrunk, no comments, no source map | IMPLEMENTED AND VERIFIED |
| Test hook closed in the released page | IMPLEMENTED AND VERIFIED |
| Page cannot load outside content (content policy, no internet permission) | IMPLEMENTED AND VERIFIED |
| Build stops if any of this is lost (`android/tools/check-apk.sh`) | IMPLEMENTED AND VERIFIED |
| Paid features | NOT APPLICABLE, nothing is sold |
| Emulator, root or accessibility checks | NOT APPLICABLE, not wanted by the owner's standard |

Limit: a determined person can still read the shrunk code. No app can fully prevent that.
