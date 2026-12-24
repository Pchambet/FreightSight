"""The example the public « Essayer » page offers to someone with no invoice at hand.

One container, two articles that take the same room and are not worth the same: what a single
coefficient cannot get right. Both enter the EU free of duty, so the invoice has no duty line: the page
spreads duty by value, and beside an article that owes some it would charge the free one too.

Writes the forwarder's PDF the page sends to the real reader, and the goods it fills in. Needs Google
Chrome, like the tester kit it borrows the invoice's look from.

    backend/.venv/bin/python docs/demo/fixtures/generate_example.py
"""

from __future__ import annotations

import json
import sys
from decimal import Decimal
from pathlib import Path

DEMO = Path(__file__).resolve().parents[1]
FRONTEND = DEMO.parents[1] / "frontend"
sys.path.insert(0, str(DEMO / "kit-testeur"))

from generate_kit import CLIENT, FORWARDER, find_chrome, fr_amount, render_pdf  # noqa: E402

CONTAINER = "MSCU6714439"
CHARGES = [
    ("Fret maritime CNNGB / FRLEH", Decimal("3780.00")),
    ("THC destination Le Havre", Decimal("285.00")),
    ("Dedouanement import", Decimal("145.00")),
    ("Camionnage Le Havre - Carquefou", Decimal("1080.00")),
]
GOODS = [
    {"label": "Chaise empilable alu", "quantity": "260", "unit_price": "21", "sale_price": "39", "volume_m3": "28,6"},
    {"label": "Table teck 180x90", "quantity": "90", "unit_price": "185", "sale_price": "549", "volume_m3": "28,8"},
]


def main() -> None:
    total = sum((amount for _, amount in CHARGES), Decimal(0))
    pad = " " * 61
    render_pdf(
        [
            FORWARDER,
            "18 quai Frissard, 76600 Le Havre - Commissionnaire de transport et en douane",
            "FACTURE N° MHL-26-0588",
            "Date : 23/12/2026",
            f"Client : {CLIENT} - 4 rue des Perrieres, 44470 Carquefou",
            f"Conteneur {CONTAINER}  40HC",
            "",
            "Designation                                   Quantite   PU            Montant",
            *(f"{label:<45} 1          {fr_amount(a):<13} {fr_amount(a):>10}" for label, a in CHARGES),
            "",
            f"Total HT{pad}{fr_amount(total):>10}",
            f"TVA 0% exoneration art. 262 CGI{' ' * 38}{fr_amount(Decimal(0)):>10}",
            f"Total TTC{pad[1:]}{fr_amount(total):>10} EUR",
        ],
        FRONTEND / "public" / "exemple-facture-transitaire.pdf",
        find_chrome(),
    )
    example = FRONTEND / "src" / "features" / "arrival" / "example.json"
    example.write_text(json.dumps({"goods": GOODS, "coefficient": "1,12"}, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
