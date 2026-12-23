"""Smoke tests for scripts/doc_sections.py."""

import unittest

from scripts.doc_sections import upsert_preamble, upsert_section

PREAMBLE = "# Title\n\n**Count:** 2\n\n"


class TestUpsert(unittest.TestCase):
    def test_hand_written_preamble_survives(self) -> None:
        text = "# Title\n\nWritten by hand.\n\n**Count:** 1\n\n> A note.\n\n## A\nbody\n"
        self.assertEqual(upsert_preamble(text, PREAMBLE),
                         text.replace("**Count:** 1", "**Count:** 2"))

    def test_new_document_gets_the_whole_preamble(self) -> None:
        self.assertEqual(upsert_preamble("", PREAMBLE), PREAMBLE)

    def test_section_is_replaced_in_place(self) -> None:
        text = "## A\nold\n## B\nkept\n"
        self.assertEqual(upsert_section(text, "## A", "## A\nnew\n"),
                         "## A\nnew\n## B\nkept\n")


if __name__ == "__main__":
    unittest.main()
