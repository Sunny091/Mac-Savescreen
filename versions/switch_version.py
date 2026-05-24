#!/usr/bin/env python3
"""Restore a saved screensaver version snapshot.

Usage:
  python3 versions/switch_version.py v1
  python3 versions/switch_version.py v2
"""
from __future__ import annotations

import argparse
import os
import shutil
import tarfile
from datetime import datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VERSIONS = ROOT / "versions"
ARCHIVES = {
    "v1": VERSIONS / "v1-fantasy-signboard-20260524.tar.gz",
    "v2": VERSIONS / "v2-terminal-screensaver-20260525.tar.gz",
}
LABELS = {
    "v1": "v1 - Fantasy Signboard",
    "v2": "v2 - Terminal Screensaver",
}
CURRENT = VERSIONS / "CURRENT.md"
MANAGED_PATHS = [
    "assets",
    "dist",
    "public",
    "src",
    "index.html",
    "package-lock.json",
    "package.json",
    "postcss.config.js",
    "server.py",
    "tailwind.config.js",
    "vite.config.js",
]
BACKUP_EXCLUDES = {
    "node_modules",
    "versions",
    "__pycache__",
    ".claude",
}


def make_backup(target_version: str) -> Path:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = VERSIONS / f"backup-before-{target_version}-{stamp}.tar.gz"

    with tarfile.open(backup, "w:gz") as tar:
        for item in ROOT.iterdir():
            if item.name in BACKUP_EXCLUDES:
                continue
            tar.add(item, arcname=item.name)

    return backup


def clear_managed_paths() -> None:
    for rel_path in MANAGED_PATHS:
        path = ROOT / rel_path
        if path.is_dir():
            shutil.rmtree(path)
        elif path.exists():
            path.unlink()


def write_current(version: str) -> None:
    CURRENT.write_text(
        f"""# Current Version

Current active version: `{LABELS[version]}`

Active local URL:

```text
http://127.0.0.1:8765
```

Editable message file:

```text
public/message.txt
```

Switch versions with:

```text
python3 versions/switch_version.py v1
python3 versions/switch_version.py v2
```
""",
        encoding="utf-8",
    )


def safe_extract(archive: Path) -> None:
    root = ROOT.resolve()
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar.getmembers():
            target = (ROOT / member.name).resolve()
            if os.path.commonpath([root, target]) != str(root):
                raise RuntimeError(f"Unsafe archive member: {member.name}")
        tar.extractall(ROOT)


def main() -> None:
    parser = argparse.ArgumentParser(description="Switch screensaver versions.")
    parser.add_argument("version", choices=sorted(ARCHIVES), help="Version to restore")
    args = parser.parse_args()

    archive = ARCHIVES[args.version]
    if not archive.exists():
        raise SystemExit(f"Missing archive: {archive}")

    backup = make_backup(args.version)
    clear_managed_paths()
    safe_extract(archive)
    write_current(args.version)

    print(f"Switched to {args.version}")
    print(f"Backup saved at {backup}")
    print("If server.py is already running, the live ./dist is picked up automatically.")


if __name__ == "__main__":
    main()
