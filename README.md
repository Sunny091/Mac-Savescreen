<h1 align="center">SaveScreen</h1>
<p align="center"><strong>Leave a note on the tavern door. Unlock your Mac and step inside.</strong></p>
<p align="center">
  <a href="docs/README.zh-TW.md">繁體中文</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#travelers-inn">Wallpapers</a> ·
  <a href="docs/guide.md">Setup &amp; development</a>
</p>

![SaveScreen's split oak sign opens with the doors to reveal the taproom](docs/media/arrival.webp)

<p align="center"><sub>TRAVELERS' INN &nbsp; / &nbsp; CINEMATIC FADE &nbsp; / &nbsp; TAPROOM</sub></p>

SaveScreen is a message screensaver for macOS. Write once in the menu bar and every display picks up the same note. Choose the painted inn or a quiet terminal. With the optional Swift companion, the doors can open directly onto your running apps or into the illustrated rooms above.

## One note, two screensavers

| Dragon | Terminal |
| :--- | :--- |
| ![Handwritten message on the tavern door](docs/media/dragon.jpg) | ![The same message at a glowing prompt](docs/media/terminal.jpg) |
| The lettering shrinks, then the plaque grows. On unlock, the sign splits along the grain and swings with the doors. | Your note types itself out in mint green. The cursor keeps blinking until the next edit. On unlock, the text collapses into a line of light. |

## Quick start

Use **Node.js 22 with npm** and **Python 3.10+**. You can try both scenes in a browser before changing any macOS settings.

```sh
git clone https://github.com/Sunny091/Mac-Savescreen.git
cd Mac-Savescreen
npm ci
npm run build
python3 server.py
```

1. Leave the server running. Open [the screensaver](http://127.0.0.1:8765/) and [the editor](http://127.0.0.1:8765/control) in separate tabs.
2. Type a note or switch modes. The editor saves automatically. Open screensavers pick up changes in about two seconds.
3. To run it when your Mac is idle, install [WebViewScreenSaver](https://github.com/liquidx/webviewscreensaver/releases), select it in System Settings and set its page to `http://127.0.0.1:8765/`. Use the same URL on each display.

**Prefer a text editor?** Edit `public/message.txt` in UTF-8. The server creates it from [the example](public/message.example.txt) on first launch. Line breaks work in both modes. No rebuild is needed.

```sh
./switch_version.sh terminal
./switch_version.sh dragon
./switch_version.sh status
```

> **Updating from [v3](https://github.com/Sunny091/Mac-Savescreen/tree/v3-travelers-inn)?** Back up `public/message.txt` before pulling. It used to be tracked. Restore your note after the update, rebuild, and restart the server. [Migration notes](docs/guide.md#updating-from-v3)

## Travelers' Inn

<p align="center">
  <a href="wallpapers/travelers-inn/01-left-hearth.png"><img width="9.7%" src="docs/media/01-left-hearth.jpg" alt="Hearth"></a>
  <a href="wallpapers/travelers-inn/02-center-taproom.png"><img width="30.6%" src="docs/media/02-center-taproom.jpg" alt="Taproom"></a>
  <a href="wallpapers/travelers-inn/03-right-gallery.png"><img width="30.6%" src="docs/media/03-right-gallery.jpg" alt="Gallery"></a>
  <a href="wallpapers/travelers-inn/04-ipad-guestroom.png"><img width="24.7%" src="docs/media/04-ipad-guestroom.jpg" alt="Guest room"></a>
</p>

<p align="center"><sub>01 &nbsp; Hearth &nbsp; / &nbsp; 02 &nbsp; Taproom &nbsp; / &nbsp; 03 &nbsp; Gallery &nbsp; / &nbsp; 04 &nbsp; Guest room</sub></p>

Select a painting for its full-resolution PNG. The set pairs a **1440 × 2560** portrait hearth with two **2560 × 1440** landscapes and a **2388 × 1668** iPad guest room. A single display works too.

**Firelight.** Lanterns sway on the screensaver and during the door transition. With the menu app running, candles and hearths also move on the four room desktops, casting light on the surrounding wood and stone. The PNGs and macOS password background remain still. Reduce Motion pauses the fire.

### Add the menu bar and unlock animation

With Swift 6 and the macOS SDK installed, run this from the project directory in a second terminal:

```sh
bash macos/install-menu.sh
```

<p align="center">
  <img width="48%" src="docs/media/dragon-editor.png" alt="Tavern message editor">
  <img width="48%" src="docs/media/terminal-editor.png" alt="Terminal message editor">
</p>

1. In System Settings, assign each display its original file from [the room collection](wallpapers/travelers-inn/). Keep the names and paths intact.
2. Click SaveScreen in the menu bar. Choose **Dragon**, turn on **Unlock**, set the duration (1–3 seconds) and press **Preview**.
3. Right-click the icon and choose **Door Reveal → Live Desktop** (default when supported) to see each display's actual windows through the opening. Choose **Tavern Interior** and **Lock Transition → Cinematic Fade** to reproduce the animation above.
4. Optionally enable **Tavern Lock Background** for the closed door on lock, and **iPad Guest Room** for an extended Sidecar display.

The installer starts the menu app at login, **not** the Python server. Keep the repository in place and the server running.

> **What appears on lock?** macOS still handles authentication. In Dragon mode the companion can set the door as the system wallpaper and draw each room beneath the desktop icons. Live Desktop uses transparency, not a saved screenshot. You see the windows as they are at unlock. Your note may be visible while locked and stored in local wallpaper images, so keep it non-sensitive.

For animated lock backgrounds, the optional [Aerial integration](docs/guide.md#aerial-movie-sync) renders Dragon or Terminal movies from the same menu bar editor. Updates take time to render and play. WebViewScreenSaver remains the default.

## Under the hood

| Layer | Source |
| :--- | :--- |
| Screensavers | [React, Tailwind and sign fitting](src/) |
| Local editor and state | [HTML editor](control.html) · [Python server](server.py) |
| Menu, wallpaper and playback | [Swift, AppKit and WebKit](macos/) · [Door scene](macos/transition/) |
| Artwork | [Original PNGs](wallpapers/travelers-inn/) · [Art direction](wallpapers/travelers-inn-prompts.md) |

[Setup, troubleshooting, removal and tests](docs/guide.md) · [Original Travelers' Inn snapshot](https://github.com/Sunny091/Mac-Savescreen/tree/v3-travelers-inn)
