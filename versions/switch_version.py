#!/usr/bin/env python3
"""DISABLED — version switching now lives in git.

This project used to switch between snapshot archives (v1 fantasy signboard,
v2 terminal screensaver) by deleting and re-extracting files. That predates the
git history, so running it now would OVERWRITE the current git working tree
(e.g. the 3D dragon version) with stale pre-git snapshots — and it produced
huge backups by tarring everything in the folder. It is therefore disabled.

Use git to switch/restore versions instead. The old archives are still in
versions/*.tar.gz if ever needed, but extracting them by hand would clobber
the current files.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

GIT_HELP = """\
Version management has moved to git. Useful commands:

  git log --oneline                 # list every version
  git stash                         # park uncommitted edits (e.g. message.txt)
  git checkout <commit-or-branch>   # switch to a version
  git checkout main                 # back to the current (3D dragon) version
"""


def main() -> None:
    print("⚠  switch_version.py is disabled.")
    print("   Running it would overwrite the current git version with a stale")
    print("   pre-git snapshot. Nothing was changed.\n")
    print(GIT_HELP)
    try:
        out = subprocess.run(
            ["git", "log", "--oneline", "-12"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        if out.stdout.strip():
            print("Recent versions:\n" + out.stdout)
    except OSError:
        pass
    sys.exit(1)


if __name__ == "__main__":
    main()
