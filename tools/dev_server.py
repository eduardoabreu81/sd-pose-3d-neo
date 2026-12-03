"""Development server for tools/harness.html: serves the extension's files and saves what the page POSTs to /save.

Usage: python tools/dev_server.py [port] [output folder]
"""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parents[1]
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / ".local" / "out"


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        url = urlparse(self.path)
        if url.path != "/save":
            self.send_error(404)
            return
        name = Path(parse_qs(url.query).get("name", ["upload.bin"])[0]).name
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_bytes(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(str(OUT / name).encode())


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), partial(Handler, directory=str(ROOT))).serve_forever()
