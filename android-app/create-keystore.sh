#!/usr/bin/env bash
# ONE-TIME: creates the permanent signing key for the S2C CRM Android app.
# Every APK must be signed with this same key, otherwise phones refuse the update
# ("package conflicts with existing package"). Keep the .jks file safe: lose it and every user must reinstall.
set -euo pipefail
command -v keytool >/dev/null || { echo "keytool not found. Install a JDK (Java 17) first."; exit 1; }
OUT="${1:-.}"; JKS="$OUT/s2c-release.jks"; TXT="$OUT/s2c-signing-secrets.txt"
[ -e "$JKS" ] && { echo "$JKS already exists. Refusing to overwrite the key."; exit 1; }
PASS=$(openssl rand -hex 16)
keytool -genkeypair -storetype PKCS12 -keystore "$JKS" -alias s2c -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$PASS" -keypass "$PASS" -dname "CN=S2C CRM, O=S2C, C=IN" >/dev/null
B64=$(base64 < "$JKS" | tr -d '\n')
cat > "$TXT" <<EOT
Add these 4 secrets in GitHub > your repo > Settings > Secrets and variables > Actions > New repository secret

ANDROID_KEYSTORE_PASSWORD = $PASS
ANDROID_KEY_PASSWORD      = $PASS
ANDROID_KEY_ALIAS         = s2c
ANDROID_KEYSTORE_BASE64   = $B64
EOT
echo "Created: $JKS  (back it up somewhere safe, do NOT commit it)"
echo "Secret values saved in: $TXT (delete this file after adding the secrets)"
