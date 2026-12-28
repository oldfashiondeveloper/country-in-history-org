"""Refresh multilingual Wikidata facts (CC0). Run from the project root."""

import hashlib
import sys
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path

root = Path(".cache/event-facts")
root.mkdir(parents=True, exist_ok=True)
events = {
    e["id"]: e
    for e in json.loads(Path("public/data/battles/index.json").read_text())
    if e["id"].startswith("Q")
}
langs = list(json.loads(Path("src/locales/languages.json").read_text()))
prefixes = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
"""


def query(name, ids, fields, pattern):
    ids = sorted(ids)
    for i in range(0, len(ids), 2000):
        batch = ids[i : i + 2000]
        values = " ".join("wd:" + key for key in batch)
        key = hashlib.sha256(
            (prefixes + fields + pattern + values).encode()
        ).hexdigest()[:16]
        path = root / f"{name}-{key}.tsv"
        if "--refresh" in sys.argv or not path.exists():
            print(name, i, flush=True)
            sparql = (
                prefixes
                + "SELECT DISTINCT ?id "
                + fields
                + " WHERE { VALUES ?id { "
                + values
                + " } "
                + pattern
                + "}"
            )
            data = subprocess.check_output(
                [
                    "curl",
                    "--compressed",
                    "-fsS",
                    "--max-time",
                    "120",
                    "--retry",
                    "2",
                    "https://qlever.dev/api/wikidata",
                    "-H",
                    "Accept: text/tab-separated-values",
                    "--data-urlencode",
                    "query=" + sparql,
                ]
            )
            assert data.startswith(b"?id")
            path.write_bytes(data)
        for line in path.read_text().splitlines()[1:]:
            yield [
                re.sub(
                    r"^<http://www.wikidata.org/(?:entity|prop/direct)/(\w+)>$",
                    r"\1",
                    v,
                )
                for v in line.split("\t")
            ]


facts = defaultdict(dict)
entities = set()
for key, prop, value in query(
    "entities",
    events,
    "?prop ?value",
    "VALUES ?prop { wdt:P710 wdt:P276 } ?id ?prop ?value .",
):
    if key not in events or not re.fullmatch(r"Q\d+", value) or key == value:
        continue
    kind = {"P710": "participants", "P276": "sites"}[prop]
    facts[key].setdefault(kind, []).append(value)
    entities.add(value)
# The catalog's cited account of Chosin identifies the Chinese forces,
# absent from the partial P710 list. Keep the local correction on refresh.
if "Q148" not in facts["Q277337"]["participants"]:
    facts["Q277337"]["participants"].append("Q148")
entities.add("Q148")
print(len(facts), len(entities), flush=True)
labels = defaultdict(dict)
codes = ",".join(json.dumps(c) for c in langs + ["zh-hans", "zh-cn"])
for key, text in query(
    "names",
    entities,
    "?text",
    f"?id rdfs:label ?text . FILTER(LANG(?text) IN ({codes}))",
):
    value, lang = text.rsplit("@", 1)
    labels[key][lang] = value[1:-1].strip()
for translations in labels.values():
    for code in ["zh-cn", "zh-hans"]:
        if code in translations:
            translations["zh"] = translations.pop(code)
for key, record in facts.items():
    for field, values in list(record.items()):
        valid = sorted(v for v in values if labels.get(v, {}).get("en"))
        if valid:
            record[field] = valid
        else:
            del record[field]
for prop, field in [("P585", "date"), ("P580", "start"), ("P582", "end")]:
    for key, value in query(
        field,
        events,
        "?date",
        f"?id p:{prop} ?s . ?s psv:{prop} ?v . ?v wikibase:timeValue ?date ; wikibase:timePrecision 11 ; wikibase:timeCalendarModel wd:Q1985727 .",
    ):
        if not re.match(r"^[12]\d{3}-\d\d-\d\dT", value):
            continue
        year = int(value[:4])
        if year < 1583 or year != events[key].get(
            "end" if field == "end" else "year", events[key]["year"]
        ):
            continue
        facts[key].setdefault(field, []).append(value[:10])
for key, record in facts.items():
    for field in ["date", "start", "end"]:
        if field in record:
            values = record.pop(field)
            if len(values) == 1:
                record[field] = values[0]
    if "start" in record or "end" in record or "end" in events[key]:
        record.pop("date", None)
    if record.get("end", "9999") < record.get("start", ""):
        record.pop("end")
used = {
    v for d in facts.values() for f in ["sites", "participants"] for v in d.get(f, [])
}
for name, items in [
    ("event-facts", {k: v for k, v in facts.items() if v}),
    ("entity-labels", {k: labels[k] for k in used}),
]:
    with open("scripts/" + name + ".json", "w") as out:
        out.write(
            "{\n"
            + ",\n".join(
                "  "
                + json.dumps(k)
                + ": "
                + json.dumps(v, ensure_ascii=False, sort_keys=True)
                for k, v in sorted(items.items())
            )
            + "\n}\n"
        )
