"""Exercise the same HTTP endpoints used by the menu, without touching user state."""
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch

import server


class LocalServerTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        (root / "public").mkdir()
        (root / "public/message.example.txt").write_text("Welcome", encoding="utf-8")
        (root / "control.html").write_text("__ACTIVE_VERSION__", encoding="utf-8")
        (root / "dist").mkdir()
        (root / "dist/index.html").write_text("saver", encoding="utf-8")
        paths = patch.multiple(server, ROOT=root, DIST=root / "dist",
                               MESSAGE=root / "public/message.txt", ACTIVE=root / "versions/active")
        paths.start()
        self.addCleanup(paths.stop)
        server.initialize()
        self.http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.addCleanup(self.http.server_close)
        worker = Thread(target=self.http.serve_forever, args=(0.02,))
        worker.start()
        self.addCleanup(worker.join)
        self.addCleanup(self.http.shutdown)

    def request(self, path, body=None, expected=200):
        client = HTTPConnection(*self.http.server_address, timeout=3)
        try:
            client.request("GET" if body is None else "POST", path, body)
            response = client.getresponse()
            self.assertEqual(response.status, expected)
            self.assertIn("no-store", response.getheader("Cache-Control"))
            return response.read().decode("utf-8")
        finally:
            client.close()

    def test_first_run_and_restart(self):
        self.assertEqual(self.request("/message.txt"), "Welcome")
        text = "  Welcome\n\u65c5\u4eba <&>\n"
        self.request("/message", text.encode())
        server.initialize()
        self.assertEqual(self.request("/message.txt"), text)
        self.request("/message", b"\xff", expected=400)
        self.assertEqual(self.request("/message.txt"), text)
        self.request("/message", b"")
        server.initialize()
        self.assertEqual(self.request("/message.txt"), "")

    def test_switch_and_editor_alias(self):
        self.assertEqual(self.request("/version"), "dragon")
        self.request("/version", b"terminal")
        self.request("/version", b"unknown", expected=400)
        self.assertEqual(self.request("/control/"), "terminal")
        self.assertEqual(self.request("/edit"), "terminal")
        server.ACTIVE.write_text("dragon", encoding="utf-8")
        self.assertEqual(self.request("/version"), "dragon")

    def test_only_built_files_are_static(self):
        self.assertEqual(self.request("/"), "saver")
        self.request("/public/message.example.txt", expected=404)
