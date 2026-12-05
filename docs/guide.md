# SaveScreen field guide

[English overview](../README.md) · [繁體中文](README.zh-TW.md)

## What runs where

| Process | Responsibility | Required for |
| :--- | :--- | :--- |
| `python3 server.py` | Serves one Vite build and the editor on `127.0.0.1:8765` | Browser, screensaver and menu editor |
| WebViewScreenSaver | Loads the local page when macOS starts its screensaver | Idle display |
| SaveScreen.app | Hosts the editor, manages wallpaper layers and plays transitions with AppKit and WebKit | Menu bar, lock artwork and unlock effects |

The browser and menu share **one message and one mode**. Room artwork is per display. The server has no user accounts or authentication. Keep it on loopback. Other local processes can read and change the note. Do not use it for private information.

## Updating from v3

Before updating, copy `public/message.txt` outside the checkout. Keep any custom artwork you need too. A fresh clone is the easiest option if you have local edits. The [v3 snapshot](https://github.com/Sunny091/Mac-Savescreen/tree/v3-travelers-inn) preserves the original tracked files, including its sample state. Ignoring a file in newer commits does not erase earlier copies.

1. If moving the project, disable the wallpaper options and quit the menu app first. Stop the old server.
2. Update the checkout or clone it again. Restore your note to `public/message.txt`. Run `npm ci` and `npm run build`.
3. Start `python3 server.py` again, or restart your existing server service. Update any service paths if you moved the project. Only one instance can use port 8765.
4. If using the menu app, rerun `bash macos/install-menu.sh`. Reassign room files if their paths changed.

The old per-mode bundles in `versions/dist-*` are no longer used. Both modes ship in `dist/`. Use `./switch_version.sh status` to check your selection.

## Display setup

Use extended displays. In System Settings, select the **original PNG** from [Travelers' Inn](../wallpapers/travelers-inn/) for each participating desktop. Do this before enabling **Tavern Lock Background**.

| File | Suggested placement | Pixels |
| :--- | :--- | :--- |
| [01-left-hearth.png](../wallpapers/travelers-inn/01-left-hearth.png) | Portrait, left | 1440 × 2560 |
| [02-center-taproom.png](../wallpapers/travelers-inn/02-center-taproom.png) | Landscape, center | 2560 × 1440 |
| [03-right-gallery.png](../wallpapers/travelers-inn/03-right-gallery.png) | Landscape, right | 2560 × 1440 |
| [04-ipad-guestroom.png](../wallpapers/travelers-inn/04-ipad-guestroom.png) | Extended iPad | 2388 × 1668 |

When any desktop has a recognized room filename, only matching displays participate in the transition. With no matches, preview and playback use orientation and left-to-right order. The lock wallpaper feature needs the original project files, not just matching names. Automatic iPad assignment looks for an extended display named Sidecar. If detection fails, assign the guest room manually.

In Dragon mode, **Tavern Lock Background** sets a rendered door as the system wallpaper. A window underneath Finder icons shows the room while you work. Switching to Terminal restores the room wallpaper. This feature does not replace the sign-in screen or guarantee which background macOS shows at startup.

## Firelight

The [shared renderer](../src/firelight.js) anchors the flames in the source painting's pixel coordinates. A [Three.js volume shader](../src/flameVolume.js) samples the rising gas from front to back. Candles have a narrow hot shell, while lanterns and logs have overlapping tongues. Only the small flame patches are rendered in 3D. Without WebGL 2, the original painted flames remain visible with moving light. The browser, transition and desktop use the same cover crop. If you replace the art, update the anchors too.

Keep the menu app running for animated room desktops. The effect follows the assigned room files even with **Tavern Lock Background** off or Terminal selected. The downloaded PNG files stay unchanged. Reduce Motion pauses the fire independently of **Play with Reduce Motion**, which controls unlock playback.

With the default WebViewScreenSaver setup, flames move during the saver but the macOS password background uses a still image.

### Aerial movie sync

Optional, tested with [Aerial 4.1.12](https://aerialscreensaver.github.io/download/). Aerial replaces the macOS wallpaper and saver provider. It does not replace SaveScreen's editor, room windows or unlock animation. macOS controls when video runs on the lock screen. This does not customize startup or FileVault.

1. Record the previous wallpaper and saver on each display and Space. Connect Sidecar if used. Assign the room images first and reinstall the menu app with `bash macos/install-menu.sh`.
2. Before switching providers, right-click SaveScreen and enable **Sync Movies to Aerial** so it remembers the rooms. If Aerial has not created My Videos yet, open it and retry. Keep both apps running.
3. Choose Aerial as wallpaper and saver. In Video Library select **Independent**, loop in order at **1x**, and create one playlist per resolution. Each playlist needs exactly the matching `SaveScreen-SIZE.mov` and `SaveScreen-SIZE-loop.mov` from **My Videos**. Shift-click Play to assign it to each matching display. Identical displays can use the same playlist.
4. Edit the message or select Dragon / Terminal in SaveScreen as usual. Reopen its right-click menu to check export progress. A new resolution needs a new playlist. Do not rename or reimport the managed files.

**Match the lock screen clock.** These settings are local to each Mac and are not applied by the SaveScreen installer.

1. In **System Settings → Wallpaper → Clock Appearance**, set **Show Large Clock** to **Screen Saver and Lock Screen**. macOS now supplies the date and time in both views.
2. In **Aerial → Video Library → Home → Edit Overlays**, select the extra **Clock** layer, if present, and choose **Remove Overlay** in the inspector.
3. If a second line of text appears above the sign, select the unwanted **Message** layer and remove it the same way. This leaves the SaveScreen sign and `public/message.txt` unchanged. No movie export is needed.

A shared overlay layout applies to all displays. With separate layouts, repeat the Aerial steps for each affected display.

**Timing.** After three quiet seconds, SaveScreen renders each connected size in the background. A fresh Dragon batch can take several minutes. Movies are silent 16-second loops. The two names share storage but make Aerial open the updated file when it advances. A paused display may keep the old note. For immediate refresh **after export**, use Aerial → Video Library → Home → Next video (all displays). Aerial's Auto-Advance is an optional fallback. Library thumbnails may lag behind playback.

For faster updates, turn off **Aerial Settings → Wallpaper → Pause when wallpaper is hidden**. Otherwise the room windows or other apps can pause the underlying video. Continuous playback uses more energy. Sleep, thermal pauses and macOS lock behavior can still delay updates.

**Privacy.** Notes are baked into the video. Keep them non-sensitive. The private cache is in `~/Library/Application Support/SaveScreen/AerialMovies`. Publication uses owner-only hard links in `/Users/Shared/Aerial/My Videos` on the same volume. Aerial can make its own shared thumbnails. Older media may persist in caches or for disconnected displays.

**Revert.** In System Settings reselect WebViewScreenSaver and the original room wallpaper on each display and Space. Disable **Sync Movies to Aerial** to remove the managed library files. Quit Aerial, undo any new login item and remove only the playlists created for this setup. Quitting alone does not change the macOS provider. Keep unrelated Aerial data intact. The original **Tavern Lock Background** setting governs native room wallpapers again.

### Experimental movie export

Run `bash macos/export-lock-videos.sh` on your Mac after `npm ci` and first launch. Connect the displays you want to export, including Sidecar. The script builds a temporary renderer and creates a new folder in `~/Movies/SaveScreen/`. You can pass a different output directory as the first argument.

Each distinct resolution and display scale gets one silent, 16-second HEVC MOV at 30 fps. Identical monitors share a file. The renderer samples a repeating airflow path and omits the duplicate endpoint. It draws only the closed Dragon door, not your desktop. Export requires WebGL 2 and renders motion even when the live display uses Reduce Motion.

**The message is part of the video.** Keep the files private and export again after editing the message. Export does not install a wallpaper provider, select a screensaver, or change the macOS password background. To inspect the files, open them in QuickTime Player and enable looping.

To check a batch, substitute its folder in the last command:

```sh
out="$(mktemp -d)"
swiftc -swift-version 6 -parse-as-library tests/LockMovieCheck.swift -o "$out/check"
"$out/check" "$HOME/Movies/SaveScreen/YOUR-EXPORT-FOLDER"/*.mov
```

## Door reveal

Right-click SaveScreen and choose **Door Reveal**. This preference applies to Dragon previews and playback on all participating displays. It is independent of the lock background and transition timing.

Each display prepares its own motion tracks before playback. The panels share a start time instead of sending every door position across the WebKit bridge. During the brief camera move, the exterior uses a prepared flame image with animated glow. The room desktop and Aerial movies retain the full fire simulation.

- **Live Desktop** (default where available) keeps the doors opaque while closed. As they open, transparent areas expose the windows underneath at their actual size. Nothing captures or restores the pre-lock window arrangement. If a window changes while locked, you see its current state.
- **Tavern Interior** reveals the room painting first and fades to the desktop at the end.

Transparent pages rely on WebKit's non-public macOS `drawsBackground` setting. If the setter is unavailable, the menu disables Live Desktop and uses the room. After a macOS update, use Preview to check the result. Select Tavern Interior if the opening appears solid white.

## Troubleshooting

| Symptom | What to check |
| :--- | :--- |
| Editor offline or blank saver | Open [the local page](http://127.0.0.1:8765/). Build the site and keep the Python process running. Reopen the menu. |
| Browser works but idle display is wrong | Confirm the selected saver and its URL on the affected display. The menu app does not install or select WebViewScreenSaver. |
| Preview works but unlock does not animate | Enable **Unlock**. Automatic playback respects Reduce Motion unless you explicitly select **Play with Reduce Motion**. |
| A jump when unlocking | macOS controls its own zoom and notification timing. Try **Cinematic Fade**, **Zoom Compensation** with **Unlock Zoom**, or **Direct**. On 1× displays try **Actual Size Lock Background**. |
| Door on the desktop after an interrupted exit | Reopen SaveScreen and disable **Tavern Lock Background**, or reselect the original room in System Settings. |
| Web scene changed but the animation did not | Rebuild the web app and reinstall the menu app. Its WebKit scene is bundled separately. |

## Removal

1. Connect affected displays. Disable **iPad Guest Room** first, then **Tavern Lock Background**. Select **Quit SaveScreen**. Check the restored wallpapers before moving any files.
2. Choose another macOS screensaver. Stop the Python server with Control-C, or disable the service you configured for it.
3. If installed, unload the menu login agent with `launchctl bootout "gui/$(id -u)/com.savescreen.menu"`. Move `~/Library/LaunchAgents/com.savescreen.menu.plist` to the Trash to prevent it loading on the next login.
4. In `~/Library/Application Support/SaveScreen/`, remove `SaveScreen.app` and, once no wallpaper uses it, `LockArt/`. The latter can contain rendered messages. Leave any personal archives intact.

## Development

Start the [production server](../server.py) first. In another terminal, `npm run dev` starts Vite with hot reload and proxies the editor and state routes to Python. Rebuild with `npm run build` to update the page served on port 8765.

| Interface | Local source |
| :--- | :--- |
| `GET /` | Built React app. [App.jsx](../src/App.jsx) polls mode and message. |
| `GET /control` or `/edit` | [Editor](../control.html), also embedded in the Swift popover. |
| `GET /message.txt`, `POST /message` | Plain UTF-8 in `public/message.txt`. First launch seeds it only if missing. |
| `GET /version`, `POST /version` | Plain `dragon` or `terminal` in `versions/active`. Defaults to Dragon. |

POST bodies are raw text, at most 1 MiB. Neither local state file belongs in Git. Vite does not copy the public directory into the build.

The [sign layout](../src/components/fitSign.js) and [plaque styling](../src/sign.css) are shared by React and the [unlock scene](../macos/transition/scene.js). If the text would fall below 28 px, the board grows, then scrolls very long notes. The [Swift controller](../macos/UnlockTransition.swift) drives all participating panels with the same progress value. Reinstall after changing Swift, shared artwork or transition code.

### Verification

Run from the repository root after `npm ci`. Browser tests use a temporary build, simulated messages and Chromium. They do not change the desktop.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install playwright
python3 -m playwright install chromium
npm test
```

For just the local HTTP tests, use `python3 -m unittest discover -s tests` (standard library only). To check the native code without installing the app:

```sh
swiftc -swift-version 6 -parse-as-library -typecheck macos/*.swift
out="$(mktemp -d)"
swiftc -swift-version 6 -parse-as-library macos/UnlockTransition.swift macos/LockMovies.swift macos/AerialSync.swift tests/AerialLibraryCheck.swift -o "$out/library"
"$out/library"
```

To check the native doorway alpha on a Mac with transparent WebKit support, run the following in a graphical session. It renders only SaveScreen's own content offscreen.

```sh
out="$(mktemp -d)"
bash macos/build-transition.sh "$out"
swiftc -swift-version 6 -parse-as-library macos/UnlockTransition.swift tests/DoorRevealCheck.swift -o "$out/check"
"$out/check" "$out"
```

To test actual room playback, leave Reduce Motion off and use the same assets directory. This briefly displays the assigned rooms below Finder icons and samples only the test WebViews.

```sh
swiftc -swift-version 6 -parse-as-library macos/UnlockTransition.swift macos/TavernWallpaper.swift tests/FirelightCheck.swift -o "$out/fire"
"$out/fire" "$out"
```

The other [native checks](../tests/) require a graphical Mac session. Run them deliberately: `UnlockTransitionSmoke.swift` displays overlays, `LockFrameCheck.swift` compares lock artwork, and `TavernWallpaperSmoke.swift` temporarily changes wallpapers. Browser tests cannot verify the timing of a real macOS unlock.
