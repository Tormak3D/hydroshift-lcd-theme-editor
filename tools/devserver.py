"""Local dev server for the theme preview (and later the editor).

    python tools/devserver.py [--port 8765] [--ga2v "C:/Program Files/Lian-Li/L-Connect 3/Assets/ga2v"]

Serves:
  /                -> repository root (runtime/, themes/, tools/ ...)
  /ga2v/...        -> L-Connect's own ga2v folder (read only), for its media and fonts
  /api/themes      -> JSON list of themes/<id>/theme.json
  /api/fonts.css   -> @font-face rules of the ga2v fonts, rewritten to /ga2v/fonts/
Open http://127.0.0.1:8765/tools/preview.html
"""
import argparse
import functools
import http.server
import json
import os
import re
import urllib.parse

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_GA2V = r"C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v"


def safe_join(base, rel):
    path = os.path.normpath(os.path.join(base, rel.lstrip("/\\")))
    if os.path.commonpath([path, os.path.normpath(base)]) != os.path.normpath(base):
        return None
    return path


class Handler(http.server.SimpleHTTPRequestHandler):
    ga2v = DEFAULT_GA2V

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_bytes(self, data, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/themes":
            out = []
            tdir = os.path.join(REPO, "themes")
            for name in sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []:
                f = os.path.join(tdir, name, "theme.json")
                if os.path.isfile(f):
                    try:
                        with open(f, encoding="utf-8") as fh:
                            t = json.load(fh)
                        out.append({"dir": name, "id": t.get("id", name), "name": t.get("name", name), "slot": t.get("slot")})
                    except ValueError as e:
                        out.append({"dir": name, "error": str(e)})
            return self.send_bytes(json.dumps(out).encode(), "application/json")
        if path == "/api/fonts.css":
            css = []
            cdir = os.path.join(self.ga2v, "css")
            for name in os.listdir(cdir) if os.path.isdir(cdir) else []:
                if name.startswith("app") and name.endswith(".css"):
                    with open(os.path.join(cdir, name), encoding="utf-8", errors="ignore") as fh:
                        for rule in re.findall(r"@font-face\{[^}]*\}", fh.read()):
                            css.append(rule.replace("url(../fonts/", "url(/ga2v/fonts/"))
            return self.send_bytes("\n".join(css).encode(), "text/css")
        if path.startswith("/ga2v/"):
            f = safe_join(self.ga2v, urllib.parse.unquote(path[len("/ga2v/"):]))
            if not f or not os.path.isfile(f):
                return self.send_error(404)
            ctype = self.guess_type(f)
            with open(f, "rb") as fh:
                return self.send_bytes(fh.read(), ctype)
        return super().do_GET()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--ga2v", default=DEFAULT_GA2V)
    a = ap.parse_args()
    Handler.ga2v = a.ga2v
    handler = functools.partial(Handler, directory=REPO)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler)
    print(f"Serving {REPO} on http://127.0.0.1:{a.port}/tools/preview.html (ga2v: {a.ga2v})", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
