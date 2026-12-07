"""Checks the editor translations (editor/locales/<lang>.js) against the texts used by the code.

The French text in the code is the translation key:
  editor/*.js      t('...'), tn(n, '...', '...')
  editor/index.html  text of the page, title / placeholder / aria-label attributes
  tools/*.py       T("...") (messages sent to the editor by the server)

  python tools/i18n_check.py              list missing and unused translations (exit code 1 if some are missing)
  python tools/i18n_check.py --sync       add the missing keys (empty value) and drop the unused ones in every locale
  python tools/i18n_check.py --new de     create editor/locales/de.js with every key to translate

An empty value counts as missing: the editor shows the French text instead.
"""
import argparse
import glob
import html.parser
import json
import os
import re
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDITOR = os.path.join(REPO, "editor")
LOCALES = os.path.join(EDITOR, "locales")
SOURCE = "fr"

JS_STR = r"""'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*\""""
JS_T = re.compile(r"(?<![\w.$])t\(\s*(" + JS_STR + r")")
JS_TN = re.compile(r"(?<![\w.$])tn\([^,()]+(?:\([^()]*\))?[^,()]*,\s*(" + JS_STR + r")\s*,\s*(" + JS_STR + r")")
PY_T = re.compile(r"(?<![\w.])T\(\s*(\"(?:[^\"\\\n]|\\.)*\"|'(?:[^'\\\n]|\\.)*')")
HAS_LETTER = re.compile(r"[A-Za-zÀ-ÿ]")


def js_unquote(lit):
    body = lit[1:-1]
    return re.sub(r"\\(u[0-9a-fA-F]{4}|.)", lambda m: chr(int(m.group(1)[1:], 16)) if m.group(1)[0] == "u" and len(m.group(1)) == 5
                  else {"n": "\n", "t": "\t"}.get(m.group(1), m.group(1)), body)


def py_unquote(lit):
    return js_unquote(lit)


class PageTexts(html.parser.HTMLParser):
    """Same rules as I18N.translateDom(): text nodes (spaces collapsed) and three attributes."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.keys, self.skip, self.in_title = [], 0, False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        self.in_title = tag == "title"
        for k, v in attrs:
            if k in ("title", "placeholder", "aria-label") and v:
                self.add(v)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip -= 1
        self.in_title = False

    def handle_data(self, data):
        if not self.skip:
            self.add(data)

    def add(self, text):
        k = re.sub(r"\s+", " ", text).strip()
        if k and HAS_LETTER.search(k):
            self.keys.append(k)


def collect():
    """Returns {key: first place it is used}, in the order of the sources."""
    keys = {}

    def add(k, where):
        keys.setdefault(k, where)

    page = PageTexts()
    with open(os.path.join(EDITOR, "index.html"), encoding="utf-8") as fh:
        page.feed(fh.read())
    for k in page.keys:
        add(k, "index.html")
    for path in sorted(glob.glob(os.path.join(EDITOR, "*.js"))):
        name = os.path.basename(path)
        if name == "i18n.js":
            continue
        with open(path, encoding="utf-8") as fh:
            for no, line in enumerate(fh, 1):
                if line.lstrip().startswith("//"):
                    continue
                for m in JS_TN.finditer(line):
                    add(js_unquote(m.group(1)), f"{name}:{no}")
                    add(js_unquote(m.group(2)), f"{name}:{no}")
                for m in JS_T.finditer(line):
                    add(js_unquote(m.group(1)), f"{name}:{no}")
    for path in sorted(glob.glob(os.path.join(REPO, "tools", "*.py"))):
        if os.path.basename(path) == os.path.basename(__file__):
            continue
        with open(path, encoding="utf-8") as fh:
            for no, line in enumerate(fh, 1):
                for m in PY_T.finditer(line):
                    add(py_unquote(m.group(1)), f"tools/{os.path.basename(path)}:{no}")
    return keys


HEADER = "// Editor translations: {name}. Keys are the French texts of the editor; an empty value shows the French text.\n" \
         "// Check with: python tools/i18n_check.py\n"


def locale_path(code):
    return os.path.join(LOCALES, code + ".js")


def read_locale(code):
    with open(locale_path(code), encoding="utf-8") as fh:
        text = fh.read()
    start, end = text.index("{", text.index("HS_LOCALES." + code)), text.rindex("}")
    return json.loads(text[start:end + 1])


def write_locale(code, data, name=None):
    os.makedirs(LOCALES, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, indent=2)
    with open(locale_path(code), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(HEADER.format(name=name or code))
        fh.write("window.HS_LOCALES = window.HS_LOCALES || {};\n")
        fh.write(f"window.HS_LOCALES.{code} = {body};\n")


def placeholders(s):
    return sorted(set(re.findall(r"\{(\w+)\}", s)))


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sync", action="store_true", help="add missing keys (empty) and drop unused ones")
    ap.add_argument("--new", metavar="CODE", help="create a new locale file to translate")
    ap.add_argument("--keys", action="store_true", help="print every key (JSON)")
    a = ap.parse_args()
    keys = collect()
    if a.keys:
        print(json.dumps(list(keys), ensure_ascii=False, indent=2))
        return
    if a.new:
        code = a.new.lower()
        if not re.match(r"^[a-z]{2}$", code) or code == SOURCE:
            sys.exit("language code: two letters, not 'fr' (the source language)")
        if os.path.exists(locale_path(code)):
            sys.exit(f"{locale_path(code)} already exists: use --sync")
        write_locale(code, {k: "" for k in keys})
        print(f"Created editor/locales/{code}.js ({len(keys)} texts). Translate it, then add it to LANGS in editor/i18n.js "
              f"and a <script src=\"locales/{code}.js\"> line in editor/index.html.")
        return
    missing_total = 0
    codes = sorted(os.path.basename(p)[:-3] for p in glob.glob(os.path.join(LOCALES, "*.js")))
    for code in codes:
        data = read_locale(code)
        missing = [k for k in keys if not data.get(k)]
        unused = [k for k in data if k not in keys]
        bad = [k for k in keys if data.get(k) and placeholders(data[k]) != placeholders(k)]
        missing_total += len(missing)
        print(f"[{code}] {len(keys) - len(missing)}/{len(keys)} translated, {len(missing)} missing, {len(unused)} unused, {len(bad)} placeholder mismatch")
        for k in missing:
            print(f"  missing  {keys[k]:<22} {k!r}")
        for k in unused:
            print(f"  unused   {k!r}")
        for k in bad:
            print(f"  {{param}}  {keys[k]:<22} {k!r} -> {data[k]!r}")
        if a.sync:
            with open(locale_path(code), encoding="utf-8") as fh:
                m = re.match(r"// Editor translations: (.+?)\. ", fh.readline())
            write_locale(code, {k: data.get(k, "") for k in keys}, m and m.group(1))
    if not codes:
        print("No locale yet: python tools/i18n_check.py --new en")
    sys.exit(1 if missing_total and not a.sync else 0)


if __name__ == "__main__":
    main()
