#!/usr/bin/env python3
"""Tiny HTTP server for the fantasy screensaver.

When a Vite build exists, static assets are served from ./dist. The
message endpoint still reads ./public/message.txt so the displayed text
can be edited without rebuilding the React app.
"""
import http.server
import os
import threading
import time
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC_MESSAGE = os.path.join(HERE, "public", "message.txt")
LEGACY_MESSAGE = os.path.join(HERE, "message.txt")
DIST = os.path.join(HERE, "dist")
CONTROL_FILE = os.path.join(HERE, "control.html")

# Version switching: the active version is just a pointer file; the server
# serves versions/dist-<version>/. No git checkout at runtime (robust).
VERSIONS_DIR = os.path.join(HERE, "versions")
ACTIVE_FILE = os.path.join(VERSIONS_DIR, "active")
VALID_VERSIONS = ("dragon", "terminal")


def active_version() -> str:
    try:
        with open(ACTIVE_FILE) as handle:
            value = handle.read().strip()
        if value in VALID_VERSIONS:
            return value
    except OSError:
        pass
    return "dragon"


def set_active_version(value: str) -> bool:
    if value not in VALID_VERSIONS:
        return False
    try:
        os.makedirs(VERSIONS_DIR, exist_ok=True)
        with open(ACTIVE_FILE, "w") as handle:
            handle.write(value)
        return True
    except OSError:
        return False

# Fallback control panel. The designed version lives in ./control.html so it
# can be edited without digging through Python string escaping.
CONTROL_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>\U0001F409 screensaver</title>
<style>
  html, body { margin: 0; height: 100%; }
  body {
    background: linear-gradient(165deg, #1b2230 0%, #0d121a 100%);
    color: #cdd7e4;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    display: flex; flex-direction: column;
  }
  .lbl {
    padding: 11px 14px 4px; font-size: 10.5px; letter-spacing: 0.07em;
    color: #6b7c91; text-transform: uppercase;
    -webkit-user-select: none; user-select: none;
  }
  .seg { display: flex; gap: 7px; padding: 0 12px; }
  .seg button {
    flex: 1 1 0; min-width: 0; white-space: nowrap;
    padding: 10px 4px; border: 1px solid #2c3a4d; border-radius: 11px;
    background: #141b26; color: #9fb0c4; font-size: 13.5px; cursor: pointer;
    transition: background .15s, color .15s, border-color .15s;
  }
  .seg button.on { background: #2a6cf0; border-color: #2a6cf0; color: #fff; font-weight: 600; }
  textarea {
    flex: 1; margin: 4px 12px 6px; box-sizing: border-box;
    border: 1px solid #2c3a4d; border-radius: 11px; background: #0b1019;
    color: #e7eef7; resize: none; outline: 0; padding: 11px 13px;
    font-family: inherit; font-size: 17px; line-height: 1.45;
  }
  textarea::placeholder { color: #4f6075; }
  #status { padding: 0 14px 10px; font-size: 11px; color: #6b7c91; min-height: 14px; }
</style>
</head>
<body>
  <div class="lbl">version</div>
  <div class="seg">
    <button id="v-dragon" onclick="setVer('dragon')">\U0001F409 Dragon</button>
    <button id="v-terminal" onclick="setVer('terminal')">\U0001F4BB Terminal</button>
  </div>
  <div class="lbl">message</div>
  <textarea id="t" placeholder="Type the screensaver message…" spellcheck="false"></textarea>
  <div id="status">—</div>
<script>
  const t = document.getElementById("t");
  const s = document.getElementById("status");
  function paintVer(v) {
    document.getElementById("v-dragon").classList.toggle("on", v === "dragon");
    document.getElementById("v-terminal").classList.toggle("on", v === "terminal");
  }
  fetch("/version").then(r => r.text()).then(v => paintVer(v.trim()));
  function setVer(v) {
    paintVer(v);
    s.textContent = "switching…";
    fetch("/version", { method: "POST", headers: { "Content-Type": "text/plain" }, body: v })
      .then(r => { s.textContent = r.ok ? "now showing: " + v : "error"; })
      .catch(() => { s.textContent = "offline"; });
  }
  fetch("/message.txt?_=" + Date.now(), { cache: "no-store" })
    .then(r => r.text()).then(x => { t.value = x; });
  let timer;
  function save() {
    s.textContent = "saving…";
    fetch("/message", { method: "POST", headers: { "Content-Type": "text/plain" }, body: t.value })
      .then(r => { s.textContent = r.ok ? "saved ✓" : "error"; })
      .catch(() => { s.textContent = "offline"; });
  }
  t.addEventListener("input", () => {
    clearTimeout(timer); s.textContent = "…"; timer = setTimeout(save, 400);
  });
</script>
</body>
</html>
"""


def control_page() -> bytes:
    try:
        with open(CONTROL_FILE, "rb") as handle:
            page = handle.read().decode("utf-8")
    except OSError:
        page = CONTROL_PAGE
    version = active_version()
    mode = "Calm terminal mode" if version == "terminal" else "Dragon cinematic mode"
    page = page.replace("__ACTIVE_VERSION__", version)
    page = page.replace("__ACTIVE_MODE__", mode)
    return page.encode("utf-8")


def static_root() -> str:
    """Serve the active version's build, resolved fresh on every request."""
    version_dir = os.path.join(VERSIONS_DIR, "dist-" + active_version())
    if os.path.isdir(version_dir):
        return version_dir
    return DIST if os.path.isdir(DIST) else HERE

RESET_SECONDS = 30.0

_lock = threading.Lock()
_landscape_counter = 0
_landscape_last = 0.0
_clients = {}


def assign_role(w: int, h: int, x: int | None = None, cid: str | None = None) -> str:
    global _landscape_counter, _landscape_last
    if h > w:
        return "left"
    if x is not None:
        if x >= 1800:
            return "right"

    with _lock:
        now = time.time()

        if cid:
            if now - _landscape_last > RESET_SECONDS:
                _clients.clear()
            _landscape_last = now
            existing = _clients.get(cid, {})
            _clients[cid] = {
                "first_seen": existing.get("first_seen", now),
                "last_seen": now,
                "w": w,
                "h": h,
                "x": x,
            }
            stale = [key for key, data in _clients.items() if now - data["last_seen"] > RESET_SECONDS]
            for key in stale:
                _clients.pop(key, None)

            landscapes = [
                (key, data)
                for key, data in _clients.items()
                if data["w"] >= data["h"]
            ]
            usable_xs = [data["x"] for _, data in landscapes if data["x"] is not None and data["x"] >= 1800]
            if usable_xs:
                landscapes.sort(key=lambda item: item[1]["x"] if item[1]["x"] is not None else item[1]["first_seen"])
            else:
                landscapes.sort(key=lambda item: (item[1]["first_seen"], item[0]))

            for idx, (key, _) in enumerate(landscapes):
                if key == cid:
                    return "center" if idx == 0 else "right"

        if now - _landscape_last > RESET_SECONDS:
            _landscape_counter = 0
        idx = _landscape_counter
        _landscape_counter += 1
        _landscape_last = now
    return "center" if idx == 0 else "right"


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=static_root(), **kwargs)

    def log_message(self, *args, **kwargs):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/message":
            try:
                length = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                length = 0
            body = self.rfile.read(length) if length > 0 else b""
            try:
                os.makedirs(os.path.dirname(PUBLIC_MESSAGE), exist_ok=True)
                with open(PUBLIC_MESSAGE, "wb") as message_file:
                    message_file.write(body)
            except OSError:
                self.send_response(500)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"ok")
            return

        if u.path == "/version":
            try:
                length = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                length = 0
            value = self.rfile.read(length).decode("utf-8").strip() if length > 0 else ""
            ok = set_active_version(value)
            self.send_response(200 if ok else 400)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write((active_version() if ok else "invalid").encode())
            return

        self.send_response(404)
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in ("/edit", "/edit/", "/control", "/control/"):
            payload = control_page()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if u.path == "/version":
            payload = active_version().encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if u.path == "/message.txt":
            message_path = PUBLIC_MESSAGE if os.path.exists(PUBLIC_MESSAGE) else LEGACY_MESSAGE
            try:
                with open(message_path, "rb") as message_file:
                    payload = message_file.read()
            except OSError:
                payload = b"Welcome to the village"

            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if u.path == "/whoami":
            qs = parse_qs(u.query)
            try:
                w = int(qs.get("w", ["0"])[0])
                h = int(qs.get("h", ["0"])[0])
                x = int(qs.get("x", ["999999"])[0])
            except ValueError:
                w = h = 0
                x = 999999
            cid = qs.get("id", [""])[0].strip() or None
            role = assign_role(w, h, None if x == 999999 else x, cid)
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(role.encode())
            return
        return super().do_GET()


if __name__ == "__main__":
    addr = ("127.0.0.1", 8765)
    httpd = http.server.ThreadingHTTPServer(addr, Handler)
    print(f"savescreen server listening on http://{addr[0]}:{addr[1]}", flush=True)
    httpd.serve_forever()
