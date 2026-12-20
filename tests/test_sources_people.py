"""Verify A/C independently from the original three graphs, without the cleaned JSON."""
import json
import unittest
from pathlib import Path

from scripts.verify_ac import audit


class RawComparisonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.summary = audit()

    def test_source_and_roster_fixture(self):
        path = Path(__file__).with_name("ac_reference.json")
        self.assertEqual(json.loads(path.read_text()), self.summary)

    def test_teddy_and_repeated_reason(self):
        result = self.summary
        self.assertEqual(result["teddy"], [[22, 1, 6], [0, 0, 0], [22, 43, 223]])
        self.assertEqual(result["teddyNewTourism"], 21)
        self.assertEqual(result["phrases"], [165, 32, 34, 1, 8])
        self.assertEqual(result["debate"], {"Ed Helpsford": 1, "Simone Kat": -1})

    def test_omissions_and_sensitivity(self):
        self.assertEqual(self.summary["filah"], {
            "Carol Limpet": [99, 362], "Simone Kat": [34, 238], "Seal": [32, 171],
        })
        self.assertEqual(self.summary["pairedFlips"], [3, 1, 1, 5])
        self.assertEqual(self.summary["sources"], [54, 78, 120, 174])
        self.assertEqual(self.summary["overlap"], 12)
