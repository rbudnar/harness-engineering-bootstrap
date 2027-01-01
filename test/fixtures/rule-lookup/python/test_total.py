from unittest import TestCase

from total import total

# RULE: Reject negative quantities.
# COVERS: test/fixtures/rule-lookup/python
class TotalTest(TestCase):
    def test_negative_quantity(self):
        with self.assertRaises(ValueError):
            total([-1])
