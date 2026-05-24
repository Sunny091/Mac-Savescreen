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


def static_root() -> str:
    """Resolve the static root fresh on every request.

    Switching versions deletes and recreates ./dist; resolving here (instead
    of os.chdir() once at startup) keeps the running server pointed at the
    live directory, so a version switch no longer strands it on a deleted dir.
    """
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

    def do_GET(self):
        u = urlparse(self.path)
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
