r"""Local server for the theme editor and preview. Listens on 127.0.0.1 only.

    python tools/devserver.py [--port 8765] [--ga2v "C:/Program Files/Lian-Li/L-Connect 3/Assets/ga2v"] [--themes DIR]

The theme library is shared by all Windows users: %ProgramData%\HydroShift LCD Theme Editor\themes
(or HS_THEMES_DIR / --themes). Themes of the repository's old themes/ folder are copied there once.

Serves:
  /                              -> redirects to /editor/
  /...                           -> repository root (editor/, runtime/, tools/ ...)
  /themes/<dir>/<file>           -> theme library files
  /media/<file>                  -> shared media of all themes ("@shared/<file>" in a theme)
  /ga2v/...                      -> L-Connect's own ga2v folder (read only), for its media and fonts
  GET  /api/info                 -> {"api", "canRestart", "themesDir", "mediaDir", "themesWritable"}
  POST /api/restart              -> stops with exit code 3: scripts/editor.ps1 starts the server again (new code)
  POST /api/open-folder[?media=1] -> opens the library (or shared media) folder in the Explorer
  GET  /api/media                -> shared media [{"name", "size", "users": [theme dirs]}]
  PUT  /api/media/<name>         -> uploads a shared file (raw body); same content = same file, else a new name
  DELETE /api/media/<name>[?force=1] -> moves a shared file to media/.trash (409 if themes use it, unless force)
  POST /api/media/<name>/rename  -> {"to": "new name"} renames a shared file and updates every theme using it
  POST /api/themes/<dir>/share   -> {"files": [...], "theme"?: current theme} moves theme files to the shared media,
                                    rewrites their references to "@shared/<name>", saves theme.json
  GET  /api/themes               -> list of <library>/<dir>/theme.json
  POST /api/themes               -> create a theme {"dir", "name", "from"?}
  GET  /api/themes/<dir>         -> {"theme": ..., "files": [...]}
  PUT  /api/themes/<dir>/theme.json      -> save
  PUT  /api/themes/<dir>/files/<name>    -> upload an asset (raw body)
  GET  /api/ga2v-media           -> L-Connect's media usable as "@ga2v/..." paths
  GET  /api/fonts.css            -> @font-face rules of the ga2v fonts, rewritten to /ga2v/fonts/
  POST /api/install              -> runs scripts/install.ps1 (asks for admin rights)
  GET  /api/screen               -> screen status (installed, writable, up to date...)
  POST /api/publish              -> publishes the library to the screen without admin rights (409 if install needed)
  POST /api/slots                -> {"assign": {"Robot": "<dir>"|null, ...}} rewrites the themes' slots
  DELETE /api/themes/<dir>       -> moves the theme to <library>/.trash/
  GET  /api/themes/<dir>/export  -> theme folder as a .zip
  POST /api/import?name=x.zip    -> imports a theme .zip (raw body)
Open http://127.0.0.1:8765/
"""
import argparse
import functools
import http.server
import importlib.util
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_VERSION = 8  # bump when routes change: the editor page warns when the running server is older
RESTART_CODE = 3  # exit code asking scripts/editor.ps1 to start the server again
SERVER = None
THEMES = None  # theme library, set by main()
MEDIA = None   # shared media folder, set by main()
DEFAULT_GA2V = r"C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v"
DIR_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,47}$")
FILE_RE = re.compile(r"^[\w .()-]{1,96}\.(png|jpe?g|gif|webp|svg|mp4|webm|ttf|otf|woff2?)$", re.I)
MAX_UPLOAD = 300 * 1024 * 1024
MAX_UNZIPPED = 600 * 1024 * 1024
SLOTS = ("Atmosphere", "PlanetCity", "Radio", "Robot", "Steampunk", "Time")


def T(msg):
    """Marks a message for translation: the French text is the key the editor translates
    (tools/i18n_check.py collects them). {placeholders} are filled from the "args" of the JSON reply."""
    return msg

# tools/publish.py (loaded by path: python -I does not put the script folder on sys.path)
_spec = importlib.util.spec_from_file_location("hs_publish", os.path.join(os.path.dirname(os.path.abspath(__file__)), "publish.py"))
publish = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(publish)


def read_theme(d):
    with open(os.path.join(d, "theme.json"), encoding="utf-8") as fh:
        return json.load(fh)


def write_theme(d, theme):
    tmp = os.path.join(d, "theme.json.tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(theme, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    os.replace(tmp, os.path.join(d, "theme.json"))


def unique_dir(base):
    base = re.sub(r"[^a-z0-9_-]+", "-", base.lower()).strip("-_")[:40] or "theme"
    if not DIR_RE.match(base):
        base = "t-" + base
    name, n = base, 2
    while os.path.exists(os.path.join(THEMES, name)):
        name = f"{base}-{n}"
        n += 1
    return name


def safe_join(base, rel):
    path = os.path.normpath(os.path.join(base, rel.lstrip("/\\")))
    if os.path.commonpath([path, os.path.normpath(base)]) != os.path.normpath(base):
        return None
    return path


def save_shared(name, data):
    """Stores an uploaded file in the shared media folder. A file with the same name and content is reused;
    a different file with the same name gets a new name (never overwrite what other themes use)."""
    os.makedirs(MEDIA, exist_ok=True)
    base, ext = os.path.splitext(name)
    candidate, n = name, 2
    while os.path.exists(os.path.join(MEDIA, candidate)):
        f = os.path.join(MEDIA, candidate)
        if os.path.getsize(f) == len(data):
            with open(f, "rb") as fh:
                if fh.read() == data:
                    return {"name": candidate, "src": publish.SHARED + candidate, "reused": True}
        candidate = f"{base} ({n}){ext}"
        n += 1
    tmp = os.path.join(MEDIA, candidate + ".part")
    with open(tmp, "wb") as fh:
        fh.write(data)
    os.replace(tmp, os.path.join(MEDIA, candidate))
    return {"name": candidate, "src": publish.SHARED + candidate, "reused": False}


def replace_refs(obj, mapping):
    """Copy of obj where every string value equal to a key of mapping is replaced."""
    if isinstance(obj, dict):
        return {k: replace_refs(v, mapping) for k, v in obj.items()}
    if isinstance(obj, list):
        return [replace_refs(v, mapping) for v in obj]
    if isinstance(obj, str) and obj in mapping:
        return mapping[obj]
    return obj


def media_users(name=None):
    """Theme dirs using each shared file ({name: [dirs]}), or the dirs using one file."""
    users = {}
    for t in sorted(os.listdir(THEMES)) if os.path.isdir(THEMES) else []:
        d = os.path.join(THEMES, t)
        if t.startswith(".") or not DIR_RE.match(t) or not os.path.isfile(os.path.join(d, "theme.json")):
            continue
        try:
            for fn in publish.shared_refs(read_theme(d)):
                users.setdefault(fn, []).append(t)
        except ValueError:
            pass
    return users.get(name, []) if name is not None else users


def rename_shared(old, new):
    """Renames a shared file and rewrites "@shared/<old>" in every theme. The extension cannot change."""
    src, dst = os.path.join(MEDIA, old), os.path.join(MEDIA, new)
    if not FILE_RE.match(old) or not os.path.isfile(src):
        raise LookupError(T("fichier introuvable"))
    if not FILE_RE.match(new) or os.path.splitext(new)[1].lower() != os.path.splitext(old)[1].lower():
        raise ValueError(T("nom invalide (lettres, chiffres, espaces, - _ . ( ) ; même extension)"))
    if new == old:
        return {"name": new, "themes": []}
    if os.path.exists(dst) and os.path.normcase(src) != os.path.normcase(dst):
        raise FileExistsError(T("un fichier porte déjà ce nom"))
    os.replace(src, dst)
    mapping = {publish.SHARED + old: publish.SHARED + new}
    changed = []
    for t in media_users().get(old, []):
        d = os.path.join(THEMES, t)
        write_theme(d, replace_refs(read_theme(d), mapping))
        changed.append(t)
    return {"name": new, "src": publish.SHARED + new, "themes": changed}


def share_theme_files(d, names, theme=None):
    """Moves files of theme folder d to the shared media folder. The theme (the editor's current one, or
    theme.json) is rewritten to use "@shared/<name>" and saved; the originals go to the library's .trash."""
    theme = theme if isinstance(theme, dict) else read_theme(d)
    mapping, moved = {}, []
    for name in names:
        src = os.path.join(d, name)
        if not FILE_RE.match(name) or not os.path.isfile(src):
            continue
        with open(src, "rb") as fh:
            r = save_shared(name, fh.read())
        mapping[name] = r["src"]
        moved.append({"from": name, "to": r["name"], "reused": r["reused"]})
    theme = replace_refs(theme, mapping)
    write_theme(d, theme)
    if mapping:
        trash = os.path.join(THEMES, ".trash", os.path.basename(d) + "-fichiers-" + time.strftime("%Y%m%d-%H%M%S"))
        os.makedirs(trash, exist_ok=True)
        for name in mapping:
            shutil.move(os.path.join(d, name), os.path.join(trash, name))
    return {"theme": theme, "moved": moved, "files": sorted(n for n in os.listdir(d) if FILE_RE.match(n))}


class Handler(http.server.SimpleHTTPRequestHandler):
    ga2v = DEFAULT_GA2V
    extensions_map = dict(http.server.SimpleHTTPRequestHandler.extensions_map, **{
        ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2"})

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
            raise ValueError(T("fichier trop gros"))
        return self.rfile.read(n)

    def local_only(self):
        # Refuse requests coming from other web pages (CSRF from a browser tab)
        origin = self.headers.get("Origin")
        if origin and not re.match(r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$", origin):
            self.send_json({"error": T("origine refusée")}, 403)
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
        # /api/themes/<dir>/theme.json  |  /api/themes/<dir>/files/<name>  |  /api/media/<name>
        try:
            if len(parts) == 4 and parts[1:3] == ["api", "media"]:
                if not FILE_RE.match(parts[3]):
                    return self.send_json({"error": T("nom de fichier invalide")}, 400)
                return self.send_json(dict(save_shared(parts[3], self.read_body()), ok=True))
            if len(parts) == 5 and parts[1:3] == ["api", "themes"] and parts[4] == "theme.json":
                d = self.theme_dir(parts[3])
                if not d or not os.path.isdir(d):
                    return self.send_json({"error": T("thème inconnu")}, 404)
                theme = json.loads(self.read_body().decode("utf-8"))
                write_theme(d, theme)
                return self.send_json({"ok": True})
            if len(parts) == 6 and parts[1:3] == ["api", "themes"] and parts[4] == "files":
                d = self.theme_dir(parts[3])
                name = parts[5]
                if not d or not os.path.isdir(d) or not FILE_RE.match(name):
                    return self.send_json({"error": T("nom de thème ou de fichier invalide")}, 400)
                with open(os.path.join(d, name), "wb") as fh:
                    fh.write(self.read_body())
                return self.send_json({"ok": True, "src": name})
        except ValueError as e:
            return self.send_json({"error": str(e)}, 400)
        self.send_json({"error": T("introuvable")}, 404)

    def do_POST(self):
        if not self.local_only():
            return
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/api/themes":
                req = json.loads(self.read_body().decode("utf-8") or "{}")
                d = self.theme_dir(req.get("dir"))
                if not d:
                    return self.send_json({"error": T("nom de dossier invalide (a-z, 0-9, - et _)")}, 400)
                if os.path.exists(d):
                    return self.send_json({"error": T("un thème utilise déjà ce dossier")}, 409)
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
                subprocess.Popen([shell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Ga2v", self.ga2v,
                                  "-Themes", THEMES, "-Python", sys.executable],
                                 creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0))
                return self.send_json({"ok": True})
            if path == "/api/publish":
                try:
                    r = publish.publish(self.ga2v, THEMES, REPO)
                except publish.NeedsInstall as e:
                    return self.send_json({"error": T("installation requise"), "needsInstall": e.args[0]}, 409)
                return self.send_json(dict(r, ok=True))
            if path == "/api/slots":
                assign = json.loads(self.read_body().decode("utf-8") or "{}").get("assign", {})
                owner = {}
                for slot, d in assign.items():
                    if slot not in SLOTS:
                        return self.send_json({"error": T("emplacement inconnu : {slot}"), "args": {"slot": slot}}, 400)
                    if d:
                        owner[d] = slot
                changed = []
                for name in sorted(os.listdir(THEMES)):
                    d = self.theme_dir(name)
                    if not d or not os.path.isfile(os.path.join(d, "theme.json")):
                        continue
                    t = read_theme(d)
                    cur = t.get("slot") or None
                    new = owner.get(name)
                    if new is None and cur and cur not in assign:
                        new = cur                       # slot not mentioned: unchanged
                    if new != cur:
                        t["slot"] = new
                        write_theme(d, t)
                        changed.append(name)
                return self.send_json({"ok": True, "changed": changed})
            m = re.match(r"^/api/media/([^/]+)/rename$", path)
            if m:
                req = json.loads(self.read_body().decode("utf-8") or "{}")
                try:
                    return self.send_json(dict(rename_shared(urllib.parse.unquote(m.group(1)), (req.get("to") or "").strip()), ok=True))
                except LookupError as e:
                    return self.send_json({"error": str(e)}, 404)
                except FileExistsError as e:
                    return self.send_json({"error": str(e)}, 409)
            m = re.match(r"^/api/themes/([^/]+)/share$", path)
            if m:
                d = self.theme_dir(urllib.parse.unquote(m.group(1)))
                if not d or not os.path.isfile(os.path.join(d, "theme.json")):
                    return self.send_json({"error": T("thème inconnu")}, 404)
                req = json.loads(self.read_body().decode("utf-8") or "{}")
                return self.send_json(dict(share_theme_files(d, req.get("files") or [], req.get("theme")), ok=True))
            if path == "/api/restart":
                if os.environ.get("HS_EDITOR_LOOP") != "1":
                    return self.send_json({"error": T("le redémarrage demande scripts/editor.ps1")}, 409)
                self.send_json({"ok": True})
                threading.Thread(target=SERVER.shutdown, daemon=True).start()   # serve_forever() returns in main()
                return
            if path == "/api/open-folder":
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                if q.get("media"):
                    os.makedirs(MEDIA, exist_ok=True)
                os.startfile(MEDIA if q.get("media") else THEMES)
                return self.send_json({"ok": True})
            if path == "/api/import":
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                return self.send_json(self.import_zip(self.read_body(), (q.get("name") or ["theme.zip"])[0]))
        except (ValueError, KeyError, zipfile.BadZipFile) as e:
            return self.send_json({"error": str(e)}, 400)
        except OSError as e:
            return self.send_json({"error": str(e)}, 500)
        self.send_json({"error": T("introuvable")}, 404)

    def import_zip(self, data, zipname):
        """theme.json at the root of the zip or inside one top folder; only theme.json + media files."""
        zf = zipfile.ZipFile(io.BytesIO(data))
        names = [i for i in zf.infolist() if not i.is_dir()]
        tj = [i for i in names if i.filename.replace("\\", "/").split("/")[-1] == "theme.json"]
        if not tj:
            raise ValueError(T("pas de theme.json dans le zip"))
        root = tj[0].filename.replace("\\", "/")[:-len("theme.json")]
        if root.count("/") > 1:
            raise ValueError(T("theme.json trop profond dans le zip"))
        if sum(i.file_size for i in names) > MAX_UNZIPPED:
            raise ValueError(T("zip trop gros une fois décompressé"))
        theme = json.loads(zf.read(tj[0]).decode("utf-8"))
        if not isinstance(theme, dict) or not isinstance(theme.get("elements", []), list):
            raise ValueError(T("theme.json invalide"))
        name = unique_dir(theme.get("id") or os.path.splitext(zipname)[0])
        d = os.path.join(THEMES, name)
        os.makedirs(d)
        for i in names:
            fn = i.filename.replace("\\", "/")
            if not fn.startswith(root):
                continue
            rel = fn[len(root):]
            if "/" in rel or not FILE_RE.match(rel):     # media files of the theme folder only (no paths)
                continue
            with zf.open(i) as src, open(os.path.join(d, rel), "wb") as dst:
                shutil.copyfileobj(src, dst)
        theme["id"] = name
        theme["slot"] = None                              # the user picks the slot
        write_theme(d, theme)
        return {"ok": True, "dir": name, "name": theme.get("name") or name}

    def do_DELETE(self):
        if not self.local_only():
            return
        url = urllib.parse.urlparse(self.path)
        mm = re.match(r"^/api/media/([^/]+)$", url.path)
        if mm:
            name = urllib.parse.unquote(mm.group(1))
            f = os.path.join(MEDIA, name)
            if not FILE_RE.match(name) or not os.path.isfile(f):
                return self.send_json({"error": T("fichier introuvable")}, 404)
            users = media_users(name)
            if users and "force=1" not in (url.query or ""):
                return self.send_json({"error": T("utilisé par des thèmes"), "users": users}, 409)
            trash = os.path.join(MEDIA, ".trash")
            os.makedirs(trash, exist_ok=True)
            base, ext = os.path.splitext(name)
            dst = os.path.join(trash, base + "-" + time.strftime("%Y%m%d-%H%M%S") + ext)
            shutil.move(f, dst)
            return self.send_json({"ok": True, "trash": dst, "users": users})
        m = re.match(r"^/api/themes/([^/]+)$", url.path)
        d = m and self.theme_dir(urllib.parse.unquote(m.group(1)))
        if not d or not os.path.isdir(d):
            return self.send_json({"error": T("thème inconnu")}, 404)
        trash = os.path.join(THEMES, ".trash")
        os.makedirs(trash, exist_ok=True)
        dst = os.path.join(trash, os.path.basename(d) + "-" + time.strftime("%Y%m%d-%H%M%S"))
        shutil.move(d, dst)
        return self.send_json({"ok": True, "trash": dst})

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/editor/")
            self.end_headers()
            return
        m = re.match(r"^/api/themes/([^/]+)/export$", path)
        if m:
            d = self.theme_dir(urllib.parse.unquote(m.group(1)))
            if not d or not os.path.isfile(os.path.join(d, "theme.json")):
                return self.send_json({"error": T("thème inconnu")}, 404)
            buf = io.BytesIO()
            top = os.path.basename(d) + "/"
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                local = sorted(fn for fn in os.listdir(d) if FILE_RE.match(fn))
                for fn in local:
                    zf.write(os.path.join(d, fn), top + fn)
                # shared files go into the zip as files of the theme: the zip stands alone
                text = json.dumps(read_theme(d), ensure_ascii=False, indent=2)
                for fn in publish.shared_refs(read_theme(d)):
                    src = os.path.join(MEDIA, fn)
                    if not os.path.isfile(src):
                        continue
                    name = fn if fn not in local else "shared_" + fn
                    zf.write(src, top + name)
                    text = text.replace(json.dumps(publish.SHARED + fn), json.dumps(name))
                zf.writestr(top + "theme.json", text + "\n")
            data = buf.getvalue()
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="%s.zip"' % os.path.basename(d))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/screen":
            return self.send_json(publish.status(self.ga2v, THEMES, REPO))
        if path == "/api/media":
            users = media_users()
            out = []
            for fn in sorted(os.listdir(MEDIA), key=str.lower) if os.path.isdir(MEDIA) else []:
                f = os.path.join(MEDIA, fn)
                if FILE_RE.match(fn) and os.path.isfile(f):
                    out.append({"name": fn, "size": os.path.getsize(f), "mtime": int(os.path.getmtime(f)), "users": users.get(fn, [])})
            return self.send_json(out)
        if path == "/api/info":
            return self.send_json({"api": API_VERSION, "canRestart": os.environ.get("HS_EDITOR_LOOP") == "1",
                                   "themesDir": THEMES, "mediaDir": MEDIA, "themesWritable": publish._writable(THEMES)})
        m = re.match(r"^/api/themes/([^/]+)$", path)
        if m:
            d = self.theme_dir(urllib.parse.unquote(m.group(1)))
            f = d and os.path.join(d, "theme.json")
            if not f or not os.path.isfile(f):
                return self.send_json({"error": T("thème inconnu")}, 404)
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
            tdir = THEMES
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
        for prefix, base in (("/ga2v/", self.ga2v), ("/themes/", THEMES), ("/media/", MEDIA)):
            if path.startswith(prefix):
                rel = urllib.parse.unquote(path[len(prefix):])
                f = safe_join(base, rel)
                if not f or not os.path.isfile(f) or any(p.startswith(".") for p in rel.split("/")):
                    return self.send_error(404)
                return self.send_file(f)
        return super().do_GET()

    def send_file(self, f):
        """Streams a file (theme videos can be large)."""
        with open(f, "rb") as fh:
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(f))
            self.send_header("Content-Length", str(os.fstat(fh.fileno()).st_size))
            self.end_headers()
            try:
                shutil.copyfileobj(fh, self.wfile)
            except (ConnectionError, OSError):
                pass


def main():
    global THEMES, MEDIA
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--ga2v", default=DEFAULT_GA2V)
    ap.add_argument("--themes", default=None, help="theme library (default: shared folder in %%ProgramData%%)")
    a = ap.parse_args()
    THEMES = publish.prepare_library(os.path.abspath(a.themes) if a.themes else None)
    MEDIA = publish.media_dir(THEMES)
    print("Theme library: " + THEMES + "\nShared media: " + MEDIA, flush=True)
    Handler.ga2v = a.ga2v
    handler = functools.partial(Handler, directory=REPO)
    global SERVER
    srv = SERVER = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler)
    print(f"Serving {REPO} on http://127.0.0.1:{a.port}/tools/preview.html (ga2v: {a.ga2v})", flush=True)
    srv.serve_forever()
    srv.server_close()
    print("Restarting the editor server...", flush=True)
    sys.exit(RESTART_CODE)


if __name__ == "__main__":
    main()
