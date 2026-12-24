"""The one-screen arrival: read an invoice without an account, calculate, then keep it.

The property everything rests on: the figure shown before an account exists is the figure the
application gives once the arrival is recorded, to the last decimal.
"""

from __future__ import annotations

import json
import os
import subprocess
import uuid
from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adapters.extraction import isolated
from app.api.v1 import arrivals
from app.core.ratelimit import SlidingWindow
from app.domain.invoices.ports import ExtractedLine, ExtractionFailed, FreightInvoice
from app.domain.models import (
    Cost,
    Document,
    Invoice,
    InvoiceLine,
    InvoiceStatus,
    Organization,
    PurchaseOrder,
)

ROOT = Path(__file__).resolve().parents[2]
DEMO = ROOT / "docs" / "demo"
#: What the browser tests of /essayer are answered with, in place of an API they do not have.
RECORDED = ROOT / "frontend/src/features/arrival/example-answer.json"
INVOICE = (DEMO / "fixtures" / "facture-transdemo-demo.pdf").read_bytes()
BOX = "MSCU4821990"
READ, PREVIEW = "/api/v1/public/arrivals/read", "/api/v1/public/arrivals/preview"


@pytest.fixture(autouse=True)
def _fresh_limits(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(arrivals, "_reads", SlidingWindow(60, 60))
    monkeypatch.setattr(arrivals, "_previews", SlidingWindow(600, 60))
    yield


@pytest.fixture
def stranger(client: TestClient) -> TestClient:
    """The same application, called with no organization at all."""
    client.headers.pop("X-Org-Id")
    return client


def read(client: TestClient, content: bytes = INVOICE) -> Any:
    return client.post(READ, content=content, headers={"content-type": "application/pdf"})


GOODS = [
    {"label": "Glacière 12 V 25 L", "quantity": "750", "unit_price": "14", "sale_price": "24.90"},
    {"label": "Tapis EVA", "quantity": "500", "unit_price": "20", "sale_price": "34.90"},
]
WITH_VOLUMES = [GOODS[0] | {"volume_m3": "52.3"}, GOODS[1] | {"volume_m3": "4.7"}]


def invoice_of(reading: dict[str, Any]) -> dict[str, Any]:
    return {k: reading[k] for k in ("charges", "invoice_date")}


def test_a_stranger_reads_an_invoice_and_nothing_is_kept(stranger: TestClient, db: Session) -> None:
    before = [db.scalar(select(func.count()).select_from(m)) for m in (Document, Invoice, Organization)]
    answer = read(stranger)
    assert answer.status_code == 200, answer.text
    assert answer.headers["cache-control"] == "no-store"
    reading = answer.json()
    assert reading["vendor"] == "TRANSDEMO SAS"
    assert reading["invoice_number"] == "FA-2026-0912"
    assert reading["container_numbers"] == [BOX]
    assert [(c["cost_type"], c["amount"]) for c in reading["charges"]] == [
        ("OCEAN_FREIGHT", "3915.40"),
        ("THC", "268.00"),
        ("CUSTOMS_BROKERAGE", "142.50"),
        ("DRAYAGE", "866.00"),
        ("CUSTOMS_DUTY", "1049.27"),
    ]
    assert reading["checked"] is True and reading["difference"] is None and reading["credit_note"] is False
    after = [db.scalar(select(func.count()).select_from(m)) for m in (Document, Invoice, Organization)]
    assert after == before


@pytest.mark.parametrize(
    ("content", "code"),
    [
        (b"", "UNSUPPORTED_DOCUMENT_TYPE"),
        (b"hello", "UNSUPPORTED_DOCUMENT_TYPE"),
        (b"\x89PNG\r\n\x1a\n0000", "NO_TEXT_LAYER"),
        (b"%PDF-1.7 not really", "UNREADABLE_PDF"),
    ],
)
def test_what_cannot_be_read_says_why(stranger: TestClient, content: bytes, code: str) -> None:
    answer = read(stranger, content)
    assert answer.status_code >= 400 and answer.json()["code"] == code


def test_figures_no_invoice_holds_are_an_unreadable_invoice(monkeypatch: pytest.MonkeyPatch) -> None:
    odd = FreightInvoice(currency="XXX", lines=[ExtractedLine(description="Fret", amount="12.00")])
    monkeypatch.setattr(arrivals, "read_isolated", lambda _: odd)
    with pytest.raises(ExtractionFailed) as refused:
        arrivals._read(INVOICE)
    assert refused.value.code == "UNREADABLE_PDF"


def test_a_file_over_the_limit_is_refused_on_the_way_in(stranger: TestClient) -> None:
    answer = read(stranger, b"%PDF-" + b"0" * arrivals.MAX_BYTES)
    assert answer.status_code == 413


def test_a_flood_of_readings_is_refused(stranger: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(arrivals, "_reads", SlidingWindow(1, 60))
    assert read(stranger, b"hello").status_code != 429
    refused = read(stranger, b"hello")
    assert refused.status_code == 429 and refused.json()["code"] == "RATE_LIMITED"


def test_a_reading_that_overruns_is_killed() -> None:
    with pytest.raises(ExtractionFailed) as refused:
        isolated.read_isolated(INVOICE, seconds=0.01)
    assert refused.value.code == "UNREADABLE_PDF"


def test_the_reader_gets_none_of_our_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: dict[str, Any] = {}

    def run(*args: Any, **kwargs: Any) -> Any:
        seen.update(kwargs)
        raise subprocess.TimeoutExpired("x", 1)

    monkeypatch.setenv("DATABASE_URL", "postgresql://secret")
    monkeypatch.setattr(subprocess, "run", run)
    with pytest.raises(ExtractionFailed):
        isolated.read_isolated(INVOICE)
    assert set(seen["env"]) == {"PYTHONPATH", "PYTHONDONTWRITEBYTECODE"}


def preview(client: TestClient, **body: Any) -> dict[str, Any]:
    answer = client.post(PREVIEW, json=body)
    assert answer.status_code == 200, answer.text
    return dict(answer.json())


def test_the_charges_go_by_value_until_every_volume_is_known(stranger: TestClient) -> None:
    invoices = [invoice_of(read(stranger).json())]
    by_value = preview(stranger, goods=GOODS, invoices=invoices)
    assert by_value["spread"] == "BY_VALUE"
    # By value every article carries the same coefficient; by volume, the cool boxes carry the ship.
    assert by_value["goods"][0]["coefficient"] == by_value["goods"][1]["coefficient"] == "1.3044"
    one_missing = preview(stranger, goods=[WITH_VOLUMES[0], GOODS[1]], invoices=invoices)
    assert one_missing["goods"] == by_value["goods"]
    by_volume = preview(stranger, goods=WITH_VOLUMES, invoices=invoices)
    assert by_volume["spread"] == "BY_VOLUME"
    cooler, mat = by_volume["goods"]
    assert Decimal(cooler["coefficient"]) > Decimal("1.4") > Decimal("1.2") > Decimal(mat["coefficient"])
    assert by_volume["fees"] == by_value["fees"] == "6241.17"
    assert by_volume["goods_value"] == "20500.00"


def test_the_margin_is_the_sale_price_less_the_landed_cost(stranger: TestClient) -> None:
    charges = [
        {"amount": "1000.00", "cost_type": "OCEAN_FREIGHT"},
        {"amount": "400.00", "cost_type": "IMPORT_VAT"},
    ]
    goods = [{"label": "Chaise", "quantity": "100", "unit_price": "20", "sale_price": "50"}]
    result = preview(stranger, goods=goods, invoices=[{"charges": charges}])
    (chair,) = result["goods"]
    assert (chair["unit_landed"], chair["unit_margin"], chair["margin_pct"]) == ("30.0000", "20.00", "40.0")
    assert (result["fees"], result["recoverable_vat"], result["margin"]) == ("1000.00", "400.00", "2000.00")
    # No sale price, no margin: never a guess.
    result = preview(stranger, goods=[goods[0] | {"sale_price": None}], invoices=[{"charges": charges}])
    assert result["margin"] is None and result["goods"][0]["margin_pct"] is None


def test_what_the_usual_coefficient_forgets(stranger: TestClient) -> None:
    goods = [{"label": "Chaise", "quantity": "100", "unit_price": "20", "sale_price": "50"}]
    invoices = [{"charges": [{"amount": "1000.00", "cost_type": "OCEAN_FREIGHT"}]}]
    result = preview(stranger, goods=goods, invoices=invoices, assumed_coefficient="1.12")
    # Believed at 22,40 € and sold 50 €, it costs 30 €: 7,60 € a chair, 760 € on the hundred.
    assert (result["goods"][0]["believed_margin"], result["forgotten"]) == ("27.60", "760.00")
    result = preview(stranger, goods=goods, invoices=invoices)
    assert result["goods"][0]["believed_margin"] is None and result["forgotten"] is None


def test_an_invoice_that_refunds_is_not_a_cost(stranger: TestClient) -> None:
    body = {"goods": GOODS, "invoices": [{"charges": [{"amount": "-120.00", "cost_type": "THC"}]}]}
    answer = stranger.post(PREVIEW, json=body)
    assert answer.status_code == 422 and answer.json()["code"] == "CREDIT_NOTE"


def test_goods_that_cost_nothing_leave_nothing_to_spread_on(stranger: TestClient) -> None:
    goods = [{"label": "Échantillon", "quantity": "1", "unit_price": "0"}]
    answer = stranger.post(PREVIEW, json={"goods": goods, "invoices": [{"charges": [{"amount": "10"}]}]})
    assert answer.status_code == 422 and answer.json()["code"] == "NOTHING_TO_SPREAD_ON"


def record(client: TestClient, body: dict[str, Any], *files: bytes) -> Any:
    sent = [("files", (f"facture-{n}.pdf", content, "application/pdf")) for n, content in enumerate(files)]
    return client.post("/api/v1/arrivals", data={"payload": json.dumps(body)}, files=sent or None)


def arrival(client: TestClient, goods: list[dict[str, Any]], **more: Any) -> dict[str, Any]:
    reading = read(client).json()
    keep = ("charges", "invoice_date", "vendor", "invoice_number", "currency", "total", "subtotal")
    invoice = {k: reading[k] for k in keep} | {"file": 0}
    return {"container_number": BOX, "goods": goods, "invoices": [invoice]} | more


@pytest.mark.parametrize("goods", [GOODS, WITH_VOLUMES], ids=["by value", "by volume"])
@pytest.mark.parametrize("currency", ["EUR", "USD"])
def test_the_application_gives_the_figures_the_trial_showed(
    client: TestClient, goods: list[dict[str, Any]], currency: str
) -> None:
    body = arrival(client, goods, currency=currency)
    shown = preview(client, goods=goods, currency=currency, invoices=[invoice_of(body["invoices"][0])])
    kept = record(client, body, INVOICE)
    assert kept.status_code == 201, kept.text
    report = client.get(f"/api/v1/landed-costs/containers/{kept.json()['container_id']}").json()
    assert [line["unit_landed_cost"] for line in report["lines"]] == [
        g["unit_landed"] for g in shown["goods"]
    ]
    skus = {s["sku"]: s for s in client.get("/api/v1/reports/skus").json()["skus"]}
    for good in shown["goods"]:
        assert Decimal(skus[good["label"]]["sale_price"]) == Decimal(good["sale_price"])


def test_a_known_tariff_rate_does_not_move_what_was_shown(client: TestClient) -> None:
    """The catalogue's rates would split the duty another way: the person never saw that figure."""
    for sku, rate in ((GOODS[0]["label"], "0"), (GOODS[1]["label"], "0.0956")):
        assert client.post("/api/v1/products", json={"sku": sku, "duty_rate": rate}).status_code == 201
    body = arrival(client, GOODS)
    shown = preview(client, goods=GOODS, invoices=[invoice_of(body["invoices"][0])])
    kept = record(client, body, INVOICE).json()
    report = client.get(f"/api/v1/landed-costs/containers/{kept['container_id']}").json()
    recorded = [line["unit_landed_cost"] for line in report["lines"]]
    assert recorded == [good["unit_landed"] for good in shown["goods"]]


def test_two_invoices_may_charge_the_same_thing(client: TestClient) -> None:
    body = arrival(client, GOODS)
    customs = {"vendor": "Douane SARL", "invoice_number": "D-77", "file": 1}
    body["invoices"].append(customs | {"charges": [{"amount": "80.00", "cost_type": "DRAYAGE"}]})
    second = (ROOT / "frontend/public/exemple-facture-transitaire.pdf").read_bytes()
    kept = record(client, body, INVOICE, second)
    assert kept.status_code == 201, kept.text
    report = client.get(f"/api/v1/landed-costs/containers/{kept.json()['container_id']}").json()
    assert Decimal(report["totals"]["allocated"]) == Decimal("6321.17")
    # The same invoice twice in one arrival is another matter: it would be paid for twice.
    twice = arrival(client, GOODS, container_number="TGHU7245081")
    twice["invoices"][0] |= {"invoice_number": "D-78", "file": None}
    twice["invoices"].append(dict(twice["invoices"][0]))
    assert record(client, twice).json()["code"] == "INVOICE_ALREADY_RECORDED"


def test_a_price_asked_in_euros_is_kept_in_euros(client: TestClient) -> None:
    assert client.patch("/api/v1/organization", json={"base_currency": "USD"}).is_success
    assert record(client, arrival(client, GOODS), INVOICE).status_code == 201
    sku = client.get("/api/v1/reports/skus").json()["skus"][0]
    # Books in dollars, price in euros: said as such, and no margin is made up between the two.
    assert (sku["sale_currency"], sku["margin_pct"]) == ("EUR", None)


def test_the_document_is_confirmed_and_kept(client: TestClient) -> None:
    kept = record(client, arrival(client, GOODS), INVOICE).json()
    invoice = client.get(f"/api/v1/invoices/{kept['invoice_ids'][0]}").json()
    assert (invoice["status"], invoice["invoice_number"]) == ("CONFIRMED", "FA-2026-0912")
    assert invoice["filename"] == "facture-0.pdf"
    assert client.get(f"/api/v1/invoices/{invoice['id']}/document").content == INVOICE


def test_a_recorded_invoice_does_not_call_its_vat_a_missing_line(client: TestClient) -> None:
    """The arrival keeps the total with its VAT but not the VAT: 1 000 of charges on a 1 200 invoice
    are complete, and nothing may say that 200 are missing."""
    body = arrival(client, GOODS)
    invoice = body["invoices"][0]
    charge = {
        "description": "Fret maritime",
        "amount": "1000.00",
        "currency": "EUR",
        "cost_type": "OCEAN_FREIGHT",
    }
    invoice |= {"charges": [charge], "currency": "EUR", "total": "1200.00", "subtotal": None}
    (invoice_id,) = record(client, body, INVOICE).json()["invoice_ids"]
    shown = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert (shown["total_amount"], shown["subtotal_amount"], shown["vat_amount"]) == ("1200.00", None, None)
    assert (shown["notes"], shown["adds_up"]) == ([], False)


def test_an_invoice_waiting_in_the_inbox_is_the_one_recorded(client: TestClient, db: Session) -> None:
    sent = client.post("/api/v1/invoices", files={"file": ("facture.pdf", INVOICE, "application/pdf")})
    waiting = db.get(Invoice, uuid.UUID(sent.json()["id"]))
    assert waiting is not None
    waiting.status = InvoiceStatus.NEEDS_REVIEW  # as the reading job leaves it, with its own proposal
    db.add(InvoiceLine(org_id=waiting.org_id, invoice_id=waiting.id, line_no=1, amount=1, currency="EUR"))
    db.commit()
    kept = record(client, arrival(client, GOODS), INVOICE)
    assert kept.status_code == 201, kept.text
    assert kept.json()["invoice_ids"] == [str(waiting.id)]
    invoice = client.get(f"/api/v1/invoices/{waiting.id}").json()
    assert (invoice["status"], len(invoice["lines"])) == ("CONFIRMED", 5)


def test_the_same_arrival_twice_is_refused_and_names_the_first(client: TestClient, db: Session) -> None:
    body = arrival(client, GOODS)
    first = record(client, body, INVOICE).json()
    again = record(client, body, INVOICE)
    assert again.status_code == 409 and again.json()["code"] == "CONTAINER_EXISTS"
    assert again.json()["existing_id"] == first["container_id"]


@pytest.mark.parametrize("sent", [(INVOICE,), ()], ids=["with its file", "typed"])
def test_an_invoice_already_in_the_books_leaves_nothing_behind(
    client: TestClient, db: Session, sent: tuple[bytes, ...]
) -> None:
    body = arrival(client, GOODS)
    assert record(client, body, INVOICE).status_code == 201
    before = [db.scalar(select(func.count()).select_from(m)) for m in (PurchaseOrder, Cost)]
    # The same charges under another box: one invoice would be paid for twice.
    other = body | {"container_number": "TGHU7245081"}
    if not sent:
        other["invoices"] = [body["invoices"][0] | {"file": None}]
    refused = record(client, other, *sent)
    assert refused.status_code in (409, 422)
    assert refused.json()["code"] in ("DOCUMENT_ALREADY_EXISTS", "INVOICE_ALREADY_RECORDED")
    assert [db.scalar(select(func.count()).select_from(m)) for m in (PurchaseOrder, Cost)] == before


def test_charges_typed_by_hand_need_no_document(client: TestClient) -> None:
    typed = {
        "charges": [
            {"amount": "3000", "cost_type": "OCEAN_FREIGHT", "currency": "USD"},
            {"amount": "500", "cost_type": "CUSTOMS_DUTY"},
        ]
    }
    shown = preview(client, goods=WITH_VOLUMES, invoices=[typed])
    kept = record(client, {"container_number": BOX, "goods": WITH_VOLUMES, "invoices": [typed]})
    assert kept.status_code == 201, kept.text
    assert kept.json()["invoice_ids"] == []
    written = client.get("/api/v1/audit-log", params={"action": "cost.created"}).json()["entries"]
    assert len(written) == 2
    report = client.get(f"/api/v1/landed-costs/containers/{kept.json()['container_id']}").json()
    assert [line["unit_landed_cost"] for line in report["lines"]] == [
        g["unit_landed"] for g in shown["goods"]
    ]


def test_a_missing_file_and_a_bad_payload_are_said(client: TestClient) -> None:
    body = arrival(client, GOODS)
    assert record(client, body).json()["code"] == "FILE_MISSING"
    assert record(client, body | {"container_number": "ABC"}, INVOICE).json()["code"] == "VALIDATION"


def test_recording_needs_an_account(stranger: TestClient) -> None:
    assert record(stranger, arrival(stranger, GOODS), INVOICE).status_code == 401


def test_another_organization_sees_nothing_of_it(client: TestClient) -> None:
    kept = record(client, arrival(client, GOODS), INVOICE).json()
    other = {"X-Org-Id": str(uuid.uuid4())}
    assert client.get(f"/api/v1/containers/{kept['container_id']}", headers=other).status_code == 404


def test_the_public_example_and_the_browser_tests_say_what_the_engine_answers(stranger: TestClient) -> None:
    """The example of the « Essayer » page: its PDF through the real reader, its articles through the real
    engine. After a change of either, `WRITE_ARRIVAL_EXAMPLE=1 pytest tests/test_arrivals.py`."""
    example = json.loads((ROOT / "frontend/src/features/arrival/example.json").read_text(encoding="utf-8"))
    goods = [{k: v.replace(",", ".") if k != "label" else v for k, v in g.items()} for g in example["goods"]]
    reading = read(stranger, (ROOT / "frontend/public/exemple-facture-transitaire.pdf").read_bytes()).json()
    assert reading["checked"] is True
    result = preview(
        stranger,
        goods=goods,
        invoices=[invoice_of(reading)],
        assumed_coefficient=example["coefficient"].replace(",", "."),
    )
    recorded = {"reading": reading, "preview": result}
    if os.environ.get("WRITE_ARRIVAL_EXAMPLE"):
        RECORDED.write_text(json.dumps(recorded, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    assert json.loads(RECORDED.read_text(encoding="utf-8")) == recorded, "write the example again"
