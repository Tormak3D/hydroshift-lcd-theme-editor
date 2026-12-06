"""Local server for the theme editor and preview. Listens on 127.0.0.1 only.

    python tools/devserver.py [--port 8765] [--ga2v "C:/Program Files/Lian-Li/L-Connect 3/Assets/ga2v"]

Serves:
  /                              -> redirects to /editor/
  /...                           -> repository root (editor/, runtime/, themes/, tools/ ...)
  /ga2v/...                      -> L-Connect's own ga2v folder (read only), for its media and fonts
  GET  /api/themes               -> list of themes/<dir>/theme.json
  POST /api/themes               -> create a theme {"dir", "name", "from"?}
  GET  /api/themes/<dir>         -> {"theme": ..., "files": [...]}
  PUT  /api/themes/<dir>/theme.json      -> save
  PUT  /api/themes/<dir>/files/<name>    -> upload an asset (raw body)
  GET  /api/ga2v-media           -> L-Connect's media usable as "@ga2v/..." paths
  GET  /api/fonts.css            -> @font-face rules of the ga2v fonts, rewritten to /ga2v/fonts/
  POST /api/install              -> runs scripts/install.ps1 (asks for admin rights)
Open http://127.0.0.1:8765/
"""
import argparse
import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import urllib.parse

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEMES = os.path.join(REPO, "themes")
DEFAULT_GA2V = r"C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v"
DIR_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,47}$")
FILE_RE = re.compile(r"^[\w .()-]{1,96}\.(png|jpe?g|gif|webp|svg|mp4|webm)$", re.I)
MAX_UPLOAD = 300 * 1024 * 1024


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

    def send_json(self, obj, code=200):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def read_body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_UPLOAD:
            raise ValueError("file too large")
        return self.rfile.read(n)

    def local_only(self):
        # Refuse requests coming from other web pages (CSRF from a browser tab)
        origin = self.headers.get("Origin")
        if origin and not re.match(r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$", origin):
            self.send_json({"error": "forbidden origin"}, 403)
            return False
        return True

    def theme_dir(self, name):
        if not DIR_RE.match(name or ""):
            return None
        return os.path.join(THEMES, name)

    def do_PUT(self):
        if not self.local_only():
            return
        parts = urllib.parse.unquote(urllib.parse.urlparse(self.path).path).split("/")
        # /api/themes/<dir>/theme.json  |  /api/themes/<dir>/files/<name>
        try:
            if len(parts) == 5 and parts[1:3] == ["api", "themes"] and parts[4] == "theme.json":
                d = self.theme_dir(parts[3])
                if not d or not os.path.isdir(d):
                    return self.send_json({"error": "unknown theme"}, 404)
                theme = json.loads(self.read_body().decode("utf-8"))
                with open(os.path.join(d, "theme.json"), "w", encoding="utf-8", newline="\n") as fh:
                    json.dump(theme, fh, ensure_ascii=False, indent=2)
                    fh.write("\n")
                return self.send_json({"ok": True})
            if len(parts) == 6 and parts[1:3] == ["api", "themes"] and parts[4] == "files":
                d = self.theme_dir(parts[3])
                name = parts[5]
                if not d or not os.path.isdir(d) or not FILE_RE.match(name):
                    return self.send_json({"error": "invalid theme or file name"}, 400)
                with open(os.path.join(d, name), "wb") as fh:
                    fh.write(self.read_body())
                return self.send_json({"ok": True, "src": name})
        except ValueError as e:
            return self.send_json({"error": str(e)}, 400)
        self.send_json({"error": "not found"}, 404)

    def do_POST(self):
        if not self.local_only():
            return
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/api/themes":
                req = json.loads(self.read_body().decode("utf-8") or "{}")
                d = self.theme_dir(req.get("dir"))
                if not d:
                    return self.send_json({"error": "invalid folder name (a-z, 0-9, - and _)"}, 400)
                if os.path.exists(d):
                    return self.send_json({"error": "a theme with this folder already exists"}, 409)
                src = self.theme_dir(req.get("from")) if req.get("from") else None
                if src and os.path.isdir(src):
                    shutil.copytree(src, d)
                    with open(os.path.join(d, "theme.json"), encoding="utf-8") as fh:
                        theme = json.load(fh)
                    theme["slot"] = None
                else:
                    os.makedirs(d)
                    theme = {"format": 1, "background": {"type": "color", "color": "#000000"}, "elements": []}
                theme["id"] = req["dir"]
                theme["name"] = req.get("name") or req["dir"]
                with open(os.path.join(d, "theme.json"), "w", encoding="utf-8", newline="\n") as fh:
                    json.dump(theme, fh, ensure_ascii=False, indent=2)
                    fh.write("\n")
                return self.send_json({"ok": True, "dir": req["dir"]})
            if path == "/api/install":
                script = os.path.join(REPO, "scripts", "install.ps1")
                shell = shutil.which("pwsh") or shutil.which("powershell") or "powershell"
                subprocess.Popen([shell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Ga2v", self.ga2v],
                                 creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0))
                return self.send_json({"ok": True})
        except (ValueError, KeyError) as e:
            return self.send_json({"error": str(e)}, 400)
        except OSError as e:
            return self.send_json({"error": str(e)}, 500)
        self.send_json({"error": "not found"}, 404)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/editor/")
            self.end_headers()
            return
        m = re.match(r"^/api/themes/([^/]+)$", path)
        if m:
            d = self.theme_dir(urllib.parse.unquote(m.group(1)))
            f = d and os.path.join(d, "theme.json")
            if not f or not os.path.isfile(f):
                return self.send_json({"error": "unknown theme"}, 404)
            with open(f, encoding="utf-8") as fh:
                theme = json.load(fh)
            files = sorted(n for n in os.listdir(d) if FILE_RE.match(n))
            return self.send_json({"theme": theme, "files": files})
        if path == "/api/ga2v-media":
            out = []
            for sub in ("media", "img"):
                p = os.path.join(self.ga2v, sub)
                for n in sorted(os.listdir(p)) if os.path.isdir(p) else []:
                    if FILE_RE.match(n):
                        out.append("@ga2v/" + sub + "/" + n)
            return self.send_json(out)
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


def seed_examples():
    """Copy examples/<dir> into themes/ once (themes/ is the user's local, git-ignored workspace).
    themes/.seeded remembers what was already offered, so a deleted example does not come back."""
    examples = os.path.join(REPO, "examples")
    seeded_file = os.path.join(THEMES, ".seeded")
    os.makedirs(THEMES, exist_ok=True)
    seeded = set()
    if os.path.isfile(seeded_file):
        with open(seeded_file, encoding="utf-8") as fh:
            seeded = {l.strip() for l in fh if l.strip()}
    added = []
    for name in sorted(os.listdir(examples)) if os.path.isdir(examples) else []:
        src = os.path.join(examples, name)
        if name in seeded or not os.path.isfile(os.path.join(src, "theme.json")):
            continue
        dst = os.path.join(THEMES, name)
        if not os.path.exists(dst):
            shutil.copytree(src, dst)
            print(f"Example theme added: themes/{name}", flush=True)
        added.append(name)
    if added:
        with open(seeded_file, "a", encoding="utf-8") as fh:
            fh.writelines(n + "\n" for n in added)


def main():
    seed_examples()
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
