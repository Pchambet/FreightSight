"""What a container really earns, from its invoices and what was in it, before anything is saved.

The figures shown to someone with no account are the ones the application gives once the same arrival
is recorded: same engine, same rates, same rounding, same choice of method (`service.record_arrival`
writes that choice on the costs). A trial that said 30,95 € and an account that said 30,97 € would be
two products.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import uuid4

from app.core.errors import Unprocessable
from app.core.money import q2, q4, to_base
from app.domain.costing import engine
from app.domain.models import AllocationMethod, CostType

#: (currency, day) -> how much one unit of it is worth in the base currency.
Rate = Callable[[str, date], Decimal]

#: The scale `po_lines.unit_volume_cbm` keeps: one piece of a line known by its total.
_UNIT_VOLUME = Decimal(1).scaleb(-16)


@dataclass(frozen=True)
class Good:
    label: str
    quantity: Decimal
    unit_price: Decimal
    #: Excluding VAT, in the base currency.
    sale_price: Decimal | None = None
    #: The whole line's, as a packing list prints it.
    volume_m3: Decimal | None = None

    @property
    def unit_volume(self) -> Decimal | None:
        return None if self.volume_m3 is None else (self.volume_m3 / self.quantity).quantize(_UNIT_VOLUME)


@dataclass(frozen=True)
class Charge:
    description: str
    amount: Decimal
    currency: str
    cost_type: CostType


@dataclass(frozen=True)
class ChargeInvoice:
    charges: Sequence[Charge]
    invoice_date: date | None = None


@dataclass(frozen=True)
class GoodResult:
    label: str
    quantity: Decimal
    unit_price: Decimal
    unit_fees: Decimal
    unit_landed: Decimal
    coefficient: Decimal | None
    sale_price: Decimal | None
    unit_margin: Decimal | None
    margin_pct: Decimal | None
    #: What the margin was believed to be, with the coefficient the person applies to every article.
    believed_margin: Decimal | None


@dataclass(frozen=True)
class Preview:
    goods: list[GoodResult]
    goods_value: Decimal
    fees: Decimal
    recoverable_vat: Decimal
    coefficient: Decimal | None
    #: Over the articles that have a sale price, and only when at least one does.
    margin: Decimal | None
    #: What the usual coefficient leaves out of this arrival; negative when it counts too much.
    forgotten: Decimal | None
    spread: AllocationMethod
    #: One unit of the goods' currency in the base currency; 1 when they are the same.
    goods_rate: Decimal


def today() -> date:
    return datetime.now(UTC).date()


def day_of(invoices: Sequence[ChargeInvoice]) -> date:
    """The day an arrival is dated: its first invoice's, since nobody was asked for another."""
    return min((i.invoice_date for i in invoices if i.invoice_date), default=today())


def spread_for(goods: Sequence[Good]) -> AllocationMethod:
    """The ship bills room, so the room every article takes decides, as soon as it is known for all of
    them. With one missing, the value does: guessing a volume would be inventing a cost."""
    known = all(good.volume_m3 is not None for good in goods)
    return AllocationMethod.BY_VOLUME if known else AllocationMethod.BY_VALUE


def method_for(cost_type: CostType, spread: AllocationMethod) -> AllocationMethod:
    """How one charge of an arrival is split, on the screen and in the books. Duty goes by customs value,
    even for an article whose tariff rate the catalogue knows: the figure recorded is the one the person
    saw, and the container's page is where the method is changed."""
    return AllocationMethod.BY_CIF_VALUE if cost_type is CostType.CUSTOMS_DUTY else spread


def margin_pct(sale_price: Decimal, landed: Decimal) -> Decimal:
    return ((sale_price - landed) / sale_price * 100).quantize(Decimal("0.1"))


def preview(
    goods: Sequence[Good],
    currency: str,
    invoices: Sequence[ChargeInvoice],
    rate: Rate,
    assumed_coefficient: Decimal | None = None,
) -> Preview:
    spread = spread_for(goods)
    goods_rate = rate(currency, day_of(invoices))
    box, order = uuid4(), uuid4()
    loads = [
        engine.Load(
            id=uuid4(),
            container_id=box,
            shipment_id=None,
            po_id=order,
            po_line_id=uuid4(),
            quantity=good.quantity,
            unit_price_base=q4(good.unit_price * goods_rate),
            unit_weight_kg=None,
            unit_volume_cbm=good.unit_volume,
            duty_rate=None,
            sort_key=("", "", number),
        )
        for number, good in enumerate(goods, start=1)
    ]
    costs: list[engine.Cost] = []
    for invoice in invoices:
        # One cost per type and currency of an invoice, as confirming it writes them.
        sums: dict[tuple[CostType, str], Decimal] = {}
        for charge in invoice.charges:
            key = (charge.cost_type, charge.currency)
            sums[key] = sums.get(key, Decimal(0)) + charge.amount
        for (cost_type, charged_in), amount in sums.items():
            if amount < 0:
                raise Unprocessable(
                    "An invoice that refunds more than it charges is a credit note", code="CREDIT_NOTE"
                )
            costs.append(
                engine.Cost(
                    id=uuid4(),
                    scope="CONTAINER",
                    target_id=box,
                    cost_type=cost_type.value,
                    amount_base=to_base(q2(amount), rate(charged_in, invoice.invoice_date or today())),
                    method=method_for(cost_type, spread).value,
                )
            )
    result = engine.allocate(costs, loads)
    if result.unallocated:
        raise Unprocessable(
            "The charges have nothing to be spread on: the articles need a price", code="NOTHING_TO_SPREAD_ON"
        )

    vat_ids = {cost.id for cost in costs if cost.cost_type in engine.EXCLUDED_FROM_LANDED}
    fees = {load.id: Decimal(0) for load in loads}
    vat = Decimal(0)
    for part in result.allocations:
        if part.cost_id in vat_ids:
            vat += part.amount_base
        else:
            fees[part.load_id] += part.amount_base

    rows: list[GoodResult] = []
    goods_value, margin = Decimal(0), None
    for good, load in zip(goods, loads, strict=True):
        assert load.fob is not None and load.unit_price_base is not None
        landed = load.fob + fees[load.id]
        unit_landed = q4(landed / good.quantity)
        goods_value += load.fob
        believed = None if assumed_coefficient is None else load.unit_price_base * assumed_coefficient
        if good.sale_price is not None:
            margin = (margin or Decimal(0)) + good.sale_price * good.quantity - landed
        rows.append(
            GoodResult(
                label=good.label,
                quantity=good.quantity,
                unit_price=load.unit_price_base,
                unit_fees=q4(fees[load.id] / good.quantity),
                unit_landed=unit_landed,
                coefficient=q4(landed / load.fob) if load.fob else None,
                sale_price=good.sale_price,
                unit_margin=None if good.sale_price is None else q2(good.sale_price - unit_landed),
                margin_pct=None if good.sale_price is None else margin_pct(good.sale_price, unit_landed),
                believed_margin=(
                    None if good.sale_price is None or believed is None else q2(good.sale_price - believed)
                ),
            )
        )
    total_fees = sum(fees.values(), Decimal(0))
    return Preview(
        goods=rows,
        goods_value=goods_value,
        fees=total_fees,
        recoverable_vat=vat,
        coefficient=q4((goods_value + total_fees) / goods_value) if goods_value else None,
        margin=None if margin is None else q2(margin),
        forgotten=(
            None
            if assumed_coefficient is None
            else q2(goods_value + total_fees - goods_value * assumed_coefficient)
        ),
        spread=spread,
        goods_rate=goods_rate,
    )
