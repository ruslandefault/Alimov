"""Wikidata'dan Hukmdorlar, Shaxslar va Janglar ro'yxatini yuklab, data/*.js fayllariga yozadi.

Ishga tushirish (loyiha papkasidan):
    python tools/fetch_wikidata.py            # hammasi
    python tools/fetch_wikidata.py battles    # faqat bittasi

Wikidata ma'lumotlari CC0 litsenziyasida — erkin foydalanish mumkin.
Nomlar o'zbekcha (uz) bo'lsa o'shani, bo'lmasa inglizcha (en) nomni oladi.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

# Asosiy: QLever (tez ishlaydigan ochiq Wikidata nusxasi). Zaxira: rasmiy Wikidata Query Service.
#   python tools/fetch_wikidata.py --wdqs people
ENDPOINT = ("https://query.wikidata.org/sparql" if "--wdqs" in sys.argv
            else "https://qlever.cs.uni-freiburg.de/api/wikidata")
PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
"""
UA = "TarixXaritasi/1.0 (fan project; static site generator)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data")
MIN_Y, MAX_Y = -800, 2026

LABELS = """
  OPTIONAL { ?%(v)s rdfs:label ?%(v)sUz FILTER(LANG(?%(v)sUz) = "uz") }
  OPTIONAL { ?%(v)s rdfs:label ?%(v)sEn FILTER(LANG(?%(v)sEn) = "en") }
"""

QUERIES = {
    # Janglar: "jang" turidagi voqealar, koordinata va sana bilan; eng mashhurlari (sitelinks)
    "battles": """
SELECT ?b ?bUz ?bEn ?date ?start ?coord ?sl WHERE {
  ?b wdt:P31 wd:Q178561 ; wdt:P625 ?coord ; wikibase:sitelinks ?sl .
  FILTER(?sl >= 12)
  OPTIONAL { ?b wdt:P585 ?date }
  OPTIONAL { ?b wdt:P580 ?start }
  %s
}""" % (LABELS % {"v": "b"}),
    # Shaxslar: tug'ilgan/vafot yili va tug'ilgan joy koordinatasi; juda mashhurlari
    "people": """
SELECT ?p ?pUz ?pEn ?birth ?death ?coord ?sl ?occEn WHERE {
  ?p wikibase:sitelinks ?sl .
  FILTER(?sl >= 70)
  ?p wdt:P31 wd:Q5 ; wdt:P569 ?birth ; wdt:P570 ?death ; wdt:P19 ?bp .
  ?bp wdt:P625 ?coord .
  OPTIONAL { ?p wdt:P106 ?occ . ?occ rdfs:label ?occEn FILTER(LANG(?occEn) = "en") }
  %s
}""" % (LABELS % {"v": "p"}),
    # Hukmdorlar: monarx turidagi lavozim, boshlanish/tugash yillari, davlat poytaxti koordinatasi
    "rulers": """
SELECT ?r ?rUz ?rEn ?s ?e ?c ?cUz ?cEn ?coord ?sl WHERE {
  ?r wikibase:sitelinks ?sl .
  FILTER(?sl >= 45)
  ?r wdt:P31 wd:Q5 ; p:P39 ?st .
  ?st ps:P39 ?pos ; pq:P580 ?s ; pq:P582 ?e .
  ?pos wdt:P279* wd:Q116 .
  ?pos wdt:P1001 ?c .
  ?c wdt:P36 ?cap . ?cap wdt:P625 ?coord .
  %s
  %s
}""" % (LABELS % {"v": "r"}, LABELS % {"v": "c"}),
}


def run(query):
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": PREFIXES + query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)["results"]["bindings"]
        except Exception as e:  # noqa: BLE001 — tarmoq xatosi: qayta urinamiz
            print(f"  xato ({e}); qayta urinish {attempt + 1}/5", file=sys.stderr)
            # Wikidata ba'zan daqiqasiga 1 ta so'rovgacha cheklaydi (HTTP 429)
            time.sleep(65)
    raise SystemExit("Wikidata so'rovi bajarilmadi")


def val(row, k):
    return row[k]["value"] if k in row else None


def year(s):
    # "-0331-10-01T00:00:00Z" yoki "1402-07-20T00:00:00Z"
    if not s:
        return None
    m = re.match(r"^(-?)0*(\d+)-", s)
    if not m:
        return None
    y = int(m.group(2))
    return -y if m.group(1) else y


def coord(s):
    m = re.match(r"(?i)Point\(([-\d.eE]+) ([-\d.eE]+)\)", s or "")
    if not m:
        return None
    lon, lat = float(m.group(1)), float(m.group(2))
    return [round(lat, 2), round(lon, 2)]


def name(row, v):
    return val(row, v + "Uz") or val(row, v + "En")


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def ok_year(y):
    return y is not None and MIN_Y <= y <= MAX_Y


def build_battles(rows):
    out = {}
    for r in rows:
        q, n, ll = qid(val(r, "b")), name(r, "b"), coord(val(r, "coord"))
        y = year(val(r, "date")) or year(val(r, "start"))
        if not (n and ll and ok_year(y)) or re.match(r"^Q\d+$", n):
            continue
        sl = int(val(r, "sl"))
        if q not in out or out[q]["s"] < sl:
            out[q] = {"q": q, "n": n, "y": y, "ll": ll, "s": sl}
    return sorted(out.values(), key=lambda x: x["y"])


def build_people(rows):
    out = {}
    for r in rows:
        q, n, ll = qid(val(r, "p")), name(r, "p"), coord(val(r, "coord"))
        b, d = year(val(r, "birth")), year(val(r, "death"))
        if not (n and ll and ok_year(b) and ok_year(d)) or d < b or d - b > 120:
            continue
        if q not in out:
            out[q] = {"q": q, "n": n, "y": [b, d], "ll": ll, "s": int(val(r, "sl")), "o": []}
        occ = val(r, "occEn")
        if occ and occ not in out[q]["o"] and len(out[q]["o"]) < 2:
            out[q]["o"].append(occ)
    return sorted(out.values(), key=lambda x: x["y"][0])


def build_rulers(rows):
    out = {}
    for r in rows:
        q, n, ll = qid(val(r, "r")), name(r, "r"), coord(val(r, "coord"))
        s, e = year(val(r, "s")), year(val(r, "e"))
        c = name(r, "c")
        if not (n and ll and c and ok_year(s) and ok_year(e)) or e < s or e - s > 80:
            continue
        key = (q, s, e)
        if key not in out:
            out[key] = {"q": q, "n": n, "y": [s, e], "c": c, "ll": ll, "s": int(val(r, "sl"))}
    return sorted(out.values(), key=lambda x: x["y"][0])


def write(name_, var, items, note):
    path = os.path.join(OUT, name_ + ".js")
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"// {note}\n// Manba: Wikidata (CC0). tools/fetch_wikidata.py bilan yaratilgan — qo'lda tahrirlamang.\n")
        f.write(f"const {var} = [\n")
        for it in items:
            f.write("  " + json.dumps(it, ensure_ascii=False, separators=(",", ":")) + ",\n")
        f.write("];\n")
    print(f"  {path}: {len(items)} ta")


JOBS = {
    "battles": (build_battles, "BATTLES", "Janglar: q — Wikidata ID, n — nomi, y — yili, ll — [kenglik, uzunlik], s — mashhurlik"),
    "people": (build_people, "PEOPLE", "Shaxslar: y — [tug'ilgan, vafot], ll — tug'ilgan joyi, o — kasbi (en)"),
    "rulers": (build_rulers, "RULERS", "Hukmdorlar: y — [hukmronlik boshi, oxiri], c — davlat, ll — poytaxt"),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for key in [a for a in sys.argv[1:] if not a.startswith("--")] or list(JOBS):
        build, var, note = JOBS[key]
        print(f"{key}: so'rov yuborilmoqda…")
        t = time.time()
        rows = run(QUERIES[key])
        print(f"  {len(rows)} qator, {time.time() - t:.0f} s")
        write(key, var, build(rows), note)
