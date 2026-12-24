"""What an article's price should become for it to leave the margin the company meant to earn.

A price is set once, on a cost believed at the time. The next container costs more, and nobody recomputes
three hundred prices: the margin goes without a word. So the margin that was *meant* is kept, in money per
unit, and set against the real cost of the last arrival:

- once somebody has looked at the price beside its real cost, it is that price less that cost;
- before that, it is what the company's coefficient promised: the price less the purchase price times it.

The advice is that margin added to today's cost. It never says the market will bear the price: only what
the price has to be for the company to earn what it already thought it was earning.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Literal

from app.core.money import q2, q4
from app.domain.models import Organization, Product

if TYPE_CHECKING:
    from app.domain.reporting.skus import SkuBox, SkuSummary

#: Under one per cent of the price, a difference is a rounding and not a decision to take.
WORTH_SAYING = Decimal("0.01")


def assumed_coefficient(org: Organization) -> Decimal | None:
    """The coefficient the company says it applies — if what is stored is one. The settings route
    refuses anything else at the door; this does not rely on it."""
    raw = (org.settings or {}).get("assumed_coefficient")
    if raw is None or isinstance(raw, bool):
        return None
    try:
        ratio = Decimal(str(raw))
    except ArithmeticError:
        return None
    return q4(ratio) if ratio.is_finite() and Decimal(1) <= ratio <= Decimal(3) else None


@dataclass(frozen=True)
class Meant:
    price: Decimal | None
    cost: Decimal | None


@dataclass(frozen=True)
class Pricing:
    #: The real unit cost of the last arrival, and how many units it brought: the stock being sold.
    cost: Decimal
    quantity: Decimal
    bought: Decimal | None
    #: Part of that cost rests on estimates.
    estimated: bool
    margin_unit: Decimal | None = None
    margin_pct: Decimal | None = None
    #: Where the margin meant comes from; null when nothing says what was meant.
    basis: Literal["DECIDED", "COEFFICIENT"] | None = None
    #: As stored, for whoever undoes a decision.
    meant: Meant | None = None
    advised_price: Decimal | None = None
    advised_margin_unit: Decimal | None = None
    advised_margin_pct: Decimal | None = None
    #: What that arrival cost beyond what its prices were meant for: to the cent, from its totals, so that
    #: it is the very figure its own screen announced.
    to_recover: Decimal = Decimal("0.00")


def _last(boxes: list[SkuBox]) -> SkuBox | None:
    """The last box that landed with its charges, or failing that the last one with charges at all. Its
    cost may be unknown (an order with no exchange rate): an older one is not passed off as the last."""
    charged = [box for box in boxes if not box.without_charge]
    landed = [box for box in charged if box.arrived_on is not None and not box.arrival_is_estimate]
    return next(reversed(landed or charged), None)


def _pct(margin: Decimal, price: Decimal) -> Decimal:
    return (margin / price * 100).quantize(Decimal("0.1"))


def pricing_of(
    summary: SkuSummary, product: Product | None, base_currency: str, coefficient: Decimal | None
) -> Pricing | None:
    """None while no arrival of the article has a real cost to price it on."""
    box = _last(summary.boxes)
    if box is None or box.unit_landed is None or box.landed is None:
        return None
    cost = box.unit_landed
    seen: dict[str, Any] = {
        "cost": cost,
        "quantity": box.quantity,
        "bought": box.unit_fob,
        "estimated": box.estimated > 0,
    }
    price = None if product is None else product.sale_price
    # No conversion is invented: a price in another currency is compared with nothing.
    if product is None or not price or product.sale_currency not in (None, base_currency):
        return Pricing(**seen)
    margin = q4(price - cost)
    seen |= {"margin_unit": margin, "margin_pct": _pct(margin, price)}
    seen["meant"] = Meant(product.reference_price, product.reference_cost)

    from_price = product.reference_price or price
    if product.reference_cost is not None:
        basis, meant = "DECIDED", from_price - product.reference_cost
        expected = product.reference_cost * box.quantity
    elif coefficient is not None and box.fob is not None and box.unit_fob is not None:
        basis, meant = "COEFFICIENT", from_price - box.unit_fob * coefficient
        expected = box.fob * coefficient
    else:
        return Pricing(**seen)
    seen["basis"] = basis
    advised = q2(cost + meant)
    # Selling at a loss was never a margin to come back to.
    if meant <= 0 or advised - price < price * WORTH_SAYING:
        return Pricing(**seen)
    return Pricing(
        **seen,
        advised_price=advised,
        advised_margin_unit=q4(advised - cost),
        advised_margin_pct=_pct(advised - cost, advised),
        to_recover=q2(box.landed - expected - (price - from_price) * box.quantity),
    )
