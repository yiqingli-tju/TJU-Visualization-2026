"""Recompute the A/C comparison from the source graphs. Writes JSON to stdout only.

Spec keys, left to right: merge person-meeting-sector, exclude housing,
count the seafood festival in both sectors, average over paired members.
"""
import json
from collections import Counter, defaultdict
from fractions import Fraction
from itertools import combinations, product
from pathlib import Path
from statistics import mean
from zipfile import ZipFile


def identity(edge):
    return edge["source"], edge["target"], edge["key"]


def gap(edges, meetings, topics, flags):
    merge, no_housing, both, paired = flags
    sides = [defaultdict(list), defaultdict(list)]
    for key, edge in edges.items():
        item, person, _ = key
        topic = topics[item]
        if no_housing and topic == "affordable_housing":
            continue
        if edge.get("sentiment") is None:
            continue
        industries = set(edge.get("industry") or ())
        if industries == {"tourism"}:
            buckets = [0]
        elif industries and industries <= {"large vessel", "small vessel"}:
            buckets = [1]
        elif both and topic == "seafood_festival" and "tourism" in industries:
            buckets = [0, 1]
        else:
            continue
        for side in buckets:
            unit = meetings[item] if merge else key
            sides[side][person, unit].append(Fraction(str(edge["sentiment"])))
    groups = [defaultdict(list), defaultdict(list)]
    for i, bucket in enumerate(sides):
        for (person, _), values in bucket.items():
            groups[i][person].append(mean(values))
    if paired:
        shared = set(groups[0]).intersection(groups[1])
        if not shared:
            return None
        value = mean(mean(groups[0][p]) - mean(groups[1][p]) for p in shared)
    elif all(groups):
        value = mean(map(mean, sides[0].values())) - mean(map(mean, sides[1].values()))
    else:
        return None
    return round(float(value), 10)


def audit():
    project = Path(__file__).resolve().parents[1]
    with ZipFile(project / "data" / "MC2_release.zip") as z:
        graphs = [json.loads(z.read("MC2_release/" + name + ".json"))
                  for name in ("TROUT", "FILAH", "journalist")]
    nodes = {n["id"]: n for n in graphs[2]["nodes"]}
    people = sorted(n for n, value in nodes.items() if value.get("type") == "entity.person")
    full = graphs[2]["links"]
    meetings = {e["target"]: e["source"] for e in full if e.get("role") == "part_of"}
    topics = {e["source"]: e["target"] for e in full if e.get("role") in ("about", "plan")
              and nodes.get(e["target"], {}).get("type") == "topic"}
    scopes, visits, owners = [], [], []
    for graph in graphs:
        rows = [e for e in graph["links"] if e.get("role") == "participant" and e["target"] in people]
        records = {identity(e): e for e in rows}
        if len(records) != len(rows):
            raise ValueError("Duplicate participant relation")
        scopes.append(records)
        owns = {e["source"]: e["target"] for e in graph["links"]
                if e["target"] in people and nodes.get(e["source"], {}).get("type") == "trip"}
        owners.append(owns)
        visits.append({identity(e): owns[e["source"]] for e in graph["links"] if "time" in e})

    a, b, ref = scopes
    union = {**a, **b}
    combos = list(combinations(people, 3))
    spec = {}
    for flags in product([0, 1], repeat=4):
        def estimate(data):
            return gap(data, meetings, topics, flags)
        values = [estimate({k: e for k, e in ref.items() if k[1] in c}) for c in combos]
        spec["".join(map(str, flags))] = {
            "gaps": [estimate(d) for d in (a, b, union, ref)],
            "trios": values,
            "simone": estimate({k: e for k, e in ref.items() if k in a or k[1] == "Simone Kat"}),
        }

    def flip_count(i):
        count = 0
        for key, row in spec.items():
            if key[i] == "1":
                continue
            before = row["gaps"][-1]
            after = spec[key[:i]+"1"+key[i+1:]]["gaps"][-1]
            if before is not None and after is not None and before*after < 0:
                count += 1
        return count

    teddy = "Teddy Goldstein"
    added = visits[2].keys() - visits[0].keys()
    pronunciations = Counter(e["reason"].strip() for e in ref.values() if e.get("reason"))
    phrase, freq = pronunciations.most_common(1)[0]
    repeated = [k for k, e in ref.items() if (e.get("reason") or "").strip() == phrase]
    return {
        "sources": list(map(len, (a, b, union, ref))),
        "overlap": len(a.keys() & b.keys()),
        "trioOrder": ["|".join(c) for c in combos],
        "specifications": spec,
        "pairedFlips": [flip_count(i) for i in range(4)],
        "teddy": [[sum(k[1] == teddy for k in data), list(trips.values()).count(teddy),
                   list(stops.values()).count(teddy)] for data, trips, stops in zip(scopes, owners, visits)],
        "teddyNewTourism": sum(visits[2][k] == teddy and nodes[k[1]].get("zone") == "tourism"
                               for k in added),
        "filah": {p: [list(visits[1].values()).count(p),
                      sum(v == p and k[0] in owners[1] for k, v in visits[2].items())]
                  for p in sorted(set(owners[1].values()))},
        "phrases": [sum(pronunciations.values()), len(pronunciations), freq,
                    len({k[1] for k in repeated}), len({meetings[k[0]] for k in repeated})],
        "debate": {k[1]: e["sentiment"] for k, e in ref.items()
                   if k[0] == "affordable_housing_Meeting_7_Debate_Discussion"},
    }


if __name__ == "__main__":
    print(json.dumps(audit(), ensure_ascii=False, indent=2))
