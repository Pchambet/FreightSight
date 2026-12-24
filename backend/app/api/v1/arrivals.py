"""An arrival on one screen: read the forwarder's invoice, see what each article really earns, keep it.

The first two routes answer people who have no account, and keep nothing: no file, no figure, no row.
They hold no tenant data either, so what they need is not secrecy but a bound on what a flood costs —
hence a limit on the calls, on the bytes, and a reader that runs apart (`extraction/isolated.py`).
"""

from __future__ import annotations

import asyncio
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, File, Form, Request, Response, UploadFile, status
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.adapters.extraction.isolated import read_isolated
from app.api.v1 import schemas
from app.api.v1.deps import FxDep, WriterDep
from app.core.auth import DbDep
from app.core.errors import TooManyRequests, Unprocessable
from app.core.ratelimit import SlidingWindow
from app.core.tenancy import TenantDep
from app.domain.arrivals import service
from app.domain.arrivals.preview import Charge, ChargeInvoice, Good, preview
from app.domain.documents.ports import DocumentTooLarge
from app.domain.documents.registry import get_store
from app.domain.documents.service import sniff
from app.domain.invoices.checks import arithmetic_holds
from app.domain.invoices.ports import ExtractionFailed, FreightInvoice
from app.domain.models import CostType

public_router = APIRouter(prefix="/public/arrivals", tags=["arrivals"])
router = APIRouter(prefix="/arrivals", tags=["arrivals"])

#: What the front end can send through its own host (frontend/src/lib/uploads.ts).
MAX_BYTES = 4_000_000
BASE_CURRENCY = "EUR"

#: One window for everybody: the calls come from the front end's servers, whose address says nothing
#: of the visitor. A flood closes the trial for a minute, never the application.
_reads = SlidingWindow(limit=30, seconds=60)
_previews = SlidingWindow(limit=600, seconds=60)
#: Two readings at once: the processor is shared with the customers' requests. Waited for before a thread
#: is taken: the threads are shared with them too, and forty strangers waiting would hold them all.
_reading = asyncio.Semaphore(2)
_WAIT_SECONDS = 10


async def _body(request: Request) -> bytes:
    """The file is the body itself, read as it comes: one that is too large is refused on the way in."""
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > MAX_BYTES:
            raise DocumentTooLarge(f"The file is over {MAX_BYTES // 1_000_000} MB")
    return bytes(content)


def _read(content: bytes) -> schemas.ArrivalReading:
    if sniff(content) != "application/pdf":
        raise ExtractionFailed("An image has no text to read", code="NO_TEXT_LAYER")
    try:
        return _answer(read_isolated(content))
    except ValidationError as exc:
        # An amount of fifteen digits, a currency nobody quotes: read, but not an invoice we can work on.
        raise ExtractionFailed("This invoice holds unusable figures", code="UNREADABLE_PDF") from exc


def _answer(reading: FreightInvoice) -> schemas.ArrivalReading:
    currency = reading.currency or BASE_CURRENCY
    charges = [
        schemas.ArrivalCharge(
            description=line.description[:500],
            amount=amount,
            currency=line.currency or currency,
            cost_type=line.cost_type or CostType.OTHER,
        )
        for line in reading.lines
        if (amount := line.decimal())
    ]
    holds, difference = arithmetic_holds(reading)
    checkable = reading.total is not None or reading.subtotal is not None
    return schemas.ArrivalReading(
        vendor=reading.vendor,
        invoice_number=reading.invoice_number,
        invoice_date=reading.invoice_date,
        currency=currency,
        total=Decimal(reading.total) if reading.total else None,
        subtotal=Decimal(reading.subtotal) if reading.subtotal else None,
        container_numbers=list(dict.fromkeys(number.upper() for number in reading.container_numbers)),
        charges=charges,
        checked=bool(charges) and checkable and holds,
        difference=None if holds or not checkable else difference,
        credit_note=any(note.startswith("@credit_note") for note in reading.notes)
        or bool(charges and all(charge.amount < 0 for charge in charges)),
    )


@public_router.post(
    "/read",
    response_model=schemas.ArrivalReading,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}},
        }
    },
)
async def read_invoice(request: Request, response: Response) -> schemas.ArrivalReading:
    """Read one PDF and forget it."""
    if not _reads.allow("all"):
        raise TooManyRequests("Too many invoices are being read", code="RATE_LIMITED")
    content = await _body(request)
    response.headers["Cache-Control"] = "no-store"
    try:
        await asyncio.wait_for(_reading.acquire(), _WAIT_SECONDS)
    except TimeoutError as exc:
        raise TooManyRequests("Too many invoices are being read", code="RATE_LIMITED") from exc
    try:
        return await run_in_threadpool(_read, content)
    finally:
        _reading.release()


def _good(good: schemas.ArrivalGood) -> Good:
    return Good(good.label, good.quantity, good.unit_price, good.sale_price, good.volume_m3)


def _charges(invoice: schemas.ArrivalInvoice) -> list[Charge]:
    return [Charge(c.description, c.amount, c.currency, c.cost_type) for c in invoice.charges]


@public_router.post("/preview", response_model=schemas.ArrivalPreview)
def preview_arrival(
    payload: schemas.ArrivalPreviewRequest, db: DbDep, fx: FxDep, response: Response
) -> schemas.ArrivalPreview:
    """What each article costs and earns, with these charges and nothing written: only an exchange
    rate the ECB published may be stored, as for everyone."""
    if not _previews.allow("all"):
        raise TooManyRequests("Too many calculations", code="RATE_LIMITED")

    def rate(currency: str, day: date) -> Decimal:
        return fx.resolve(db, BASE_CURRENCY, currency, day).rate

    result = preview(
        [_good(good) for good in payload.goods],
        payload.currency,
        [ChargeInvoice(_charges(invoice), invoice.invoice_date) for invoice in payload.invoices],
        rate,
        payload.assumed_coefficient,
    )
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return schemas.ArrivalPreview.model_validate(result, from_attributes=True)


@router.post("", response_model=schemas.ArrivalRecorded, status_code=status.HTTP_201_CREATED)
def record_arrival(
    t: TenantDep,
    fx: FxDep,
    p: WriterDep,
    payload: Annotated[str, Form(description="An ArrivalCreate, as JSON")],
    files: Annotated[list[UploadFile] | None, File()] = None,
) -> schemas.ArrivalRecorded:
    """Record the arrival a person just calculated: order, container, contents, charges, documents.

    `ArrivalInvoice.file` is the position of the invoice's PDF among `files`.
    """
    try:
        arrival = schemas.ArrivalCreate.model_validate_json(payload)
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from exc
    uploads = files or []
    invoices = []
    for invoice in arrival.invoices:
        if invoice.file is not None and invoice.file >= len(uploads):
            raise Unprocessable("An invoice names a file that was not sent", code="FILE_MISSING")
        upload = None if invoice.file is None else uploads[invoice.file]
        invoices.append(
            service.ReadInvoice(
                charges=_charges(invoice),
                invoice_date=invoice.invoice_date,
                vendor=invoice.vendor,
                invoice_number=invoice.invoice_number,
                currency=invoice.currency,
                total=invoice.total,
                subtotal=invoice.subtotal,
                file=None if upload is None else upload.file.read(),
                filename=None if upload is None else upload.filename,
            )
        )
    try:
        recorded = service.record_arrival(
            t,
            fx,
            get_store(t.db),
            service.Arrival(
                container_number=arrival.container_number,
                currency=arrival.currency,
                goods=[_good(good) for good in arrival.goods],
                invoices=invoices,
                order_number=arrival.order_number,
                assumed_coefficient=arrival.assumed_coefficient,
            ),
            p.user_id,
        )
    except Exception:
        t.db.rollback()
        raise
    t.db.commit()
    return schemas.ArrivalRecorded(
        container_id=recorded.container.id,
        container_number=recorded.container.container_number,
        order_id=recorded.order.id,
        invoice_ids=[invoice.id for invoice in recorded.invoices],
    )
