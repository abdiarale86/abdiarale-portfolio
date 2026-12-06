#!/usr/bin/env python3
"""Fill shared blocks into every page.

Each page marks where a partial goes with a pair of comments:
    <!--#header--> ... <!--/header-->
Running this script replaces whatever is between the markers with the
contents of partials/<name>.html. It is idempotent: edit a partial, run
the script, commit the result. The nav link for the current page gets
aria-current="page" automatically.

    python3 scripts/sync_partials.py          # rewrite pages
    python3 scripts/sync_partials.py --check  # exit 1 if any page is stale (used in CI)
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PARTIALS = {p.stem: p.read_text().strip() for p in (ROOT / "partials").glob("*.html")}
MARK = re.compile(r"<!--#([\w-]+)-->(.*?)<!--/\1-->", re.S)


def section_for(page: pathlib.Path) -> str:
    rel = page.relative_to(ROOT).as_posix()
    if rel == "index.html":
        return "/"
    if rel.startswith("projects/"):
        return "/projects"
    return "/" + rel.removesuffix(".html")


def render(page: pathlib.Path, text: str) -> str:
    current = section_for(page)

    def fill(m):
        name = m.group(1)
        if name not in PARTIALS:
            sys.exit(f"{page.name}: unknown partial '{name}'")
        body = PARTIALS[name]
        if name == "header":
            body = body.replace(f'href="{current}">', f'href="{current}" aria-current="page">')
        return f"<!--#{name}-->\n{body}\n<!--/{name}-->"

    return MARK.sub(fill, text)


def main():
    check = "--check" in sys.argv
    stale = []
    for page in sorted([*ROOT.glob("*.html"), *ROOT.glob("projects/*.html")]):
        old = page.read_text()
        new = render(page, old)
        if new != old:
            stale.append(page.relative_to(ROOT).as_posix())
            if not check:
                page.write_text(new)
    if check and stale:
        print("Out of date (run python3 scripts/sync_partials.py):", *stale, sep="\n  ")
        sys.exit(1)
    print(("Up to date" if check else "Synced") + f": {len(stale)} file(s) {'stale' if check else 'updated'}")


if __name__ == "__main__":
    main()
