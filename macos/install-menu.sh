#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
support="$HOME/Library/Application Support/SaveScreen"
app="$support/SaveScreen.app/Contents"
agents="$HOME/Library/LaunchAgents"
label=com.savescreen.menu
domain="gui/$(id -u)"
agent="$agents/$label.plist"
old="$agents/com.savescreen.browser.plist"

mkdir -p "$app/MacOS" "$agents"
swiftc -swift-version 6 -parse-as-library SaveScreenMenu.swift UnlockTransition.swift TavernWallpaper.swift LockMovies.swift AerialSync.swift -o "$support/SaveScreenMenu.new"
bash build-transition.sh "$app/Resources/Transition"
mv "$support/SaveScreenMenu.new" "$app/MacOS/SaveScreenMenu"
plutil -create xml1 "$app/Info.plist"
plutil -insert CFBundleIdentifier -string "$label" "$app/Info.plist"
plutil -insert CFBundleExecutable -string SaveScreenMenu "$app/Info.plist"
plutil -insert CFBundleName -string SaveScreen "$app/Info.plist"
plutil -insert CFBundlePackageType -string APPL "$app/Info.plist"
plutil -insert LSUIElement -bool YES "$app/Info.plist"
plutil -insert SaveScreenProject -string "$(cd .. && pwd -P)" "$app/Info.plist"
plutil -insert NSAppTransportSecurity -dictionary "$app/Info.plist"
plutil -insert NSAppTransportSecurity.NSAllowsLocalNetworking -bool YES "$app/Info.plist"
codesign --force --sign - "$support/SaveScreen.app"

plutil -create xml1 "$agent"
plutil -insert Label -string "$label" "$agent"
plutil -insert ProgramArguments -array "$agent"
plutil -insert ProgramArguments.0 -string "$app/MacOS/SaveScreenMenu" "$agent"
plutil -insert RunAtLoad -bool YES "$agent"
# Recreate the desktop layers after a crash. A normal Quit restores the
# wallpapers and exits successfully, so launchd leaves the app stopped.
plutil -insert KeepAlive -dictionary "$agent"
plutil -insert KeepAlive.SuccessfulExit -bool NO "$agent"
if launchctl print "$domain/$label" >/dev/null 2>&1; then
  launchctl bootout "$domain/$label"
fi
# launchd can take a moment to release the old label after bootout.
for attempt in 1 2 3 4 5; do
  if launchctl bootstrap "$domain" "$agent"; then
    break
  fi
  if [[ "$attempt" == 5 ]]; then exit 1; fi
  sleep 1
done
launchctl print "$domain/$label" >/dev/null

if [[ -f "$old" ]]; then
  if launchctl print "$domain/com.savescreen.browser" >/dev/null 2>&1; then
    launchctl bootout "$domain/com.savescreen.browser"
  fi
  mv "$old" "$support/com.savescreen.browser.$(date +%Y%m%d-%H%M%S).plist.bak"
fi
