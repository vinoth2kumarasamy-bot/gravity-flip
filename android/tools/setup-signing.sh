#!/usr/bin/env bash
# Run this once in GitHub Codespaces. It makes your Play Store upload key and saves it in GitHub Secrets.
# The password is never shown. DRY_RUN=1 makes and checks the key only.
set -euo pipefail
repo=vinoth2kumarasamy-bot/gravity-flip; key="$HOME/escape-zyra-upload.p12"
[ -e "$key" ] && { echo "A key already exists: $key. Nothing was changed."; exit 1; }
umask 077; pass=$(openssl rand -hex 24)
KP="$pass" keytool -genkeypair -storetype PKCS12 -keystore "$key" -storepass:env KP -alias upload -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Escape Zyra" 2>/dev/null
KP="$pass" keytool -list -keystore "$key" -storepass:env KP -alias upload >/dev/null && echo "Key made and checked."
if [ "${DRY_RUN:-}" = 1 ]; then rm -f "$key"; echo "Practice run: key removed, nothing saved."; exit 0; fi
unset GITHUB_TOKEN GH_TOKEN; gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web --scopes repo
base64 -w0 "$key" | gh secret set UPLOAD_KEY_BASE64 --repo "$repo"; printf %s "$pass" | gh secret set UPLOAD_KEY_PASSWORD --repo "$repo"
echo "Done. Both secrets are saved in GitHub. The next build makes a signed Play Store file."
