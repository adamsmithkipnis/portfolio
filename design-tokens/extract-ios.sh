#!/bin/bash
#
# Extract the iOS design tokens and regenerate the CSS and Tailwind files.
# Needs the full Xcode app with an iOS 27 simulator installed. See README.md.
#
#   bash design-tokens/extract-ios.sh               extract, generate, commit, push
#   bash design-tokens/extract-ios.sh --no-commit   extract and generate only
#   IOS_VERSION=26 bash design-tokens/extract-ios.sh   from another iOS version
#
set -euo pipefail
cd "$(dirname "$0")"

# The iOS major version to read values from. The shell simulates iOS 27; the
# desktop's tokens are macOS 26 (Tahoe). Never falls back to another version:
# to use one, name it.
IOS_VERSION="${IOS_VERSION:-27}"

UDID_PATTERN='[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}'

# Each of these reads an `xcrun simctl list ...` listing on stdin.

# The id of the first iPhone under an "-- iOS <version>.x --" heading.
pick_device() {
  awk -v want="$1" '
    /^-- / { ios = ($2 == "iOS") ? $3 : "" }
    /iPhone/ && index(ios, want ".") == 1 { print }' \
    | grep -oE "$UDID_PATTERN" | sed -n 1p || true
}

# The identifier of the first "iOS <version>.x" runtime.
pick_runtime() {
  awk -v want="$1" '$1 == "iOS" && index($2, want ".") == 1 { print $NF; exit }'
}

# The identifier of the newest plain iPhone model, or failing that any iPhone.
pick_device_type() {
  awk '
    /^iPhone/ { any = $0 }
    /^iPhone [0-9]+ \(/ { plain = $0 }
    END { print (plain != "" ? plain : any) }' \
    | sed -E 's/.*\((com\.apple\.[^)]*)\).*/\1/' | grep '^com\.apple\.' || true
}

step() { printf '\n==> %s\n' "$1"; }
fail() { printf '\nSTOPPED: %s\n' "$1" >&2; exit 1; }

# For checking the pickers above without Xcode: source this file with
# EXTRACT_IOS_LIB=1 and call them.
if [ -n "${EXTRACT_IOS_LIB:-}" ]; then return 0 2>/dev/null || exit 0; fi

step "Checking Xcode"
if ! xcrun simctl help >/dev/null 2>&1; then
  fail "Xcode is not the active developer directory. Run this once, then run the script again:
  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
fi
# sed reads to the end. `head` closes the pipe early, and under pipefail that
# killed the script here once.
xcodebuild -version | sed -n 1p

step "Finding an iPhone simulator on iOS $IOS_VERSION"
UDID=$(xcrun simctl list devices available | pick_device "$IOS_VERSION")
if [ -z "$UDID" ]; then
  # The runtime can be installed without any simulated iPhone made for it.
  RUNTIME=$(xcrun simctl list runtimes | pick_runtime "$IOS_VERSION")
  if [ -z "$RUNTIME" ]; then
    xcrun simctl list runtimes
    fail "No iOS $IOS_VERSION simulator is installed. In Xcode: Settings > Components, download iOS $IOS_VERSION, then run this again.
To extract from a different version on purpose, say which: IOS_VERSION=26 bash design-tokens/extract-ios.sh"
  fi
  DEVICE_TYPE=$(xcrun simctl list devicetypes | pick_device_type)
  [ -n "$DEVICE_TYPE" ] || fail "iOS $IOS_VERSION is installed but Xcode lists no iPhone model to simulate."
  echo "No iPhone exists for iOS $IOS_VERSION yet; creating one."
  UDID=$(xcrun simctl create "Design tokens iPhone" "$DEVICE_TYPE" "$RUNTIME")
fi
xcrun simctl list devices | grep "$UDID" | sed 's/^ */Using: /'

step "Starting the simulator (the first start can take a minute)"
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null

step "Building the extractor"
BIN="${TMPDIR:-/tmp}/extract-tokens-ios"
xcrun -sdk iphonesimulator swiftc -target "$(uname -m)-apple-ios17.0-simulator" \
  extract-tokens-ios.swift -o "$BIN"

step "Reading values from UIKit"
xcrun simctl spawn "$UDID" "$BIN" > tokens.ios.json.new
IOS_VERSION="$IOS_VERSION" node -e '
  const t = JSON.parse(require("fs").readFileSync("tokens.ios.json.new", "utf8"));
  const n = Object.keys(t.colors.light).length;
  if (n < 20) throw new Error("only " + n + " colours came back");
  const want = "iOS " + process.env.IOS_VERSION + ".";
  if (!t._meta.osVersion.startsWith(want)) throw new Error("expected " + want + "x but got " + t._meta.osVersion);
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
