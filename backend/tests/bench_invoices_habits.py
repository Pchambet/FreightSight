"""The third set: one plain invoice, and one writing habit changed at a time.

The first two sets were drawn by one hand, which always grouped thousands with a space, always wrote
dates in figures and always printed « Total HT » on a row of its own. A reader at 100 % on them did
not see « 2983,19 » at all. So here the invoice stays the same and the way of writing it moves: what
billing programs do to amounts, dates, numbers, totals and columns.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator, Sequence
from datetime import date
from decimal import Decimal

from bench_invoices_corpus import LEFT, RIGHT, Case, Expected
from bench_invoices_pdf import Cell, make_pdf

from app.domain.models import CostType

NUMBER, ISSUED = "FA-26-0412", date(2026, 11, 24)
FREIGHT, THC, HAUL = "Fret maritime Shanghai / Le Havre", "THC Le Havre", "Camionnage Le Havre - Nantes"
CHARGES = ((FREIGHT, "2 983,19"), (THC, "228,00"), (HAUL, "1 080,00"))
TOTALS = (("Total HT", "4 291,19"), ("TVA 20 %", "216,00"), ("Total TTC", "4 507,19"))
Row = Sequence[str]
#: (x, y, text): a figure right of the middle of the page is set against its right edge.
Mark = tuple[float, float, str]


def _expected(number: str = NUMBER, issued: date = ISSUED, *, net: bool = True) -> Expected:
    lines = (
        (Decimal("2983.19"), CostType.OCEAN_FREIGHT),
        (Decimal("228.00"), CostType.THC),
        (Decimal("1080.00"), CostType.DRAYAGE),
    )
    subtotal = Decimal("4291.19") if net else None
    return Expected(number, issued, "EUR", subtotal, Decimal("4507.19"), lines, ("MSCU4821990",))


def _page(marks: Sequence[Mark]) -> bytes:
    cells = [
        Cell(
            x, y, text, align="right" if x >= 300 and text[:1] in "-0123456789€E" and "," in text else "left"
        )
        for x, y, text in marks
    ]
    return make_pdf([cells])


def _table(rows: Sequence[Row], xs: Sequence[float] = (LEFT, RIGHT), y: float = 670) -> list[Mark]:
    return [
        (x, y - 16 * i, text) for i, row in enumerate(rows) for x, text in zip(xs, row, strict=True) if text
    ]


def _head(title: str = f"FACTURE N° {NUMBER}", dated: str = "Date : 24/11/2026") -> list[Mark]:
    return [
        (LEFT, 800, "TRANSIT DU BANC D'ESSAI"),
        (330, 760, title),
        (330, 745, dated),
        (LEFT, 720, "Conteneur MSCU4821990"),
    ]


def _totals(rows: Sequence[Row] = TOTALS, y: float = 580) -> list[Mark]:
    return _table(rows, (380, RIGHT), y)


def _plain(
    title: str = f"FACTURE N° {NUMBER}",
    dated: str = "Date : 24/11/2026",
    charges: Sequence[Row] = CHARGES,
    totals: Sequence[Row] = TOTALS,
) -> bytes:
    return _page([*_head(title, dated), *_table([("Désignation", "Montant HT"), *charges]), *_totals(totals)])


def _amounts(write: Callable[[str], str]) -> bytes:
    return _plain(
        charges=[(label, write(amount)) for label, amount in CHARGES],
        totals=[(label, write(amount)) for label, amount in TOTALS],
    )


def _writing() -> Iterator[Case]:
    amounts: dict[str, Callable[[str], str]] = {
        "2983,19": lambda a: a.replace(" ", ""),
        "2.983,19": lambda a: a.replace(" ", "."),
        "2983.19": lambda a: a.replace(" ", "").replace(",", "."),
        "2,983.19": lambda a: a.replace(",", ".").replace(" ", ","),
        "2 983,19 €": lambda a: f"{a} €",
        "EUR 2 983,19": lambda a: f"EUR {a}",
    }
    for name, write in amounts.items():
        yield Case(f"montants {name}", "habitudes", _amounts(write), _expected())
    for dated in (
        "Le 24 novembre 2026", "Date : 24.11.2026", "Date : 24/11/26", "24-NOV-2026", "2026-11-24",
        "Date: November 24, 2026",
    ):  # fmt: skip
        yield Case(f"date « {dated} »", "habitudes", _plain(dated=dated), _expected())
    first = _plain(dated="Émise le 1er décembre 2026")
    yield Case("date « 1er décembre »", "habitudes", first, _expected(issued=date(2026, 12, 1)))
    for title in (
        f"Facture numéro {NUMBER}", f"N° de facture : {NUMBER}", 
        f"FACTURE {NUMBER} du 24/11/2026",
    ):  # fmt: skip
        yield Case(f"numéro « {title} »", "habitudes", _plain(title), _expected())
    for word in ("Montant dû", "Solde à payer", "Net à régler", "Reste à payer", "NET À PAYER"):
        totals = (*TOTALS[:2], (word, "4 507,19"))
        yield Case(f"total « {word} »", "habitudes", _plain(totals=totals), _expected())
    for word in ("Total H.T.", "Total hors taxes", "Net commercial"):
        totals = ((word, "4 291,19"), *TOTALS[1:])
        yield Case(f"net « {word} »", "habitudes", _plain(totals=totals), _expected())


def _layouts() -> Iterator[Case]:
    charges = _table([("Désignation", "Montant HT"), *CHARGES])

    def case(name: str, marks: Sequence[Mark], *, net: bool = True) -> Case:
        return Case(name, "habitudes", _page(marks), _expected(net=net))

    side_by_side = [("Total HT", "Total TVA", "Total TTC"), ("4 291,19", "216,00", "4 507,19")]
    yield case("totaux côte à côte", [*_head(), *charges, *_table(side_by_side, (330, 440, RIGHT), 580)])
    recap = [
        ("Base HT", "Taux", "Montant TVA"),
        ("1 080,00", "20,00", "216,00"),
        ("3 211,19", "0,00", "0,00"),
    ]
    yield case(
        "récapitulatif par taux de TVA",
        [
            *_head(),
            *charges,
            *_table(recap, (330, 440, RIGHT), 580),
            *_totals([("Net à payer", "4 507,19")], 520),
        ],
        net=False,
    )
    boxed = _table(
        [("Numéro", "Date", "Code client"), (NUMBER, "24/11/2026", "C00412")], (300, 400, 500), 750
    )
    yield case(
        "numéro et date dans un tableau",
        [(LEFT, 800, "TRANSIT DU BANC"), (330, 770, "FACTURE"), *boxed, _head()[3], *charges, *_totals()],
    )
    arrival = [(LEFT, 780, "Arrivée navire : 20/11/2026"), *_head(dated="Date de facture : 24/11/2026")]
    yield case("arrivée imprimée avant la date", [*arrival, *charges, *_totals()])
    both = [
        ("Désignation", "Montant HT", "Montant TTC"),
        (FREIGHT, "2 983,19", "2 983,19"),
        (THC, "228,00", "228,00"),
        (HAUL, "1 080,00", "1 296,00"),
    ]
    yield case("HT et TTC sur chaque ligne", [*_head(), *_table(both, (LEFT, 440, RIGHT)), *_totals()])
    converted = [
        ("Libellé", "Base", "Taux", "Montant EUR"),
        (FREIGHT, "3 337,00 USD", "0,89398", "2 983,19"),
        (THC, "1", "228,00", "228,00"),
        (HAUL, "1", "1 080,00", "1 080,00"),
    ]
    yield case("base en dollars", [*_head(), *_table(converted, (LEFT, 350, 440, RIGHT)), *_totals()])
    quoted = [("Désignation", "Montant HT"), (f"{FREIGHT} USD 3 337,00 / 1,1186", "2 983,19"), *CHARGES[1:]]
    yield case("dollars cités dans le libellé", [*_head(), *_table(quoted), *_totals()])
    footer: Mark = (LEFT, 480, "SAS au capital total de 50 000,00 EUR")
    yield case("capital social sous les totaux", [*_head(), *charges, *_totals(), footer])


def cases() -> list[Case]:
    return [*_writing(), *_layouts()]
