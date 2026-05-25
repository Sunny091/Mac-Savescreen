#!/usr/bin/env python3
"""Mirror the macOS Stickies (便條紙) note into public/message.txt.

Type in a sticky and the screensaver message follows it. The most-recently
edited sticky wins. Runs as a background launchd agent (see stickies_sync.plist
and the install commands in CURRENT.md). macOS stores each note as an .rtfd
bundle; `textutil` converts it to plain text.
"""
from __future__ import annotations

import subprocess
import sys
import time
from pathlib import Path


def log(*args) -> None:
    print(time.strftime("%H:%M:%S"), *args, file=sys.stderr, flush=True)

HERE = Path(__file__).resolve().parent
MESSAGE = HERE / "public" / "message.txt"
STICKIES = (
    Path.home()
    / "Library/Containers/com.apple.Stickies/Data/Library/Stickies"
)
POLL_SECONDS = 1.5


def newest_note() -> Path | None:
    if not STICKIES.is_dir():
        return None
    notes = sorted(
        STICKIES.glob("*.rtfd"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    return notes[0] if notes else None


def extract_text(note: Path) -> str | None:
    try:
        result = subprocess.run(
            ["textutil", "-convert", "txt", "-stdout", str(note)],
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.rstrip("\n")


def main() -> None:
    log("stickies_sync started; watching", STICKIES)
    try:
        n = len(list(STICKIES.glob("*.rtfd"))) if STICKIES.is_dir() else "DIR-NOT-VISIBLE"
    except OSError as exc:
        n = f"OSError {exc}"
    log("diagnostic: is_dir=", STICKIES.is_dir(), " notes=", n)
    warned = False
    while True:
        note = newest_note()
        if note is not None:
            text = extract_text(note)
            if text is None:
                if not warned:
                    log("WARN: could not read sticky (textutil/permission?)", note)
                    warned = True
            else:
                warned = False
                # the sticky is the source of truth: rewrite whenever the file
                # differs from it (self-healing if message.txt is changed elsewhere)
                try:
                    current = MESSAGE.read_text(encoding="utf-8") if MESSAGE.exists() else None
                except OSError:
                    current = None
                if text != current:
                    try:
                        MESSAGE.parent.mkdir(parents=True, exist_ok=True)
                        MESSAGE.write_text(text, encoding="utf-8")
                        log("synced ->", repr(text[:60]))
                    except OSError as exc:
                        log("ERROR writing message.txt:", exc)
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
