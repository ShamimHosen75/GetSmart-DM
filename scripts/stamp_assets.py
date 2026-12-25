#!/usr/bin/env python3
"""Add a version to every stylesheet and script address in site/.

Browsers and Cloudflare keep assets/*.css and *.js for hours. Without a new
address, visitors get a new page with the old stylesheet right after a deploy.
This writes the start of each file's SHA-256 into its address, for example
assets/site.css?v=1a2b3c4d5e, so a changed file always has a new address.

    python scripts/stamp_assets.py          # after any change to a .css or .js file in site/assets/
    python scripts/stamp_assets.py --check  # change nothing, exit 1 if a version is out of date

Standard library only.
"""

import argparse
import hashlib
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
# "assets/site.css" or 'assets/backdrop.js', with or without a version.
REFERENCE = re.compile(r"""(?<=["'])(assets/[\w./-]+\.(?:css|js))(?:\?v=[0-9a-f]*)?(?=["'])""")


class Stamper:
    def __init__(self, site):
        self.site = site
        self.done = {}  # path -> stamped text

    def version(self, asset):
        return hashlib.sha256(self.stamp(self.site / asset).encode("utf-8")).hexdigest()[:10]

    def stamp(self, path):
        """The file's text with versions filled in. Scripts load other scripts, so those go first."""
        if path not in self.done:
            text = path.read_text(encoding="utf-8")
            if path.suffix != ".css" and "vendor" not in path.parts:
                text = REFERENCE.sub(lambda m: f"{m[1]}?v={self.version(m[1])}", text)
            self.done[path] = text
        return self.done[path]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="change nothing, fail if a version is out of date")
    args = ap.parse_args(argv)
    stamper = Stamper(SITE)
    stale = []
    for path in sorted([*SITE.glob("*.html"), *(SITE / "assets").glob("*.js")]):
        text = stamper.stamp(path)
        if text != path.read_text(encoding="utf-8"):
            stale.append(path.name)
            if not args.check:
                path.write_text(text, encoding="utf-8", newline="\n")
    if args.check and stale:
        print("out of date, run python scripts/stamp_assets.py: " + ", ".join(stale))
        return 1
    print("asset versions: " + (f"updated {', '.join(stale)}" if stale else "up to date"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
