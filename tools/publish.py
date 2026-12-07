r"""Publishes the theme library to the screen: writes L-Connect's Assets/ga2v/custom/ without admin rights.

The library is shared by every Windows user of the PC:
%ProgramData%\HydroShift LCD Theme Editor\themes (HS_THEMES_DIR or --themes to use another folder).

The first install (scripts/install.ps1, admin) patches index.html and gives the user write access
to ga2v/custom. After that, publishing only rewrites files there; hs-loader.js running on the
screen sees the new custom/version.js and reloads the themes (and the engine) by itself.

    python tools/publish.py [--ga2v DIR] [--themes DIR]            publish
    python tools/publish.py [--ga2v DIR] [--themes DIR] --status   print the screen status (JSON)
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import uuid

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_GA2V = r"C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v"
FILE_RE = re.compile(r"^[\w .()-]{1,96}\.(png|jpe?g|gif|webp|svg|mp4|webm|ttf|otf|woff2?)$", re.I)
RUNTIME = ("hs-engine.js", "hs-loader.js")
TAG = "custom/hs-loader.js"
KEEP_DIRS = 2  # published theme folders kept (the screen may still play a video from the previous one)
APP_DIR = "HydroShift LCD Theme Editor"
USERS_SID = "*S-1-5-32-545"  # BUILTIN\Users, whatever the Windows language
SHARED = "@shared/"      # theme paths starting with this point to the shared media folder
SHARED_DIR = "_shared"   # its published copy, next to the theme folders (theme folders start with a-z0-9)
SHARED_RE = re.compile(r'"@shared/([^"\/]+)"')


def T(msg, **args):
    """A message for the editor: the French text is the translation key (tools/i18n_check.py collects it),
    args fill its {placeholders}. Read it with msg.format(**args)."""
    return {"msg": msg, "args": args}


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


def collect(themes_dir):
    """Themes of the library (sorted by folder). A slot used twice is kept by the first folder only."""
    tdir = themes_dir
    out, slots, warnings = [], {}, []
    for name in sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []:
        path = os.path.join(tdir, name)
        f = os.path.join(path, "theme.json")
        if name.startswith(".") or not os.path.isfile(f):
            continue
        try:
            theme = json.loads(_read(f))
        except ValueError as e:
            raise ValueError(f"theme.json invalide dans {name} : {e}")
        tid = theme.get("id") or name
        slot = theme.get("slot") or None
        if slot:
            if slot in slots:
                warnings.append(T("Emplacement {slot} déjà pris par « {owner} » : « {theme} » ne l'aura pas", slot=slot, owner=slots[slot], theme=tid))
                slot = None
            else:
                slots[slot] = tid
        mp4 = sorted(set(re.findall(r'"([^"]+\.(?:mp4|m4v|mov))"', json.dumps(theme, ensure_ascii=False), re.I)))
        if mp4:
            warnings.append(T("« {theme} » utilise une vidéo MP4 ({files}) : l'écran ne sait pas la lire (noir). Convertis-la en WebM dans l'éditeur.",
                              theme=tid, files=", ".join(m.replace(SHARED, "") for m in mp4)))
        out.append({"id": tid, "dir": name, "path": path, "slot": slot, "theme": theme, "shared": shared_refs(theme)})
    return out, warnings


def fingerprint(themes_dir, repo=REPO):
    """Changes whenever a runtime file or a theme file changes."""
    h = hashlib.sha1()
    for n in RUNTIME:
        h.update(n.encode() + _sha1_file(os.path.join(repo, "runtime", n)).encode())
    tdir, used = themes_dir, set()
    for name in sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []:
        d = os.path.join(tdir, name)
        if name.startswith(".") or not os.path.isfile(os.path.join(d, "theme.json")):
            continue
        for fn in sorted(os.listdir(d)):
            if fn == "theme.json" or FILE_RE.match(fn):
                st = os.stat(os.path.join(d, fn))
                h.update(f"{name}/{fn}|{st.st_size}|{st.st_mtime_ns}".encode())
                if fn == "theme.json":
                    try:
                        used.update(shared_refs(json.loads(_read(os.path.join(d, fn)))))
                    except ValueError:
                        pass
    media = media_dir(themes_dir)
    for fn in sorted(used):
        try:
            st = os.stat(os.path.join(media, fn))
            h.update(f"{SHARED}{fn}|{st.st_size}|{st.st_mtime_ns}".encode())
        except OSError:
            h.update(f"{SHARED}{fn}|missing".encode())
    return h.hexdigest()[:16]


def required_install(repo=REPO):
    """Version of scripts/install.ps1 in this copy of the tool (scripts/install.version)."""
    try:
        return int(_read(os.path.join(repo, "scripts", "install.version")).split()[0])
    except (OSError, ValueError, IndexError):
        return 0


def _writable(d):
    try:
        p = os.path.join(d, ".write-test-" + uuid.uuid4().hex[:6])
        with open(p, "w") as fh:
            fh.write("x")
        os.remove(p)
        return True
    except OSError:
        return False


def share_with_users(d):
    """Lets every local user modify d (best effort; the owner of a folder may change its rights)."""
    if os.name != "nt":
        return False
    try:
        r = subprocess.run(["icacls", d, "/grant", USERS_SID + ":(OI)(CI)M", "/T", "/Q"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return r.returncode == 0
    except OSError:
        return False


def default_themes_dir():
    r"""HS_THEMES_DIR, else %ProgramData%\HydroShift LCD Theme Editor\themes (created and shared with
    all users if needed), else the repository's themes/ folder."""
    env = os.environ.get("HS_THEMES_DIR")
    if env:
        return os.path.abspath(env)
    pd = os.environ.get("ProgramData")
    if pd and os.path.isdir(pd):
        d = os.path.join(pd, APP_DIR, "themes")
        if os.path.isdir(d):
            return d
        try:
            os.makedirs(d)
            share_with_users(os.path.dirname(d))
            return d
        except OSError:
            pass
    return os.path.join(REPO, "themes")


def media_dir(themes_dir):
    """Shared media of every theme (images, videos, fonts): the "media" folder next to the theme library."""
    return os.path.join(os.path.dirname(os.path.abspath(themes_dir)), "media")


def shared_refs(theme):
    """Names of the shared files a theme uses ("@shared/<name>" anywhere: background, elements, rules, fonts)."""
    return sorted({n for n in SHARED_RE.findall(json.dumps(theme, ensure_ascii=False)) if FILE_RE.match(n)})


def _lines(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return {l.strip() for l in fh if l.strip()}
    except OSError:
        return set()


def migrate_repo_themes(themes_dir, repo=REPO):
    """Copies the themes of the repository's themes/ folder (the library of older versions) that the
    shared library does not have yet, once. The originals stay where they are."""
    src = os.path.join(repo, "themes")
    marker = os.path.join(src, ".migrated")
    if os.path.normcase(os.path.abspath(src)) == os.path.normcase(os.path.abspath(themes_dir)) \
            or not os.path.isdir(src) or os.path.exists(marker):
        return []
    os.makedirs(themes_dir, exist_ok=True)
    copied = []
    for name in sorted(os.listdir(src)):
        s, d = os.path.join(src, name), os.path.join(themes_dir, name)
        if name.startswith(".") or not os.path.isfile(os.path.join(s, "theme.json")) or os.path.exists(d):
            continue
        shutil.copytree(s, d)
        copied.append(name)
    seeded = _lines(os.path.join(src, ".seeded")) - _lines(os.path.join(themes_dir, ".seeded"))
    if seeded:
        with open(os.path.join(themes_dir, ".seeded"), "a", encoding="utf-8") as fh:
            fh.writelines(n + "\n" for n in sorted(seeded))
    with open(marker, "w", encoding="utf-8") as fh:
        fh.write("Themes copied to " + themes_dir + " (" + time.strftime("%Y-%m-%d %H:%M:%S") + ")\n"
                 "This folder is no longer used by the editor.\n")
    return copied


def seed_examples(themes_dir, repo=REPO):
    """Copies examples/<dir> into the library once. .seeded remembers what was already offered,
    so a deleted example does not come back."""
    examples = os.path.join(repo, "examples")
    os.makedirs(themes_dir, exist_ok=True)
    seeded = _lines(os.path.join(themes_dir, ".seeded"))
    added = []
    for name in sorted(os.listdir(examples)) if os.path.isdir(examples) else []:
        s = os.path.join(examples, name)
        if name in seeded or not os.path.isfile(os.path.join(s, "theme.json")):
            continue
        d = os.path.join(themes_dir, name)
        if not os.path.exists(d):
            shutil.copytree(s, d)
        added.append(name)
    if added:
        with open(os.path.join(themes_dir, ".seeded"), "a", encoding="utf-8") as fh:
            fh.writelines(n + "\n" for n in added)
    return added


def prepare_library(themes_dir=None, repo=REPO):
    """Library folder ready to use: migrated from the repository, examples added. Returns its path."""
    themes_dir = themes_dir or default_themes_dir()
    for step in (migrate_repo_themes, seed_examples):
        try:
            for name in step(themes_dir, repo):
                print(("Theme copied to the library: " if step is migrate_repo_themes else "Example theme added: ") + name, flush=True)
        except OSError as e:
            print("WARNING: " + step.__name__ + ": " + str(e), file=sys.stderr, flush=True)
    return themes_dir


def status(ga2v=DEFAULT_GA2V, themes_dir=None, repo=REPO):
    """state: not-installed | needs-install | outdated | ok (+ details)."""
    themes_dir = themes_dir or default_themes_dir()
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
    inst = {}
    try:
        inst = json.loads(_read(os.path.join(custom, "install.json")))
    except (OSError, ValueError):
        pass
    s["installVersion"] = int(inst.get("version") or 0)   # 0: installed by a version without install.json
    s["installedAt"] = inst.get("installedAt")
    s["requiredInstall"] = required_install(repo)
    s["installNewer"] = s["installed"] and s["installVersion"] > s["requiredInstall"]
    s["upToDate"] = pub.get("fingerprint") == fingerprint(themes_dir, repo)
    if not s["installed"]:
        s["state"] = "not-installed"
    elif not (s["writable"] and s["hotReload"]):
        s["state"] = "needs-install"
    elif s["installVersion"] < s["requiredInstall"]:
        s["state"] = "install-outdated"   # publishing still works; the editor offers to update the install
    elif not s["upToDate"]:
        s["state"] = "outdated"
    else:
        s["state"] = "ok"
    return s


def write_custom(ga2v, themes_dir=None, repo=REPO):
    """Copies runtime + themes into ga2v/custom and writes themes.js, version.js, published.json.
    No check: used by publish() and by install.ps1 (already admin)."""
    themes_dir = themes_dir or default_themes_dir()
    custom = os.path.join(ga2v, "custom")
    os.makedirs(custom, exist_ok=True)
    entries, warnings = collect(themes_dir)
    stamp = time.strftime("%Y%m%d%H%M%S") + "-" + uuid.uuid4().hex[:4]
    pub_dir = "themes-" + stamp
    for e in entries:
        dst = os.path.join(custom, pub_dir, e["dir"])
        os.makedirs(dst)
        for fn in os.listdir(e["path"]):
            if fn == "theme.json" or FILE_RE.match(fn):
                shutil.copy2(os.path.join(e["path"], fn), os.path.join(dst, fn))
    # shared media: only the files the themes use
    media, shared_dst = media_dir(themes_dir), os.path.join(custom, pub_dir, SHARED_DIR)
    for fn in sorted({n for e in entries for n in e["shared"]}):
        src = os.path.join(media, fn)
        if os.path.isfile(src):
            os.makedirs(shared_dst, exist_ok=True)
            shutil.copy2(src, os.path.join(shared_dst, fn))
        else:
            warnings.append(T("Fichier partagé introuvable : {file}", file=fn))
    for n in RUNTIME:
        src, dst = os.path.join(repo, "runtime", n), os.path.join(custom, n)
        if not os.path.isfile(dst) or _sha1_file(src) != _sha1_file(dst):
            shutil.copyfile(src, dst + ".tmp")
            os.replace(dst + ".tmp", dst)
    lines = ["// Generated by tools/publish.py - do not edit, edit the theme in the editor instead",
             "window.HS_VERSION = " + json.dumps(stamp) + ";",
             "window.HS_THEMES = ["]
    for e in entries:
        lines.append("  { id: %s, slot: %s, base: %s, shared: %s, theme: %s }," % (
            json.dumps(e["id"]), json.dumps(e["slot"]), json.dumps("custom/%s/%s/" % (pub_dir, e["dir"])),
            json.dumps("custom/%s/%s/" % (pub_dir, SHARED_DIR)), json.dumps(e["theme"], ensure_ascii=False)))
    lines.append("];")
    _write_atomic(os.path.join(custom, "themes.js"), "\n".join(lines) + "\n")
    _write_atomic(os.path.join(custom, "published.json"), json.dumps(
        {"fingerprint": fingerprint(themes_dir, repo), "stamp": stamp, "time": time.strftime("%Y-%m-%d %H:%M:%S")}) + "\n")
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


def publish(ga2v=DEFAULT_GA2V, themes_dir=None, repo=REPO):
    themes_dir = themes_dir or default_themes_dir()
    s = status(ga2v, themes_dir, repo)
    if s["state"] in ("not-installed", "needs-install"):
        raise NeedsInstall(s["state"])
    return write_custom(ga2v, themes_dir, repo)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ga2v", default=DEFAULT_GA2V)
    ap.add_argument("--themes", default=None, help="theme library (default: %%ProgramData%%\\" + APP_DIR + "\\themes)")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--force", action="store_true", help="write even without the hot-reload check (install.ps1)")
    a = ap.parse_args()
    themes = os.path.abspath(a.themes) if a.themes else default_themes_dir()
    if a.status:
        print(json.dumps(dict(status(a.ga2v, themes), themesDir=themes), indent=2))
        return
    prepare_library(themes)
    try:
        r = write_custom(a.ga2v, themes) if a.force else publish(a.ga2v, themes)
    except NeedsInstall as e:
        print("Install required first (scripts/install.ps1): " + e.args[0], file=sys.stderr)
        sys.exit(2)
    for w in r["warnings"]:
        print("WARNING: " + w["msg"].format(**w["args"]))
    print(f"Published {r['themes']} theme(s) ({r['stamp']})")


if __name__ == "__main__":
    main()
