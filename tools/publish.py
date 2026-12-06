"""Publishes themes/ to the screen: writes L-Connect's Assets/ga2v/custom/ without admin rights.

The first install (scripts/install.ps1, admin) patches index.html and gives the user write access
to ga2v/custom. After that, publishing only rewrites files there; hs-loader.js running on the
screen sees the new custom/version.js and reloads the themes (and the engine) by itself.

    python tools/publish.py [--ga2v DIR]            publish
    python tools/publish.py [--ga2v DIR] --status   print the screen status (JSON)
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
import uuid

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_GA2V = r"C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v"
FILE_RE = re.compile(r"^[\w .()-]{1,96}\.(png|jpe?g|gif|webp|svg|mp4|webm)$", re.I)
RUNTIME = ("hs-engine.js", "hs-loader.js")
TAG = "custom/hs-loader.js"
KEEP_DIRS = 2  # published theme folders kept (the screen may still play a video from the previous one)


class NeedsInstall(Exception):
    """The admin install (scripts/install.ps1) must run first. args[0] = reason code."""


def _sha1_file(path):
    h = hashlib.sha1()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _read(path):
    with open(path, encoding="utf-8", errors="replace") as fh:
        return fh.read()


def _write_atomic(path, text):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    os.replace(tmp, path)


def collect(repo=REPO):
    """Themes of themes/ (sorted by folder). A slot used twice is kept by the first folder only."""
    tdir = os.path.join(repo, "themes")
    out, slots, warnings = [], {}, []
    for name in sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []:
        path = os.path.join(tdir, name)
        f = os.path.join(path, "theme.json")
        if name.startswith(".") or not os.path.isfile(f):
            continue
        try:
            theme = json.loads(_read(f))
        except ValueError as e:
            raise ValueError(f"theme.json invalide dans themes/{name} : {e}")
        tid = theme.get("id") or name
        slot = theme.get("slot") or None
        if slot:
            if slot in slots:
                warnings.append(f"Emplacement {slot} déjà pris par « {slots[slot]} » : « {tid} » ne l'aura pas")
                slot = None
            else:
                slots[slot] = tid
        out.append({"id": tid, "dir": name, "path": path, "slot": slot, "theme": theme})
    return out, warnings


def fingerprint(repo=REPO):
    """Changes whenever a runtime file or a theme file changes."""
    h = hashlib.sha1()
    for n in RUNTIME:
        h.update(n.encode() + _sha1_file(os.path.join(repo, "runtime", n)).encode())
    tdir = os.path.join(repo, "themes")
    for name in sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []:
        d = os.path.join(tdir, name)
        if name.startswith(".") or not os.path.isfile(os.path.join(d, "theme.json")):
            continue
        for fn in sorted(os.listdir(d)):
            if fn == "theme.json" or FILE_RE.match(fn):
                st = os.stat(os.path.join(d, fn))
                h.update(f"{name}/{fn}|{st.st_size}|{st.st_mtime_ns}".encode())
    return h.hexdigest()[:16]


def _writable(d):
    try:
        p = os.path.join(d, ".write-test-" + uuid.uuid4().hex[:6])
        with open(p, "w") as fh:
            fh.write("x")
        os.remove(p)
        return True
    except OSError:
        return False


def status(ga2v=DEFAULT_GA2V, repo=REPO):
    """state: not-installed | needs-install | outdated | ok (+ details)."""
    custom = os.path.join(ga2v, "custom")
    idx = os.path.join(ga2v, "index.html")
    s = {"ga2v": ga2v, "found": os.path.isfile(idx)}
    s["installed"] = s["found"] and TAG in _read(idx) and os.path.isfile(os.path.join(custom, "hs-loader.js"))
    s["writable"] = s["installed"] and _writable(custom)
    s["hotReload"] = s["installed"] and "HS_LIVE" in _read(os.path.join(custom, "hs-loader.js"))
    pub = {}
    try:
        pub = json.loads(_read(os.path.join(custom, "published.json")))
    except (OSError, ValueError):
        pass
    s["publishedAt"] = pub.get("time")
    s["upToDate"] = pub.get("fingerprint") == fingerprint(repo)
    if not s["installed"]:
        s["state"] = "not-installed"
    elif not (s["writable"] and s["hotReload"]):
        s["state"] = "needs-install"
    elif not s["upToDate"]:
        s["state"] = "outdated"
    else:
        s["state"] = "ok"
    return s


def write_custom(ga2v, repo=REPO):
    """Copies runtime + themes into ga2v/custom and writes themes.js, version.js, published.json.
    No check: used by publish() and by install.ps1 (already admin)."""
    custom = os.path.join(ga2v, "custom")
    os.makedirs(custom, exist_ok=True)
    entries, warnings = collect(repo)
    stamp = time.strftime("%Y%m%d%H%M%S") + "-" + uuid.uuid4().hex[:4]
    pub_dir = "themes-" + stamp
    for e in entries:
        dst = os.path.join(custom, pub_dir, e["dir"])
        os.makedirs(dst)
        for fn in os.listdir(e["path"]):
            if fn == "theme.json" or FILE_RE.match(fn):
                shutil.copy2(os.path.join(e["path"], fn), os.path.join(dst, fn))
    for n in RUNTIME:
        src, dst = os.path.join(repo, "runtime", n), os.path.join(custom, n)
        if not os.path.isfile(dst) or _sha1_file(src) != _sha1_file(dst):
            shutil.copyfile(src, dst + ".tmp")
            os.replace(dst + ".tmp", dst)
    lines = ["// Generated by tools/publish.py - do not edit, edit themes/<id>/theme.json instead",
             "window.HS_VERSION = " + json.dumps(stamp) + ";",
             "window.HS_THEMES = ["]
    for e in entries:
        lines.append("  { id: %s, slot: %s, base: %s, theme: %s }," % (
            json.dumps(e["id"]), json.dumps(e["slot"]), json.dumps("custom/%s/%s/" % (pub_dir, e["dir"])),
            json.dumps(e["theme"], ensure_ascii=False)))
    lines.append("];")
    _write_atomic(os.path.join(custom, "themes.js"), "\n".join(lines) + "\n")
    _write_atomic(os.path.join(custom, "published.json"), json.dumps(
        {"fingerprint": fingerprint(repo), "stamp": stamp, "time": time.strftime("%Y-%m-%d %H:%M:%S")}) + "\n")
    live = {"themes": stamp, "engine": _sha1_file(os.path.join(custom, "hs-engine.js")),
            "loader": _sha1_file(os.path.join(custom, "hs-loader.js"))}
    _write_atomic(os.path.join(custom, "version.js"), "window.HS_LIVE = " + json.dumps(live) + ";\n")
    # old published folders (the oldest first); a file still in use is left for the next time
    old = sorted(n for n in os.listdir(custom) if (n == "themes" or n.startswith("themes-")) and n != pub_dir
                 and os.path.isdir(os.path.join(custom, n)))
    for n in old[:max(0, len(old) - (KEEP_DIRS - 1))]:
        shutil.rmtree(os.path.join(custom, n), ignore_errors=True)
    return {"stamp": stamp, "themes": len(entries), "warnings": warnings,
            "slots": {e["slot"]: e["id"] for e in entries if e["slot"]}}


def publish(ga2v=DEFAULT_GA2V, repo=REPO):
    s = status(ga2v, repo)
    if s["state"] in ("not-installed", "needs-install"):
        raise NeedsInstall(s["state"])
    return write_custom(ga2v, repo)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ga2v", default=DEFAULT_GA2V)
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--force", action="store_true", help="write even without the hot-reload check (install.ps1)")
    a = ap.parse_args()
    if a.status:
        print(json.dumps(status(a.ga2v), indent=2))
        return
    try:
        r = write_custom(a.ga2v) if a.force else publish(a.ga2v)
    except NeedsInstall as e:
        print("Install required first (scripts/install.ps1): " + e.args[0], file=sys.stderr)
        sys.exit(2)
    for w in r["warnings"]:
        print("WARNING: " + w)
    print(f"Published {r['themes']} theme(s) ({r['stamp']})")


if __name__ == "__main__":
    main()
