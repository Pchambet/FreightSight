"""One arrival, recorded in one go: the order, its container, what it held, and the charges.

This is the calculation someone made on one screen — sometimes before they had an account — written
where the rest of the application reads it. All of it or none of it: the caller owns the transaction.

Nothing here breaks the rule of the invoice inbox. The charges arrive as a person left them on the
screen, after reading them; `confirm()` still is what turns them into costs, and still refuses an
invoice that is already in the books.
"""

from __future__ import annotations

import hashlib
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time
from decimal import Decimal
from functools import partial
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.errors import Conflict, Unprocessable
from app.core.money import q2
from app.core.tenancy import TenantSession
from app.domain.arrivals.preview import Charge, ChargeInvoice, Good, day_of, method_for, spread_for, today
from app.domain.audit.service import (
    COST_CREATED,
    COST_FIELDS,
    INVOICE_CONFIRMED,
    ORGANIZATION_UPDATED,
    record,
    snapshot,
)
from app.domain.costing import entry
from app.domain.costing.service import recompute_org
from app.domain.documents.ports import DocumentStore
from app.domain.fx.service import FxService
from app.domain.invoices.checks import invoice_recorded, recorded_note
from app.domain.invoices.service import confirm, create_invoice
from app.domain.models import (
    AllocationMethod,
    Container,
    ContainerLoad,
    Cost,
    CostScope,
    CostStatus,
    CostType,
    Document,
    Invoice,
    InvoiceLine,
    InvoiceStatus,
    Product,
    PurchaseOrder,
    PurchaseOrderLine,
)
from app.domain.products import service as products
from app.domain.reporting.pricing import assumed_coefficient

SALE_CURRENCY = "EUR"


@dataclass(frozen=True)
class ReadInvoice(ChargeInvoice):
    """An invoice of the arrival. Without its file — charges typed by hand, or a file lost on the way
    to the account — its charges become costs directly, and no document is claimed."""

    vendor: str | None = None
    invoice_number: str | None = None
    currency: str | None = None
    total: Decimal | None = None
    subtotal: Decimal | None = None
    file: bytes | None = None
    filename: str | None = None


@dataclass(frozen=True)
class Arrival:
    container_number: str
    currency: str
    goods: Sequence[Good]
    invoices: Sequence[ReadInvoice]
    order_number: str | None = None
    assumed_coefficient: Decimal | None = None


@dataclass
class Recorded:
    container: Container
    order: PurchaseOrder
    invoices: list[Invoice] = field(default_factory=list)


def record_arrival(
    t: TenantSession, fx: FxService, store: DocumentStore, arrival: Arrival, created_by: UUID | None
) -> Recorded:
    entry.lock_books(t.db, t.org_id)
    known = t.db.scalar(
        t.q(Container).where(
            Container.container_number == arrival.container_number, Container.archived_at.is_(None)
        )
    )
    if known is not None:
        raise Conflict(
            f"Container {arrival.container_number} already exists",
            code="CONTAINER_EXISTS",
            existing_id=str(known.id),
        )
    day = day_of(arrival.invoices)
    order = _order(t, fx, arrival, day)
    # Nobody was asked when the box landed: the invoice's day puts it in a month of the reports, and
    # the container's page is where it is corrected.
    container = t.add(
        Container(
            container_number=arrival.container_number,
            ata=datetime.combine(min(day, today()), time(12), tzinfo=UTC),
        )
    )
    t.db.flush()
    for line in order.lines:
        t.add(ContainerLoad(container_id=container.id, po_line_id=line.id, quantity=line.quantity))
    _sale_prices(t, arrival.goods)
    _keep_coefficient(t, arrival.assumed_coefficient, created_by)
    t.db.flush()

    recorded = Recorded(container, order)
    spread = spread_for(arrival.goods)
    for invoice in arrival.invoices:
        if invoice.file is None:
            _costs(t, fx, container, invoice, spread, created_by)
        else:
            recorded.invoices.append(_confirmed(t, fx, store, container, invoice, spread, created_by))
    recompute_org(t.db, t.org)
    return recorded


def _keep_coefficient(t: TenantSession, said: Decimal | None, created_by: UUID | None) -> None:
    """The coefficient typed beside the result is the company's: asked once, it is not asked again. One
    the settings would refuse is left aside rather than made a reason to lose the arrival."""
    if said is None or not Decimal(1) <= said <= Decimal(3) or assumed_coefficient(t.org) == said:
        return
    before = t.org.settings or {}
    t.org.settings = {**before, "assumed_coefficient": format(said.normalize(), "f")}
    record(
        t.db,
        t.org_id,
        actor_user_id=created_by,
        action=ORGANIZATION_UPDATED,
        entity_type="organization",
        entity_id=t.org_id,
        before={"settings": before},
        after={"settings": t.org.settings},
    )


def _order(t: TenantSession, fx: FxService, arrival: Arrival, day: date) -> PurchaseOrder:
    taken = set(t.db.scalars(select(PurchaseOrder.po_number).where(PurchaseOrder.org_id == t.org_id)))
    number = arrival.order_number
    if number is None:
        # An order nobody numbered is called after its container.
        number, copy = arrival.container_number, 2
        while number in taken:
            number, copy = f"{arrival.container_number}-{copy}", copy + 1
    elif number in taken:
        existing = t.db.scalar(t.q(PurchaseOrder).where(PurchaseOrder.po_number == number))
        raise Conflict(
            f"Purchase order {number} already exists",
            code="PURCHASE_ORDER_EXISTS",
            existing_id=str(existing.id) if existing else None,
        )
    rate = fx.resolve(t.db, t.org.base_currency, arrival.currency, day)
    order = t.add(
        PurchaseOrder(
            po_number=number,
            currency=arrival.currency,
            order_date=day,
            fx_rate=rate.rate,
            fx_source=rate.source,
            fx_date=None if arrival.currency == t.org.base_currency else day,
        )
    )
    catalogue = products.by_sku(t.db, t.org_id, {good.label for good in arrival.goods})
    for number_, good in enumerate(arrival.goods, start=1):
        line = t.add(
            PurchaseOrderLine(
                purchase_order=order,
                line_no=number_,
                sku=good.label,
                quantity=good.quantity,
                unit_price=good.unit_price,
                unit_volume_cbm=good.unit_volume,
            )
        )
        products.fill_blanks(line, catalogue.get(good.label))
    t.db.flush()
    return order


def _sale_prices(t: TenantSession, goods: Sequence[Good]) -> None:
    catalogue = products.by_sku(t.db, t.org_id, {good.label for good in goods})
    for good in goods:
        product = catalogue.get(good.label)
        if product is None:
            product = catalogue[good.label] = t.add(Product(sku=good.label))
        if good.sale_price is not None:
            # In euros, as the screen asks for it, whatever currency the company keeps its books in.
            products.set_price(product, good.sale_price, SALE_CURRENCY, t.org.base_currency)


def _waiting(t: TenantSession, content: bytes) -> Invoice | None:
    """The same file, already dropped in the inbox and not in the costs: it is the one that is recorded.
    Refusing it as a duplicate would leave the person with an invoice they can neither attach nor send."""
    return t.db.scalar(
        t.q(Invoice)
        .join(Document, Document.id == Invoice.document_id)
        .where(
            Document.sha256 == hashlib.sha256(content).hexdigest(),
            Invoice.status.in_((InvoiceStatus.NEEDS_REVIEW, InvoiceStatus.FAILED, InvoiceStatus.REJECTED)),
        )
        .options(selectinload(Invoice.lines))
        .with_for_update(of=Invoice)
    )


def _confirmed(
    t: TenantSession,
    fx: FxService,
    store: DocumentStore,
    container: Container,
    read: ReadInvoice,
    spread: AllocationMethod,
    created_by: UUID | None,
) -> Invoice:
    assert read.file is not None
    invoice = _waiting(t, read.file) or create_invoice(
        t.db,
        store,
        t.org,
        read.file,
        filename=read.filename,
        created_by=created_by,
        default_container_id=container.id,
    )
    invoice.vendor = entry.none_if_blank(read.vendor)
    invoice.invoice_number = entry.number_or_none(read.invoice_number)
    invoice.invoice_date = read.invoice_date
    invoice.currency = read.currency or t.org.base_currency
    invoice.total_amount, invoice.subtotal_amount = read.total, read.subtotal
    invoice.extractor = "regex"
    invoice.status = InvoiceStatus.NEEDS_REVIEW
    invoice.lines.clear()  # what the inbox had proposed for it, when it came from there
    t.db.flush()
    for number, charge in enumerate(read.charges, start=1):
        invoice.lines.append(
            InvoiceLine(
                org_id=t.org_id,
                line_no=number,
                description=charge.description,
                amount=q2(charge.amount),
                currency=charge.currency,
                cost_type=charge.cost_type,
                scope=CostScope.CONTAINER,
                target_id=container.id,
                confidence=Decimal(1),  # read by a machine, then left as it is by a person
                accepted=True,
            )
        )
    t.db.flush()
    # `force`: the container is a minute old, so a charge of the same type on it can only come from another
    # invoice of this arrival, which the person has in front of them. An invoice already in the books is
    # another matter, and still refused.
    result = confirm(
        t.db,
        fx,
        t.org,
        invoice,
        created_by=created_by,
        force=True,
        method_of=partial(method_for, spread=spread),
    )
    record(
        t.db,
        t.org_id,
        actor_user_id=created_by,
        action=INVOICE_CONFIRMED,
        entity_type="invoice",
        entity_id=invoice.id,
        after={
            "invoice_number": invoice.invoice_number,
            "vendor": invoice.vendor,
            "cost_ids": [cost.id for cost in result.costs],
            "credit_ids": [],
            "total_amount": invoice.total_amount,
            "notes": [],
        },
    )
    return invoice


def _costs(
    t: TenantSession,
    fx: FxService,
    container: Container,
    read: ReadInvoice,
    spread: AllocationMethod,
    created_by: UUID | None,
) -> None:
    """The charges of an invoice whose file is not here, as costs a person entered."""
    vendor, number = entry.none_if_blank(read.vendor), entry.number_or_none(read.invoice_number)
    on_file = invoice_recorded(t.db, t.org_id, vendor, number, [(CostScope.CONTAINER, container.id)])
    if on_file:
        raise Unprocessable(
            "This invoice is already recorded",
            code="INVOICE_ALREADY_RECORDED",
            errors=[
                {"field": "invoice", "code": "INVOICE_ALREADY_RECORDED", "message": recorded_note(cost)}
                for cost in on_file
            ],
        )
    sums: dict[tuple[CostType, str], list[Charge]] = {}
    for charge in read.charges:
        sums.setdefault((charge.cost_type, charge.currency), []).append(charge)
    for (cost_type, currency), charges in sums.items():
        cost = Cost(
            org_id=t.org_id,
            scope=CostScope.CONTAINER,
            container_id=container.id,
            status=CostStatus.ACTUAL,
            cost_type=cost_type,
            amount=q2(sum((charge.amount for charge in charges), Decimal(0))),
            currency=currency,
            cost_date=read.invoice_date or today(),
            vendor=vendor,
            invoice_number=number,
            notes="; ".join(charge.description for charge in charges if charge.description) or None,
            created_by=created_by,
        )
        entry.apply_fx(t.db, fx, t.org, cost, None)
        cost.allocation_method = method_for(cost_type, spread)
        t.add(cost)
        t.db.flush()
        record(
            t.db,
            t.org_id,
            actor_user_id=created_by,
            action=COST_CREATED,
            entity_type="cost",
            entity_id=cost.id,
            after=snapshot(cost, COST_FIELDS),
        )
