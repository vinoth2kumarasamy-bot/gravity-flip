# Launch guide

The game needs no server. Hosting cost: ₹0. Google charges US$25 once for a developer account.

## Order of work
1. Test the test app (`escape-zyra-test.apk`) on your phone: `docs/PHONE_TEST.md`.
2. Say yes to merging `launch/v3.5` into `main`. This also updates the web game and puts the privacy policy online.
3. Make the upload key once: open the repository in GitHub Codespaces and run `bash android/tools/setup-signing.sh`.
4. Create the Google Play developer account (US$25, government ID, contact email).
5. In Play Console, create the app. Copy the text, pictures and form answers from `store/listing.md`.
6. Upload `escape-zyra-play-store.aab` to a **closed test**. A new personal account needs at least 12 testers opted in for 14 days in a row before it can apply for production.
7. Apply for production, then publish.

## Each update
Raise `GV` in `index.html`. The Android version follows it. Push to a `launch/...` branch; GitHub builds and tests it.

## Fixed after first publishing
The package name `com.escapezyra.game` can never change. The store name can.
