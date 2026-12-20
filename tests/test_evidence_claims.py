"""Independently check chart claims against the released graphs, before joining cleaned tables."""

import json
from datetime import date
from itertools import permutations
from pathlib import Path
from unittest import TestCase
from zipfile import ZipFile

from scripts.verify_ac import gap, identity


class EvidenceChecks(TestCase):
    @classmethod
    def setUpClass(cls):
        with ZipFile(Path(__file__).resolve().parents[1] / "data" / "MC2_release.zip") as z:
            cls.t, cls.f, cls.j = [
                json.loads(z.read("MC2_release/" + name + ".json"))
                for name in ("TROUT", "FILAH", "journalist")
            ]
        links = cls.j["links"]
        members = {v["id"] for v in cls.j["nodes"] if v.get("type") == "entity.person"}
        topics = {v["id"] for v in cls.j["nodes"] if v.get("type") == "topic"}
        cls.meetings = {v["target"]: v["source"] for v in links if v.get("role") == "part_of"}
        cls.topics = {
            v["source"]: v["target"]
            for v in links
            if v.get("role") in ("about", "plan") and v["target"] in topics
        }
        cls.members = {
            identity(v): v for v in links
            if v.get("role") == "participant" and v["target"] in members
        }
        cls.base = {
            identity(v): v for v in cls.t["links"]
            if v.get("role") == "participant" and v["target"] in members
        }

    def measure(self, records):
        return gap(records, self.meetings, self.topics, (0, 0, 0, 0))

    def test_orders(self):
        seq = {"Carol Limpet", "Tante Titan", "Simone Kat"}
        deltas = []
        for order in permutations(seq):
            current = self.base.copy()
            before = self.measure(current)
            changed = []
            for person in order:
                current.update((k, v) for k, v in self.members.items() if k[1] == person)
                after = self.measure(current)
                if before * after < 0:
                    changed.append(person)
                    deltas.append(after - before)
                before = after
            self.assertEqual(changed, ["Simone Kat"])
            self.assertEqual(set(current), set(self.members))
        self.assertEqual((round(min(deltas), 3), round(max(deltas), 3)), (0.464, 0.717))

    def test_conditional_omissions(self):
        extra = {k: v for k, v in self.members.items() if k[1] == "Simone Kat"}
        self.assertEqual(len(extra), 45)
        self.assertEqual(round(self.measure(self.base | extra), 3), 0.139)
        for group, expected in [
            (lambda k: self.topics[k[0]], {"heritage_walking_tour": (11, -0.061), "affordable_housing": (4, -0.014)}),
            (lambda k: self.meetings[k[0]], {"Meeting_7": (7, -0.047)}),
            (lambda k: k, {}),
        ]:
            flips = {}
            for value in {group(k) for k in extra}:
                removed = {k: v for k, v in extra.items() if group(k) == value}
                remaining = {k: v for k, v in extra.items() if group(k) != value}
                self.assertLess(self.measure(self.base | removed), 0)
                without = self.measure(self.base | remaining)
                if without < 0:
                    flips[value] = (len(removed), round(without, 3))
            self.assertEqual(flips, expected)

    def test_item_occurrences(self):
        for suffix in ("Discussion", "Outline"):
            item = "heritage_walking_tour_Meeting_7_" + suffix
            at = [
                {e["target"]: e for e in g["links"] if e["source"] == item and e.get("role") == "participant"}
                for g in (self.t, self.f, self.j)
            ]
            self.assertEqual([len(g) for g in at], [1, 2, 3])
            org, person = at[0]["Daughters of Port Grove"], at[2]["Simone Kat"]
            self.assertEqual(org["reason"], person["reason"])
            self.assertEqual((org["sentiment"], person["sentiment"]), (0.5, 1))

    def test_weekday_and_intersections(self):
        def visits(g):
            return {identity(e): e["time"][:10] for e in g["links"] if "time" in e}
        t, f, j = [visits(g) for g in (self.t, self.f, self.j)]
        self.assertEqual(len(set(t) & set(f)), 7)
        self.assertEqual(len(set(j) - set(t) - set(f)), 1129)
        tues = {
            k for k, day in j.items()
            if date.fromisoformat(day.replace("0040-", "2040-")).weekday() == 1
        }
        self.assertEqual([len(tues & set(s)) for s in (t, f, j)], [5, 39, 552])
        self.assertEqual(len(tues - set(t) - set(f)), 509)
        corrected = {k for k, day in j.items() if day.startswith("0040-")}
        self.assertEqual((len(corrected), len(corrected & tues)), (556, 440))
        self.assertEqual((len(set(j) - corrected), len(tues - corrected)), (807, 112))
        july17 = {k for k, day in j.items() if day.endswith("-07-17")}
        self.assertEqual((len(july17), len(july17 - set(t) - set(f))), (44, 40))
