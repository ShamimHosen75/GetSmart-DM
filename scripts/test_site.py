#!/usr/bin/env python3
"""QA for the static website in site/.

What it does, in order:

  1. Page renders: every page at 1280 px and 390 px wide, saved to test-results/site/ (gitignored).
     Fails if any page scrolls sideways at either width.
  2. Home page with motion on: the platform picker, the How to use demo, the
     popup preview, the Windows feature list and the 3D background work, with
     no script errors and no requests to other sites.
  3. Links: serves site/ on a local port and requests every internal href/src
     on every page. Fails on any non-200 or a #fragment with no matching id.
     External links are listed, not fetched.
  4. Download links: every data-release="<platform>-zip" link (the extension
     ZIP in the hero, the optional companion ZIPs below) must point at
     downloads/sidm-v<version>-<platform>.zip, matching #release-version.
     A missing ZIP is reported as EXPECTED-MISSING (the Step 4 release script
     creates it) and does not fail the run, unless --strict is given.
  5. Asset versions: every .css and .js address carries the version of the
     current file (scripts/stamp_assets.py).
  6. HTML validation with html5validator (needs Java) if it is installed;
     otherwise skipped.

Needs: pip install playwright   then   python -m playwright install chromium
       (optional) pip install html5validator

    python scripts/test_site.py            # everything
    python scripts/test_site.py --strict   # release check: ZIP must exist

Exit code 0 = all checks passed (missing ZIP allowed without --strict).
"""

import argparse
import functools
import html.parser
import http.server
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
OUT = ROOT / "test-results" / "site"
PAGES = sorted(p.name for p in SITE.glob("*.html"))  # every page, guides included
WIDTHS = [1280, 390]

# Fallback Chromium locations, used only when Playwright's own browser is missing.
CHROMIUM_FALLBACKS = [os.environ.get("CHROMIUM_PATH", ""), "/opt/pw-browsers/chromium"]

results = []  # (status, check, detail)


def report(status, check, detail=""):
    results.append((status, check, detail))
    print(f"[{status}] {check}" + (f": {detail}" if detail else ""), flush=True)


# ---------------------------------------------------------------------------
# Browser launch
# ---------------------------------------------------------------------------

def launch_kwargs():
    """Extra kwargs for launch(): an explicit executable only when needed."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        if Path(p.chromium.executable_path).exists():
            return {}
    for path in CHROMIUM_FALLBACKS:
        if path and Path(path).exists():
            return {"executable_path": path}
    sys.exit("Chromium not found. Run: python -m playwright install chromium")


# ---------------------------------------------------------------------------
# 1. Page renders
# ---------------------------------------------------------------------------

def render_pages(pw, kwargs, base_url):
    OUT.mkdir(parents=True, exist_ok=True)
    browser = pw.chromium.launch(**kwargs)
    try:
        for width in WIDTHS:
            # Reduced motion: full-page shots show the finished, still state.
            ctx = browser.new_context(viewport={"width": width, "height": 900}, reduced_motion="reduce")
            page = ctx.new_page()
            for name in PAGES:
                page.goto(f"{base_url}/{name}")
                page.wait_for_load_state("load")
                stem = name.removesuffix(".html")
                page.screenshot(path=str(OUT / f"{stem}-{width}.png"), full_page=True)
                overflow = page.evaluate(
                    "document.documentElement.scrollWidth - document.documentElement.clientWidth"
                )
                if overflow > 0:
                    report("FAIL", f"no horizontal scroll {name} @{width}", f"{overflow}px too wide")
                else:
                    report("PASS", f"no horizontal scroll {name} @{width}")
            ctx.close()
    finally:
        browser.close()
    report("PASS", "page renders", f"saved to {OUT.relative_to(ROOT)}")


# ---------------------------------------------------------------------------
# 2. Home page with motion on
# ---------------------------------------------------------------------------

def check_home(pw, kwargs, base_url):
    browser = pw.chromium.launch(**kwargs)
    try:
        for width in WIDTHS:
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            page = ctx.new_page()
            errors, outside, problems = [], [], []
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("request", lambda r: r.url.startswith(("http:", "https:"))
                    and not r.url.startswith(base_url) and outside.append(r.url))

            def expect(ok, problem):
                if not ok:
                    problems.append(problem)

            page.goto(f"{base_url}/index.html")

            page.click("[data-mode=desktop]")
            expect(page.is_visible("#stageDesktop") and page.is_hidden("#stageBrowser"),
                   "the hero preview did not switch to Desktop")
            page.click("[data-mode=android]")
            expect(page.get_attribute("#stage", "data-mode") == "android"
                   and page.is_visible("#stageBrowser"),
                   "the hero preview did not switch to Android")

            def demo_at(step):
                return (f"s{step}" in page.get_attribute("#demo-screen", "class").split()
                        and page.get_attribute(f"#demo-steps [data-step='{step}']", "aria-pressed") == "true")

            expect(demo_at(1), "the demo does not start at step 1")
            page.click("#demo-play")
            expect(demo_at(2), "Play did not move the demo to step 2")
            page.click("#demo-dl")
            expect(demo_at(3), "Download did not open the quality menu")
            page.click("#demo-try")
            expect(demo_at(4), "Try it did not move the demo to step 4")
            page.click("#demo-steps [data-step='2']")
            expect(demo_at(2), "clicking step 2 did not show it")
            page.click("[data-tab=Android]")
            expect(demo_at(1) and "Android" in page.text_content("#demo-cap"),
                   "the Android tab did not restart the demo")

            page.click("[data-pop=dark]")
            expect(page.is_visible("#pop-dark") and page.is_hidden("#pop-light"),
                   "the popup preview did not switch to dark")
            for button in page.locator("[data-win]").all():
                button.click()
                pane = page.locator(f"[data-pane='{button.get_attribute('data-win')}']")
                expect(pane.is_visible(), f"Windows feature {button.get_attribute('data-win')} shows nothing")

            page.click("#pipeBtn")
            try:
                page.wait_for_function(
                    "document.getElementById('pipeStatus').textContent.startsWith('Saved')", timeout=10_000)
            except Exception:  # noqa: BLE001
                problems.append("the download journey did not finish")
            page.fill("#connRange", "1")
            expect(page.text_content("#connOut") == "1 lane" and page.text_content("#speedOut") == "3.2 MB/s",
                   "the connections slider did not update its numbers")
            for button in page.locator("[data-scr]").all():
                button.click()
                expect(page.is_visible(f"#scr-{button.get_attribute('data-scr')}"),
                       f"phone tab {button.get_attribute('data-scr')} shows nothing")

            if width < 900:
                page.evaluate("scrollTo(0, 0)")
                page.click("#burger")
                expect(page.locator(".mnav a").first.is_visible(), "the phone menu did not open")

            try:  # loaded after the page is idle
                page.wait_for_function("typeof window.THREE === 'object'", timeout=10_000)
            except Exception:  # noqa: BLE001
                problems.append("the 3D background did not load")
            overflow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            expect(overflow <= 0, f"{overflow}px horizontal scroll with motion on")
            expect(not errors, "console: " + "; ".join(errors))
            expect(not outside, "requests to other sites: " + ", ".join(outside))
            report("FAIL" if problems else "PASS", f"home page with motion @{width}", "; ".join(problems))
            ctx.close()
    finally:
        browser.close()


# ---------------------------------------------------------------------------
# 3. Links
# ---------------------------------------------------------------------------

class LinkParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []  # (attr value, tag)
        self.ids = set()
        self.by_id = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
            self.by_id[attrs["id"]] = attrs
        for key in ("href", "src"):
            if attrs.get(key):
                self.links.append((attrs[key], tag))


def parse(name):
    parser = LinkParser()
    parser.feed((SITE / name).read_text(encoding="utf-8"))
    return parser


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(SITE))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def check_links(base_url, download_href):
    """download_href: the set of release ZIP links, which check_download covers."""
    parsed = {name: parse(name) for name in PAGES}
    external = set()
    bad = []
    checked = 0
    for name, parser in parsed.items():
        for value, _tag in parser.links:
            url = urllib.parse.urlsplit(value)
            if url.scheme in ("http", "https", "mailto"):
                external.add(value)
                continue
            if value in download_href:
                continue  # release ZIPs are checked separately in check_download
            target = url.path or name
            if url.fragment:
                if target not in parsed:
                    bad.append(f"{name}: {value} (fragment on unknown page)")
                elif url.fragment not in parsed[target].ids:
                    bad.append(f"{name}: {value} (no id '{url.fragment}' in {target})")
            if url.path:
                checked += 1
                try:
                    with urllib.request.urlopen(f"{base_url}/{url.path}") as resp:
                        if resp.status != 200:
                            bad.append(f"{name}: {value} (HTTP {resp.status})")
                except urllib.error.HTTPError as exc:
                    bad.append(f"{name}: {value} (HTTP {exc.code})")
    if bad:
        report("FAIL", "internal links", "; ".join(bad))
    else:
        report("PASS", "internal links", f"{checked} local URLs return 200, all #fragments exist")
    report("INFO", "external links (not fetched)", ", ".join(sorted(external)))


# ---------------------------------------------------------------------------
# 4. Download link
# ---------------------------------------------------------------------------

def check_download(strict):
    """Check every release ZIP link (data-release="<platform>-zip"). Returns their hrefs."""
    index = parse("index.html")
    html_text = (SITE / "index.html").read_text(encoding="utf-8")
    version_match = re.search(r'id="release-version"[^>]*>([^<]+)<', html_text)
    version = version_match.group(1).strip() if version_match else ""
    link = index.by_id.get("download-link", {})
    if link.get("data-release") != "extension-zip":
        report("FAIL", "download link", '#download-link has no data-release="extension-zip" (the main download is the extension alone)')
    hrefs = set()
    for platform, href in re.findall(
            r'<a\b[^>]*\bdata-release="([\w-]+)-zip"[^>]*\bhref="([^"]*)"', html_text):
        hrefs.add(href)
        check = f"download link ({platform})"
        ext = "exe" if platform == "companion-setup" else "apk" if platform.startswith("android") else "zip"
        expected = f"downloads/sidm-v{version}-{platform}.{ext}"
        if ext == "apk":
            # Too big for the website host: the APKs live in the GitHub Release.
            expected = ("https://github.com/ShamimHosen75/GetSmart-DM/releases/download/"
                        f"v{version}/sidm-v{version}-{platform}.apk")
        if href != expected:
            report("FAIL", check, f"href is '{href}', expected '{expected}' (from #release-version)")
            continue
        if ext == "apk":
            report("PASS", check, f"{href} (GitHub Release)")
            continue
        zip_path = SITE / href
        if zip_path.is_file():
            report("PASS", check, f"{href} exists ({zip_path.stat().st_size / 1_048_576:.1f} MB)")
        elif strict:
            report("FAIL", check, f"{href} does not exist")
        else:
            report("EXPECTED-MISSING", check,
                   f"{href} not built yet; scripts/release.py puts it in site/downloads/")
    if not hrefs:
        report("FAIL", "download link", 'no data-release="<platform>-zip" links found')
    return hrefs


# ---------------------------------------------------------------------------
# 5. HTML validation
# ---------------------------------------------------------------------------

def validate_html():
    exe = shutil.which("html5validator")
    if not exe:
        report("SKIP", "HTML validation", "html5validator not installed (pip install html5validator, needs Java)")
        return
    proc = subprocess.run(
        [exe, "--root", str(SITE), "--match", "*.html", "--show-warnings"],
        capture_output=True,
        text=True,
    )
    # html5validator counts every stderr line as an error, including Java's
    # "Picked up JAVA_TOOL_OPTIONS" notice, so drop that line before judging.
    lines = [
        line
        for line in (proc.stdout + proc.stderr).splitlines()
        if line.strip() and not line.startswith("Picked up JAVA_TOOL_OPTIONS")
    ]
    output = "\n".join(lines)
    if proc.returncode == 0 or not lines:
        report("PASS", "HTML validation", output or "no errors or warnings")
    else:
        report("FAIL", "HTML validation", output)


# ---------------------------------------------------------------------------

def check_asset_versions():
    """Changed CSS/JS must have a new address, or visitors get the old file from the cache."""
    done = subprocess.run([sys.executable, str(ROOT / "scripts" / "stamp_assets.py"), "--check"],
                          capture_output=True, text=True)
    report("FAIL" if done.returncode else "PASS", "asset versions", (done.stdout + done.stderr).strip())


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--strict", action="store_true", help="fail if the release ZIP is missing")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    kwargs = launch_kwargs()
    server, base_url = serve()
    try:
        with sync_playwright() as pw:
            render_pages(pw, kwargs, base_url)
            check_home(pw, kwargs, base_url)
        download_href = check_download(args.strict)
        check_links(base_url, download_href)
        check_asset_versions()
        validate_html()
    finally:
        server.shutdown()

    failed = [r for r in results if r[0] == "FAIL"]
    print()
    print(f"{len(results)} checks: {len(failed)} failed, "
          f"{sum(r[0] == 'EXPECTED-MISSING' for r in results)} expected-missing, "
          f"{sum(r[0] == 'SKIP' for r in results)} skipped")
    return 1 if failed else 0


if __name__ == "__main__":
    start = time.time()
    code = main()
    print(f"done in {time.time() - start:.1f}s")
    sys.exit(code)
