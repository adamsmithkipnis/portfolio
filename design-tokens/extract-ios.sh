#!/bin/bash
#
# Extract the iOS design tokens and regenerate the CSS and Tailwind files.
# Needs the full Xcode app with an iOS 26 simulator installed. See README.md.
#
#   bash design-tokens/extract-ios.sh            extract, generate, commit, push
#   bash design-tokens/extract-ios.sh --no-commit   extract and generate only
#
set -euo pipefail
cd "$(dirname "$0")"

step() { printf '\n==> %s\n' "$1"; }
fail() { printf '\nSTOPPED: %s\n' "$1" >&2; exit 1; }

step "Checking Xcode"
if ! xcrun simctl help >/dev/null 2>&1; then
  fail "Xcode is not the active developer directory. Run this once, then run the script again:
  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
fi
xcodebuild -version | head -1

step "Finding an iOS 26 iPhone simulator"
# awk keeps the iPhone lines under an "-- iOS 26.x --" heading; grep pulls the id.
UDID=$(xcrun simctl list devices available | awk '
  /^-- /      { ios = ($2 == "iOS") ? $3 : "" }
  /iPhone/ && ios ~ /^26/ { print }' \
  | grep -oE '[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}' | head -1 || true)
if [ -z "$UDID" ]; then
  xcrun simctl list runtimes
  fail "No iPhone simulator on iOS 26 is installed. In Xcode: Settings > Components, download iOS 26, then run this again."
fi
xcrun simctl list devices available | grep "$UDID" | sed 's/^ */Using: /'

step "Starting the simulator (the first start can take a minute)"
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null

step "Building the extractor"
BIN="${TMPDIR:-/tmp}/extract-tokens-ios"
xcrun -sdk iphonesimulator swiftc -target "$(uname -m)-apple-ios17.0-simulator" \
  extract-tokens-ios.swift -o "$BIN"

step "Reading values from UIKit"
xcrun simctl spawn "$UDID" "$BIN" > tokens.ios.json.new
node -e '
  const t = JSON.parse(require("fs").readFileSync("tokens.ios.json.new", "utf8"));
  const n = Object.keys(t.colors.light).length;
  if (n < 20) throw new Error("only " + n + " colours came back");
  console.log(t._meta.osVersion + " on " + t._meta.device + ": " + n + " colours, " +
    Object.keys(t.typography.ramp).length + " type styles");
' || { rm -f tokens.ios.json.new; fail "The extractor ran but its output is not usable. Send the messages above to Claude."; }
mv tokens.ios.json.new tokens.ios.json

step "Generating CSS and Tailwind files"
node build-tokens.mjs ios

if [ "${1:-}" = "--no-commit" ]; then
  step "Done. Files written, nothing committed."
  exit 0
fi

step "Committing and pushing"
git add tokens.ios.json tokens.ios.css tailwind.tokens.ios.js
if git diff --cached --quiet; then
  echo "Nothing changed since the last extraction."
else
  git commit -q -m "Extract iOS design tokens from UIKit"
  git push
fi

step "Done. Tell Claude the tokens are pushed."
