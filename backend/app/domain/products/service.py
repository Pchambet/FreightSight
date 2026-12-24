"""The product catalogue: filling the blanks of a new order line, and being built from old ones.

The rule that matters is in `fill_blanks`: the catalogue gives a line what the line does not say, at
the moment the line is written, and is never consulted again for it — but for a weight or a volume a
price list gives to a line nothing was charged on (`lend_measures`). A landed cost that has been
computed, shown and perhaps pushed to an ERP does not move because a catalogue entry was edited.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import ContainerLoad, CostAllocation, Product, PurchaseOrder, PurchaseOrderLine

#: What a catalogue entry and an order line both know, and the entry may therefore lend.
LENDABLE = ("description", "hs_code", "duty_rate", "unit_weight_kg", "unit_volume_cbm")


def by_sku(db: Session, org_id: UUID, skus: set[str]) -> dict[str, Product]:
    if not skus:
        return {}
    rows = db.scalars(select(Product).where(Product.org_id == org_id, Product.sku.in_(skus)))
    return {product.sku: product for product in rows}


def fill_blanks(line: PurchaseOrderLine, product: Product | None) -> list[str]:
    """Copy onto `line` what it leaves empty and the catalogue knows. Returns the fields it filled.

    A zero is a value (a duty-free article has a rate of 0): only None is a blank.
    """
    if product is None:
        return []
    filled = []
    for name in LENDABLE:
        if getattr(line, name) is None and getattr(product, name) is not None:
            setattr(line, name, getattr(product, name))
            filled.append(name)
    return filled


#: A weight and a volume are what an article is, not what an order agreed.
MEASURES = ("unit_weight_kg", "unit_volume_cbm")
#: What the catalogue said of an article before a file changed it.
Measures = dict[str, Decimal | None]


def uncharged_lines(db: Session, org_id: UUID, skus: set[str]) -> list[PurchaseOrderLine]:
    """The order lines of these articles that no charge has reached: nothing about their cost was shown."""
    charged = (
        select(ContainerLoad.po_line_id)
        .join(CostAllocation, CostAllocation.container_load_id == ContainerLoad.id)
        .where(ContainerLoad.org_id == org_id)
    )
    line = PurchaseOrderLine
    return list(
        db.scalars(select(line).where(line.org_id == org_id, line.sku.in_(skus), line.id.not_in(charged)))
    )


def lend_measures(db: Session, org_id: UUID, before: dict[str, Measures]) -> dict[str, list[str]]:
    """Give the order lines already written the weight and the volume a price list has just said, so that
    their charges to come go by the room each article takes, whichever file was loaded first.

    Only where no charge has reached the line, so no figure already shown moves; and only a blank, or
    what the catalogue itself said until now (`before`) and the file has put right. Returns the lines
    whose blanks were filled, by field: taking the file back empties them again (`take_back`)."""
    db.flush()
    catalogue = by_sku(db, org_id, set(before))
    lent: dict[str, list[str]] = {}
    for line in uncharged_lines(db, org_id, set(before)):
        assert line.sku is not None
        for name in MEASURES:
            said, now = getattr(catalogue[line.sku], name), getattr(line, name)
            if said is None or said == now or now not in (None, before[line.sku][name]):
                continue
            setattr(line, name, said)
            if now is None:
                lent.setdefault(name, []).append(str(line.id))
    db.flush()
    return lent


def take_back(db: Session, org_id: UUID, products: list[Product], lent: dict[str, list[str]]) -> None:
    """Empty what `lend_measures` filled for these articles, on the lines no charge has reached since."""
    said = {product.sku: product for product in products}
    for line in uncharged_lines(db, org_id, set(said)):
        assert line.sku is not None
        for name, ids in lent.items():
            if str(line.id) in ids and getattr(line, name) == getattr(said[line.sku], name):
                setattr(line, name, None)


def set_price(
    product: Product, price: Decimal | None, currency: str | None, base: str, *, by_hand: bool = False
) -> None:
    """Change the price, and keep straight which margin it was meant to leave (`reporting/pricing.py`).

    Nobody has said yet (`reference_cost` is null): a price typed by a person is the one they mean. One
    that comes from a file or an ERP may be the advice followed there, and raising it must not raise the
    margin meant; the lowest seen is kept, so that a price put right is no reason to ask for more. A
    price in another currency says nothing about the one before."""
    before = product.sale_price if (product.sale_currency or base) == (currency or base) else None
    if price is None or before is None:
        product.reference_price = product.reference_cost = None
    elif product.reference_cost is None and price != before:
        product.reference_price = None if by_hand else min(product.reference_price or before, price)
    product.sale_price, product.sale_currency = price, currency


def write(product: Product, changes: dict[str, Any], base: str) -> None:
    """Apply a form's or a file's changes. Two of them are no field of the article:

    - `decided_on_cost`: the real unit cost on the screen when the price was set, or kept, which makes its
      margin the one meant from now on. Null: a person chose the price before any real cost was known.
    - `meant`: what was meant before, put back with the price by whoever undoes a decision."""
    by_hand, decided = "decided_on_cost" in changes, changes.pop("decided_on_cost", None)
    meant = changes.pop("meant", None)
    if "sale_price" in changes or "sale_currency" in changes:
        price = changes.pop("sale_price", product.sale_price)
        set_price(product, price, changes.pop("sale_currency", product.sale_currency), base, by_hand=by_hand)
    for name, value in changes.items():
        setattr(product, name, value)
    if product.sale_price is None:
        return
    if meant is not None:
        product.reference_price, product.reference_cost = meant["price"], meant["cost"]
    elif decided is not None:
        product.reference_price, product.reference_cost = product.sale_price, decided


def create_from_orders(db: Session, org_id: UUID) -> tuple[int, int]:
    """One catalogue entry per article already ordered and not yet in the catalogue, carrying the
    latest thing each order said about it. Returns (created, skipped because already there)."""
    lines = db.execute(
        select(PurchaseOrderLine)
        .join(PurchaseOrder, PurchaseOrder.id == PurchaseOrderLine.po_id)
        .where(PurchaseOrderLine.org_id == org_id, PurchaseOrderLine.sku.is_not(None))
        # Newest order first: for each field, the first value met is the most recent one known.
        .order_by(PurchaseOrder.order_date.desc().nulls_last(), PurchaseOrder.created_at.desc())
    ).scalars()
    known: dict[str, dict[str, object]] = {}
    for line in lines:
        assert line.sku is not None
        facts = known.setdefault(line.sku, {})
        for name in LENDABLE:
            value = getattr(line, name)
            if value is not None and name not in facts:
                facts[name] = value

    existing = set(by_sku(db, org_id, set(known)))
    for sku, facts in known.items():
        if sku not in existing:
            db.add(Product(org_id=org_id, sku=sku, **facts))
    db.flush()
    return len(known) - len(existing), len(existing)
