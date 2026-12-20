"""从原始 MC2 数据包独立复核清洗结果，不读取或覆盖 data/clean。"""

import csv
import json
import subprocess
import sys
import unittest
from collections import Counter, defaultdict
from datetime import datetime
from itertools import combinations
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "data" / "MC2_release.zip"


class CleanMC2Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with TemporaryDirectory() as out:
            subprocess.run([sys.executable, str(ROOT / "scripts" / "clean_mc2.py"),
                            "--zip", str(ARCHIVE), "--out", out], check=True, stdout=subprocess.PIPE)
            cls.tables = json.loads((Path(out) / "mc2_clean.json").read_text(encoding="utf-8"))
            cls.basemap = json.loads((Path(out) / "basemap.json").read_text(encoding="utf-8"))
            cls.roads = json.loads((Path(out) / "roads.json").read_text(encoding="utf-8"))
            cls.csv_rows = {}
            for name in ("trips", "visits", "meetings"):
                with (Path(out) / (name + ".csv")).open(encoding="utf-8", newline="") as f:
                    cls.csv_rows[name] = list(csv.DictReader(f))

        with ZipFile(ARCHIVE) as z:
            graph = json.loads(z.read("MC2_release/journalist.json"))
            cls.raw_map = json.loads(z.read("MC2_release/oceanus_map.geojson"))
            cls.raw_roads = json.loads(z.read("MC2_release/road_map.json"))
        cls.nodes = {n["id"]: n for n in graph["nodes"]}
        times = defaultdict(list)
        cls.person = {}
        for e in graph["links"]:
            key = e["source"]
            if cls.nodes[key].get("type") == "trip":
                if "time" in e:
                    times[key].append(datetime.fromisoformat(e["time"]).replace(year=2040))
                else:
                    cls.person[key] = e["target"]
        cls.times = {k: sorted(group) for k, group in times.items()}
        cls.starts = {k: datetime.fromisoformat(n["date"] + " " + n["start"]).replace(year=2040)
                      for k, n in cls.nodes.items() if n.get("type") == "trip"}

    def test_basemap(self):
        features = self.basemap["features"]
        self.assertEqual(len(features), len(self.raw_map["features"]))
        self.assertEqual(Counter(f["properties"]["kind"] for f in features),
                         Counter({"buoy": 12, "city": 7, "Island": 4, "Fishing Ground": 3, "Ecological Preserve": 3}))
        raw = {f["properties"]["Name"]: f["geometry"] for f in self.raw_map["features"]}
        for f in features:
            g = f["geometry"]
            self.assertEqual(g["type"], raw[f["properties"]["name"]]["type"])
            if g["type"] == "Polygon":
                ring = g["coordinates"][0]
                self.assertEqual(ring[0], ring[-1])
                self.assertEqual(len(ring), len(raw[f["properties"]["name"]]["coordinates"][0]))
                # D3 约定外环顺时针，即经纬度平面上的有向面积为负。
                area = sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1))
                self.assertLess(area, 0, f["properties"]["name"])
                raw_ring = raw[f["properties"]["name"]]["coordinates"][0]
                self.assertEqual(sorted(map(tuple, ring)), sorted((round(x, 6), round(y, 6)) for x, y in raw_ring))
        west, south, east, north = self.basemap["bbox"]
        for p in self.tables["places"]:
            if p["lon"] is None:
                continue
            self.assertTrue(west <= p["lon"] <= east and south <= p["lat"] <= north, p["place_id"])

    def test_road_endpoints(self):
        raw = self.raw_roads
        nodes, pairs = self.roads["nodes"], self.roads["links"]
        self.assertEqual((len(nodes), len(raw["links"]), len(pairs)), (2664, 3420, 3397))
        self.assertCountEqual(map(tuple, nodes), [(str(n["id"]), round(n["longitude"], 7),
                               round(n["latitude"], 7)) for n in raw["nodes"]])
        expected = {frozenset((str(e["source"]), str(e["target"]))) for e in raw["links"]}
        self.assertEqual({frozenset((nodes[i][0], nodes[j][0])) for i, j in pairs}, expected)
        locs = {n[0]: n[1:] for n in nodes}
        for p in self.tables["places"]:
            if not p["coords_missing"]:
                self.assertEqual(locs[p["place_id"]], [p["lon"], p["lat"]])

    def test_csv_matches_json(self):
        def cell(v):
            if v is None:
                return ""
            return str(int(v)) if isinstance(v, bool) else str(v)

        for name, rows in self.csv_rows.items():
            self.assertEqual(len(rows), len(self.tables[name]))
            for i, (csv_row, row) in enumerate(zip(rows, self.tables[name]), 2):
                self.assertEqual(csv_row, {k: cell(v) for k, v in row.items()}, (name, i))

    def test_trip_intervals(self):
        trips = self.tables["trips"]
        self.assertCountEqual([t["trip_id"] for t in trips], self.starts)
        self.assertEqual(len(trips), 342)
        self.assertEqual(sum(t["overnight"] for t in trips), 27)
        self.assertEqual(sum(t["zero_length"] for t in trips), 18)
        for t in trips:
            k = t["trip_id"]
            node, start, times = self.nodes[k], self.starts[k], self.times[k]
            first, last = times[0], times[-1]
            for field in ("date", "start", "end"):
                self.assertEqual(t[field + "_raw"], node[field], k)
            self.assertEqual(t["person_id"], self.person[k], k)
            self.assertEqual(last.time().isoformat(), node["end"], k)
            self.assertLessEqual(start, first, k)
            self.assertEqual(datetime.fromisoformat(t["start"]), start, k)
            self.assertEqual(datetime.fromisoformat(t["end_inferred"]), last, k)
            self.assertEqual(t["end"], t["end_inferred"], k)
            self.assertTrue(t["end_rule"], k)
            self.assertEqual(t["duration_min"], (last - start).total_seconds() // 60, k)
            self.assertEqual(t["observed_span_min"], (last - first).total_seconds() // 60, k)
            self.assertEqual(t["overnight"], start.date() != last.date(), k)
            self.assertEqual(t["zero_length"], start == last, k)

    def test_positive_overlap_only(self):
        pairs = [(a, b) for a, b in combinations(self.starts, 2)
                 if self.person[a] == self.person[b]
                 and max(self.starts[a], self.starts[b]) < min(self.times[a][-1], self.times[b][-1])]
        affected = {k for pair in pairs for k in pair}
        self.assertEqual((len(pairs), len(affected)), (36, 65))
        for t in self.tables["trips"]:
            self.assertIs(t["overlaps"], t["trip_id"] in affected, t["trip_id"])

    def test_visit_counts_by_source(self):
        for name in ("TROUT", "FILAH"):
            with ZipFile(ARCHIVE) as z:
                g = json.loads(z.read("MC2_release/" + name + ".json"))
            ids = {n["id"] for n in g["nodes"] if n.get("type") == "trip"}
            counts = Counter(e["source"] for e in g["links"] if "time" in e)
            if name == "FILAH":
                self.assertEqual((len(ids), sum(counts.values()), len(ids - counts.keys())), (189, 165, 60))
            for t in self.tables["trips"]:
                k = t["trip_id"]
                self.assertEqual(t["n_visits_" + name], counts[k] if k in ids else None, (name, k))

    def test_visit_groups(self):
        groups = defaultdict(list)
        rows = self.tables["visits"]
        self.assertEqual(len(rows), 1363)
        self.assertFalse(any(v["outside_trip"] for v in rows))
        for v in rows:
            groups[v["trip_id"], datetime.fromisoformat(v["time"])].append(v)
        self.assertEqual(len(groups), 1046)
        self.assertEqual(len({v["time_group_id"] for v in rows}), len(groups))
        for k, times in self.times.items():
            unique = sorted(set(times))
            for i, stamp in enumerate(unique):
                group = sorted(groups[k, stamp], key=lambda v: v["seq"])
                self.assertEqual(len(group), times.count(stamp), (k, stamp))
                self.assertEqual(len({v["time_group_id"] for v in group}), 1)
                gap = (unique[i + 1] - stamp).total_seconds() // 60 if i + 1 < len(unique) else None
                for j, v in enumerate(group):
                    self.assertIs(v["time_group_first"], j == 0, v["visit_id"])
                    self.assertEqual(v["minutes_to_next"], gap if j == 0 else None, v["visit_id"])
        self.assertEqual(sum(v["minutes_to_next"] or 0 for v in rows), 110134)

    def test_meeting_dates(self):
        dates = {"Meeting_13": "2040-07-03", "Meeting_15": "2040-07-17"}
        meetings = self.tables["meetings"]
        self.assertCountEqual([m["meeting_id"] for m in meetings], ["Meeting_" + str(i) for i in range(1, 17)])
        for m in meetings:
            k = m["meeting_id"]
            self.assertEqual(m["date_raw"], self.nodes[k]["date"], k)
            self.assertEqual(m["date"], dates.get(k), k)


if __name__ == "__main__":
    unittest.main()
