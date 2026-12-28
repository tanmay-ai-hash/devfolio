"""Serves this folder on http://localhost:8002, telling the browser to recheck every file."""
import functools
import http.server
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


print("http://localhost:8002")
handler = functools.partial(Handler, directory=str(ROOT))
http.server.ThreadingHTTPServer(("127.0.0.1", 8002), handler).serve_forever()
