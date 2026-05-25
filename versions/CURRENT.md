# Current Version

Active: **3D dragon screensaver** (git branch `main`).

## Versioning is now done with git (not switch_version.py)

`switch_version.py` is **disabled** — it would overwrite the current version
with an old pre-git snapshot. Use git instead:

```text
git log --oneline                 # list versions
git stash                         # park uncommitted edits first (e.g. message)
git checkout <commit-or-branch>   # view an older version
git checkout main                 # back to the 3D dragon version
```

## Run / edit

- Local URL: `http://127.0.0.1:8765` (run `python3 server.py`)
- Edit the message: open `http://127.0.0.1:8765/edit` (sticky-note editor),
  or edit `public/message.txt` directly.

The `dragon_flying_test.glb` model lives in `public/` (not committed — it is
gitignored because of its size). Large source assets (Blender installer, the
model zip) were moved out of the project to keep it lean:

```text
~/Desktop/dragon-assets/
```
