"""Recompute the 2025 MC2 proposal from the three original knowledge graphs."""
import json
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path
from statistics import mean
from zipfile import ZipFile


def participation(graph, people):
    records = {}
    for edge in graph["links"]:
        if edge.get("role") == "participant" and edge["target"] in people:
            key = (edge["source"], edge["target"], edge["key"])
            if key in records:
                raise ValueError(f"Repeated participant edge {key}")
            records[key] = edge
    return records


def sector(edge):
    labels = set(edge.get("industry") or [])
    if not labels:
        return "unlabelled"
    if labels == {"tourism"}:
        return "tourism"
    if labels <= {"large vessel", "small vessel"}:
        return "fishing"
    return "mixed"


def gap(records, meetings, roster, merge):
    blocks = defaultdict(list)
    for key, edge in records.items():
        item, person, _ = key
        industry = sector(edge)
        if person in roster and industry in ("tourism", "fishing"):
            unit = (person, meetings[item]) if merge else key
            blocks[industry, unit].append(edge["sentiment"])
    by_sector = defaultdict(list)
    for (industry, _), values in blocks.items():
        by_sector[industry].append(mean(values))
    return mean(by_sector["tourism"]) - mean(by_sector["fishing"])


def compare(records, meetings, rosters, people, chair, merge):
    a, b = rosters
    swapped = (a - {"Teddy Goldstein"}) | {"Simone Kat"}
    values = {frozenset(r): gap(records, meetings, r, merge)
              for r in combinations(sorted(people), 3)}
    ranked = sorted(values, key=values.get)
    print("\nMerged by person/meeting/sector" if merge else "\nPer record")
    for name, roster in (("TROUT", a), ("Teddy -> Simone", swapped), ("FILAH", b)):
        print(f"{name}: {values[roster]:+.3f}, rank {ranked.index(roster)+1}/{len(values)}")
    print(f"All members: {gap(records, meetings, people, merge):+.3f}")
    observed = abs(values[a] - values[b])
    pairs = list(combinations(values, 2))
    for title, subset in (
        ("All pairs", pairs),
        ("Both include chair", [(x, y) for x, y in pairs if chair in x & y]),
        ("Only chair in common", [(x, y) for x, y in pairs if x & y == {chair}]),
    ):
        rank = 1 + sum(abs(values[x] - values[y]) > observed for x, y in subset)
        print(f"{title}: distance {observed:.3f}, rank {rank}/{len(subset)}")


def main():
    archive = Path(__file__).resolve().parents[2] / "data" / "MC2_release.zip"
    names = ("TROUT", "FILAH", "journalist")
    with ZipFile(archive) as source:
        graphs = {k: json.loads(source.read(f"MC2_release/{k}.json")) for k in names}
    ref = graphs["journalist"]
    nodes = {n["id"]: n for n in ref["nodes"]}
    people = {i for i, n in nodes.items() if n.get("type") == "entity.person"}
    chair, = [p for p in people if nodes[p]["role"] == "Committee Chair"]
    meetings = {e["target"]: e["source"] for e in ref["links"]
                if e.get("role") == "part_of"}
    edges = {k: participation(g, people) for k, g in graphs.items()}
    records = edges["journalist"]
    rosters = []
    for name, rows in edges.items():
        print(name, len(rows), dict(Counter(map(sector, rows.values()))))
        roster = frozenset(k[1] for k in rows)
        if rows != {k: v for k, v in records.items() if k[1] in roster}:
            raise ValueError(f"{name} is not a complete slice of those members")
        if name != "journalist":
            rosters.append(roster)
    a, b = set(edges["TROUT"]), set(edges["FILAH"])
    print("Shared", len(a & b), "union", len(a | b),
          "missing", dict(Counter(k[1] for k in set(records) - a - b)))
    for merge in (False, True):
        compare(records, meetings, rosters, people, chair, merge)

    trips = {n["id"] for n in graphs["FILAH"]["nodes"] if n.get("type") == "trip"}
    print(f"\nSame {len(trips)} FILAH trip IDs")
    for name in ("FILAH", "journalist"):
        stops = [e for e in graphs[name]["links"] if e["source"] in trips and "time" in e]
        print(name, "with stops", len({e["source"] for e in stops}),
              "place links", len(stops), "trip_0", sum(e["source"] == "trip_0" for e in stops),
              "zones", dict(Counter(nodes[e["target"]].get("zone") for e in stops)))


if __name__ == "__main__":
    main()
