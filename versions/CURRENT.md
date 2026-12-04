# Current Version

Snapshot: **Travelers' Inn** (Git tag `v3-travelers-inn`).

The Dragon screen shows a tavern door with a split wooden sign. Unlocking
opens the doors onto the corresponding room wallpaper, then reveals the
desktop. This snapshot predates any live desktop view through the doorway.
The Terminal screen remains available as a separate mode.

## Run from a fresh clone

```sh
npm ci
bash switch_version.sh dragon
python3 server.py
```

Point WebViewScreenSaver to `http://127.0.0.1:8765/`. Edit the sign at
`http://127.0.0.1:8765/control` or in `public/message.txt`. Use the control
panel or `bash switch_version.sh terminal` to change modes. The active mode
is local to each installation.

The server prefers `versions/dist-dragon/` when present, otherwise it uses
`dist/`. The checked-in Terminal bundle lives in `versions/dist-terminal/`.
Use Git tags for historical versions, not the retired `switch_version.py`.

## macOS menu and wallpapers

With Swift 6 and the macOS SDK installed, run `bash macos/install-menu.sh`
from the project root. This installs the menu app and its per-user LaunchAgent.
Keep the project at that path and the local server running.

Set the three Mac desktops to the matching files in `wallpapers/travelers-inn/`
(01 hearth, 02 taproom, 03 gallery). Right-click SaveScreen and enable
`Tavern Lock Background` and, for an extended Sidecar display, `iPad Guest Room`.
The fourth room is the 2388 x 1668 guest room.

Choose `Lock Transition > Cinematic Fade` to match this snapshot. Zoom
Compensation and Direct are alternatives. If macOS Reduce Motion is enabled,
automatic playback requires opting in to `Play with Reduce Motion`.
These preferences and the generated lock backgrounds are not stored in Git.
