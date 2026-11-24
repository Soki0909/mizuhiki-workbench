"""Refresh the public URL inventory without copying photographs or article text."""
import argparse
import json
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree as ET

ROOT = "https://tokyomizuhiki.com/sitemap.xml"
HOST = "tokyomizuhiki.com"


def xml_at(url):
    parsed = urlsplit(url)
    if (parsed.scheme, parsed.netloc) != ("https", HOST):
        raise ValueError(f"Unexpected sitemap host: {url}")
    with urlopen(url, timeout=25) as response:
        return ET.fromstring(response.read())


def category(path):
    for prefix, name in [
        ("/products/", "product"), ("/blogs/works/", "work"),
        ("/blogs/blog/", "guide"), ("/blogs/news/", "news"),
        ("/pages/", "page"), ("/collections/", "collection"), ("/blogs/", "index"),
    ]:
        if path.startswith(prefix):
            return name
    return "home" if path == "/" else "other"


def inventory(date):
    sources, entries = [], {}
    for child in xml_at(ROOT).findall("{*}sitemap"):
        url = child.findtext("{*}loc")
        if not url:
            continue
        source = xml_at(url)
        if source.tag.rsplit("}", 1)[-1] != "urlset":
            raise ValueError(f"Expected a URL sitemap: {url}")
        rows = source.findall("{*}url")
        sources.append({"url": url, "entries": len(rows)})
        for row in rows:
            loc = row.findtext("{*}loc")
            image = row.find("{*}image")
            title = image.findtext("{*}title") if image is not None else None
            path = unquote(urlsplit(loc).path)
            entry = {"path": path, "url": loc, "category": category(path),
                     "imagesListed": len(row.findall("{*}image"))}
            if title:
                entry["label"] = title
            if row.findtext("{*}lastmod"):
                entry["lastModified"] = row.findtext("{*}lastmod")
            if path not in entries or title:
                entries[path] = entry
    items = sorted(entries.values(), key=lambda item: item["path"])
    return {"root": ROOT, "accessed": date, "sources": sources,
            "summary": dict(Counter(item["category"] for item in items)), "entries": items}


def verify_product_photos(sources, audit):
    observed = {}
    for source in sources:
        if not urlsplit(source["url"]).path.startswith("/sitemap_products_"):
            continue
        for row in xml_at(source["url"]).findall("{*}url"):
            path = unquote(urlsplit(row.findtext("{*}loc")).path)
            image = row.find("{*}image")
            if path.startswith("/products/") and image is not None:
                observed[path] = image.findtext("{*}loc")
    recorded = {path: row["image"] for path, row in audit["entries"].items()}
    added = sorted(observed.keys() - recorded.keys())
    omitted = sorted(recorded.keys() - observed.keys())
    changed = sorted(path for path in observed.keys() & recorded.keys() if observed[path] != recorded[path])
    if added or omitted or changed:
        raise ValueError(f"Product photo mapping changed: added={added}, removed={omitted}, changed={changed}")
    return len(recorded)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", required=True)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--check-product-photos", action="store_true")
    options = parser.parse_args()
    result = inventory(options.date)
    if options.check_product_photos:
        audit = json.loads(Path(__file__).with_name("product-photos.json").read_text(encoding="utf-8"))
        print(f"Verified product photo sources: {verify_product_photos(result['sources'], audit)}")
    if options.write:
        data = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
        Path(__file__).with_name("inventory.json").write_text(data, encoding="utf-8")
    print(result["summary"])

