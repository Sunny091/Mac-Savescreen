#!/usr/bin/env python3
"""Serve the built screensaver and its local message editor on loopback."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
MESSAGE = ROOT / "public/message.txt"
ACTIVE = ROOT / "versions/active"
MODES = ("dragon", "terminal")


def initialize():
    ACTIVE.parent.mkdir(parents=True, exist_ok=True)
    if not MESSAGE.exists():
        sample = MESSAGE.with_name("message.example.txt").read_text(encoding="utf-8")
        with MESSAGE.open("x", encoding="utf-8") as handle:
            handle.write(sample)


def active_version():
    try:
        mode = ACTIVE.read_text(encoding="utf-8").strip()
    except FileNotFoundError:
        return "dragon"
    return mode if mode in MODES else "dragon"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def reply(self, text, content_type="text/plain"):
        payload = text.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = urlparse(self.path).path.rstrip("/")
        try:
            if path in ("/edit", "/control"):
                page = (ROOT / "control.html").read_text(encoding="utf-8")
                self.reply(page.replace("__ACTIVE_VERSION__", active_version()), "text/html")
            elif path == "/message.txt":
                self.reply(MESSAGE.read_text(encoding="utf-8"))
            elif path == "/version":
                self.reply(active_version())
            else:
                super().do_GET()
        except OSError:
            self.send_error(500, "Unable to read SaveScreen files")

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in ("/message", "/version"):
            self.send_error(404)
            return
        try:
            length = int(self.headers["Content-Length"])
            if not 0 <= length <= 1_048_576:
                self.send_error(413)
                return
            text = self.rfile.read(length).decode("utf-8")
        except (TypeError, ValueError):
            self.send_error(400, "Expected UTF-8 text")
            return
        try:
            if path == "/version":
                mode = text.strip()
                if mode not in MODES:
                    self.send_error(400, "Unknown mode")
                    return
                ACTIVE.write_text(mode + "\n", encoding="utf-8")
                self.reply(mode)
            else:
                MESSAGE.write_text(text, encoding="utf-8")
                self.reply("ok")
        except OSError:
            self.send_error(500, "Unable to save changes")


if __name__ == "__main__":
    if not (DIST / "index.html").is_file():
        raise SystemExit("Build the screensaver first: npm ci && npm run build")
    initialize()
    with ThreadingHTTPServer(("127.0.0.1", 8765), Handler) as server:
        print("SaveScreen: http://127.0.0.1:8765/  Editor: /control", flush=True)
        server.serve_forever()
