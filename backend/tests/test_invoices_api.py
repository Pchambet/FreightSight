"""The inbox end to end: upload, review, confirm — and the rule that nothing becomes a cost on its own."""

from __future__ import annotations

import uuid
from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from invoice_fixtures import (
    CREDIT_NOTE_MINUS_GLUED,
    FRENCH_ONE_CONTAINER,
    FRENCH_TWO_CONTAINERS,
    FRENCH_WITH_DISCOUNT,
    USD_INVOICE,
)
from pdfs import make_pdf, make_pdf_without_text
from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.core.tenancy import set_current_org
from app.domain.models import Cost, Document, Invoice, InvoiceLine, InvoiceStatus, Organization
from app.jobs import handlers


@pytest.fixture
def org(client: TestClient, db: Session, org_id: uuid.UUID) -> Organization:
    assert client.get("/api/v1/organization").status_code == 200
    organization = db.get(Organization, org_id)
    assert organization is not None
    return organization


def upload(client: TestClient, content: bytes, filename: str = "facture.pdf"):  # type: ignore[no-untyped-def]
    return client.post(
        "/api/v1/invoices",
        files={"file": (filename, content, "application/pdf")},
    )


def seed_container(client: TestClient, number: str = "MSCU4821990") -> str:
    res = client.post("/api/v1/containers", json={"container_number": number})
    assert res.status_code == 201, res.text
    return str(res.json()["id"])


def run_extraction(db: Session, org: Organization, invoice_id: str) -> str:
    """What the worker does, called directly."""
    return handlers.extract_invoice(db, org.id, uuid.UUID(invoice_id))


# ---------------------------------------------------------------------------- upload


def test_an_upload_answers_immediately_and_queues_the_reading(
    client: TestClient, db: Session, org: Organization
) -> None:
    res = upload(client, make_pdf(FRENCH_ONE_CONTAINER))
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "UPLOADED"
    assert body["lines"] == []
    assert body["document_url"] == f"/api/v1/invoices/{body['id']}/document"

    queued = db.execute(
        text("SELECT task_name, args FROM procrastinate_jobs WHERE task_name = 'invoices.extract'")
    ).all()
    assert len(queued) == 1
    assert queued[0].args["invoice_id"] == body["id"]


def test_a_file_that_is_not_a_document_is_refused(client: TestClient, org: Organization) -> None:
    res = upload(client, b"MZ\x90\x00 windows binary", "facture.pdf")
    assert res.status_code == 415
    assert res.json()["code"] == "UNSUPPORTED_DOCUMENT_TYPE"


def test_the_same_file_twice_is_refused_with_the_first_one(client: TestClient, org: Organization) -> None:
    content = make_pdf(FRENCH_ONE_CONTAINER)
    first = upload(client, content)
    assert first.status_code == 201
    second = upload(client, content, "facture-copie.pdf")
    assert second.status_code == 409
    assert second.json()["document_id"] == first.json()["document_id"]


def test_the_document_comes_back_through_the_api(client: TestClient, org: Organization) -> None:
    content = make_pdf(FRENCH_ONE_CONTAINER)
    invoice_id = upload(client, content).json()["id"]
    res = client.get(f"/api/v1/invoices/{invoice_id}/document")
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content == content


# ---------------------------------------------------------------------------- reading


def test_a_read_invoice_waits_for_a_person(client: TestClient, db: Session, org: Organization) -> None:
    seed_container(client)
    invoice_id = upload(client, make_pdf(FRENCH_ONE_CONTAINER)).json()["id"]

    assert run_extraction(db, org, invoice_id) == "NEEDS_REVIEW"

    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert body["status"] == "NEEDS_REVIEW"
    assert body["vendor"] == "TRANSDEMO SAS"
    assert body["invoice_number"] == "FA-2026-0912"
    assert body["total_amount"] == "4596.00"
    # the three figures the document prints, kept apart: the HT is the one it states, not 4596 - 766
    assert body["subtotal_amount"] == "3830.00"
    assert body["vat_amount"] == "766.00"
    assert body["extractor"] == "regex"
    # « regex » and 0.60 are ours; what the screen shows a finance director is the pair beside them
    assert body["extractor_kind"] == "RULES"
    assert body["confidence_band"] == "MEDIUM"
    assert {line["confidence_band"] for line in body["lines"]} == {"MEDIUM"}
    assert len(body["lines"]) == 4
    # nothing is accepted, so nothing can become a cost yet
    assert all(line["accepted"] is False for line in body["lines"])


def test_an_invoice_that_states_no_pre_tax_total_says_so(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Null is not zero. An invoice that prints only a grand total leaves the HT empty rather than
    inventing one, which is what lets the screen show a figure only when the document stated it."""
    seed_container(client)
    invoice_id = upload(client, make_pdf(USD_INVOICE)).json()["id"]
    assert run_extraction(db, org, invoice_id) == "NEEDS_REVIEW"

    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert body["total_amount"] == "4510.00"
    assert body["subtotal_amount"] is None
    assert body["vat_amount"] is None


def test_an_unreadable_scan_fails_with_its_reason(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id = upload(client, make_pdf_without_text(), "scan.pdf").json()["id"]
    assert run_extraction(db, org, invoice_id) == "FAILED"
    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert body["status"] == "FAILED"
    assert "no text layer" in body["error"].lower()
    assert body["lines"] == []


def test_a_retry_reads_the_document_again(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id = upload(client, make_pdf_without_text(), "scan.pdf").json()["id"]
    run_extraction(db, org, invoice_id)

    res = client.post(f"/api/v1/invoices/{invoice_id}/retry")
    assert res.status_code == 200
    assert res.json()["status"] == "UPLOADED"
    assert res.json()["error"] is None
    # The queueing lock is per invoice, so a retry while a reading is still queued adds nothing:
    # one pending job per invoice is exactly what we want.
    queued = db.execute(
        text("SELECT count(*) FROM procrastinate_jobs WHERE task_name = 'invoices.extract'")
    ).scalar()
    assert queued == 1


# ---------------------------------------------------------------------------- reviewing and confirming


def review(client: TestClient, db: Session, org: Organization) -> tuple[str, list[dict]]:  # type: ignore[type-arg]
    container_id = seed_container(client)
    invoice_id = upload(client, make_pdf(FRENCH_ONE_CONTAINER)).json()["id"]
    run_extraction(db, org, invoice_id)
    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert {line["target_id"] for line in body["lines"]} == {container_id}
    return invoice_id, body["lines"]


def test_confirming_nothing_is_refused(client: TestClient, db: Session, org: Organization) -> None:
    """The rule: costs come from acceptances, and there are none."""
    invoice_id, _ = review(client, db, org)
    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "NO_ACCEPTED_LINES"
    assert list(db.scalars(select(Cost))) == []


def test_accepted_lines_become_costs_in_one_go(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id, lines = review(client, db, org)
    for line in lines[:2]:
        res = client.patch(f"/api/v1/invoices/{invoice_id}/lines/{line['id']}", json={"accepted": True})
        assert res.status_code == 200

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["costs_created"] == 2
    assert body["invoice"]["status"] == "CONFIRMED"

    costs = client.get("/api/v1/costs").json()
    assert len(costs) == 2
    assert {c["cost_type"] for c in costs} == {"OCEAN_FREIGHT", "THC"}
    assert all(c["invoice_number"] == "FA-2026-0912" for c in costs)
    assert all(c["cost_date"] == "2026-03-12" for c in costs)  # the invoice's own date
    # the accepted lines now point at their costs
    after = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert sum(1 for line in after["lines"] if line["cost_id"]) == 2


def test_a_correction_is_what_gets_written(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id, lines = review(client, db, org)
    line = lines[0]
    res = client.patch(
        f"/api/v1/invoices/{invoice_id}/lines/{line['id']}",
        json={"amount": "2950.00", "cost_type": "AIR_FREIGHT", "accepted": True},
    )
    assert res.status_code == 200
    client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    (cost,) = client.get("/api/v1/costs").json()
    assert cost["amount"] == "2950.00"
    assert cost["cost_type"] == "AIR_FREIGHT"


def test_one_bad_line_leaves_no_cost_at_all(client: TestClient, db: Session, org: Organization) -> None:
    """All of them or none: a target that is not ours stops the whole confirmation."""
    invoice_id, lines = review(client, db, org)
    for line in lines[:2]:
        client.patch(f"/api/v1/invoices/{invoice_id}/lines/{line['id']}", json={"accepted": True})
    stranger = lines[2]
    client.patch(
        f"/api/v1/invoices/{invoice_id}/lines/{stranger['id']}",
        json={"accepted": True, "target_id": str(uuid.uuid4())},
    )

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "UNKNOWN_TARGET"
    assert client.get("/api/v1/costs").json() == []
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["status"] == "NEEDS_REVIEW"


def test_an_accepted_line_without_a_target_is_named(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id = upload(client, make_pdf(FRENCH_TWO_CONTAINERS)).json()["id"]
    run_extraction(db, org, invoice_id)  # no container exists, so no line has a target
    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert body["lines"], body
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{body['lines'][0]['id']}", json={"accepted": True})
    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "LINE_INCOMPLETE"
    assert res.json()["errors"][0]["field"] == "line 1"


def test_a_confirmed_invoice_is_history(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id, lines = review(client, db, org)
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"accepted": True})
    client.post(f"/api/v1/invoices/{invoice_id}/confirm")

    assert client.post(f"/api/v1/invoices/{invoice_id}/confirm").status_code == 422
    assert (
        client.patch(
            f"/api/v1/invoices/{invoice_id}/lines/{lines[1]['id']}", json={"accepted": True}
        ).status_code
        == 404
    )
    assert client.post(f"/api/v1/invoices/{invoice_id}/reject").status_code == 404
    assert (
        client.post(
            f"/api/v1/invoices/{invoice_id}/lines", json={"amount": "50.00", "description": "Frais"}
        ).status_code
        == 404
    )
    batch = client.patch(
        f"/api/v1/invoices/{invoice_id}/lines", json={"lines": [{"id": lines[1]["id"], "accepted": True}]}
    )
    assert batch.status_code == 404


# ---------------------------------------------------------------------------- several lines at once


def test_every_line_kept_in_one_call_is_kept(client: TestClient, db: Session, org: Organization) -> None:
    """« Keep the 4 lines » keeps 4 lines: one call, one lock on the invoice, one transaction."""
    invoice_id, lines = review(client, db, org)
    other = seed_container(client, "TGHU1234567")
    res = client.patch(
        f"/api/v1/invoices/{invoice_id}/lines",
        json={"lines": [{"id": line["id"], "accepted": True, "target_id": other} for line in lines]},
    )
    assert res.status_code == 200, res.text
    assert [(ln["accepted"], ln["target_id"]) for ln in res.json()["lines"]] == [(True, other)] * len(lines)
    after = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert all(ln["accepted"] and ln["target_id"] == other for ln in after["lines"])


def test_one_line_that_is_not_on_the_invoice_refuses_the_whole_batch(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    stranger, repeated = str(uuid.uuid4()), lines[1]["id"]
    decisions = [{"id": line["id"], "accepted": True} for line in lines] + [
        {"id": stranger, "accepted": True},
        {"id": repeated, "accepted": False},
    ]
    res = client.patch(f"/api/v1/invoices/{invoice_id}/lines", json={"lines": decisions})
    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "INVOICE_LINES_REFUSED"
    assert [(e["field"], e["code"]) for e in body["errors"]] == [
        (stranger, "INVOICE_LINE_NOT_FOUND"),
        (repeated, "INVOICE_LINE_REPEATED"),
    ]
    # nothing was applied, not even the lines that were fine
    after = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert not any(ln["accepted"] for ln in after["lines"])


@pytest.fixture
def committed_invoice(engine: Engine) -> Iterator[tuple[uuid.UUID, uuid.UUID, list[uuid.UUID]]]:
    """An invoice another connection can see, and so lock: the per-test transaction hides its rows from
    every other connection. Requested before `client`, it is cleaned up after that transaction ends."""
    org_id = uuid.uuid4()
    with Session(engine) as s:
        s.add(Organization(id=org_id, name="Busy invoice", base_currency="EUR"))
        s.flush()
        doc = Document(
            org_id=org_id,
            storage="postgres",
            storage_key=f"busy/{org_id}",
            content_type="application/pdf",
            size_bytes=1,
            sha256=org_id.hex,
        )
        s.add(doc)
        s.flush()
        invoice = Invoice(org_id=org_id, document_id=doc.id, status=InvoiceStatus.NEEDS_REVIEW)
        s.add(invoice)
        s.flush()
        lines = [
            InvoiceLine(
                org_id=org_id, invoice_id=invoice.id, line_no=n, amount=Decimal("10.00"), currency="EUR"
            )
            for n in (1, 2)
        ]
        s.add_all(lines)
        s.commit()
        ids = (org_id, invoice.id, [ln.id for ln in lines])
    yield ids
    with engine.begin() as conn:
        for table in ("invoice_lines", "invoices", "documents"):
            conn.execute(text(f"DELETE FROM {table} WHERE org_id = :o"), {"o": org_id})
        conn.execute(text("DELETE FROM organizations WHERE id = :o"), {"o": org_id})


def test_a_batch_on_an_invoice_held_elsewhere_is_refused_at_once(
    committed_invoice: tuple[uuid.UUID, uuid.UUID, list[uuid.UUID]], client: TestClient, engine: Engine
) -> None:
    """The reading job, or another tab, holds the invoice: the batch is not kept waiting and changes
    nothing — then goes through once the row is free."""
    org_id, invoice_id, line_ids = committed_invoice
    headers = {"X-Org-Id": str(org_id)}
    decisions = {"lines": [{"id": str(i), "accepted": True} for i in line_ids]}
    with engine.connect() as other:
        other.execute(text("SELECT id FROM invoices WHERE id = :i FOR UPDATE"), {"i": invoice_id})
        busy = client.patch(f"/api/v1/invoices/{invoice_id}/lines", json=decisions, headers=headers)
        other.rollback()
    assert (busy.status_code, busy.json()["code"]) == (409, "INVOICE_BUSY")
    assert not any(
        ln["accepted"] for ln in client.get(f"/api/v1/invoices/{invoice_id}", headers=headers).json()["lines"]
    )

    res = client.patch(f"/api/v1/invoices/{invoice_id}/lines", json=decisions, headers=headers)
    assert res.status_code == 200, res.text
    assert all(ln["accepted"] for ln in res.json()["lines"])


# ---------------------------------------------------------------------------- adding what was missed


def test_the_reviewer_can_add_the_line_the_arithmetic_says_is_missing(
    client: TestClient, db: Session, org: Organization
) -> None:
    """« Il manque 220 € » is only worth printing if the screen it prints on can answer it."""
    invoice_id, lines = review(client, db, org)
    container_id = lines[0]["target_id"]

    res = client.post(
        f"/api/v1/invoices/{invoice_id}/lines",
        json={
            "description": "Frais de B/L",
            "amount": "65.00",
            "cost_type": "BL_FEE",
            "scope": "CONTAINER",
            "target_id": container_id,
        },
    )
    assert res.status_code == 201, res.text
    added = res.json()["lines"][-1]
    assert added["line_no"] == len(lines) + 1
    assert added["accepted"] is False  # nothing becomes a cost because it was typed
    assert Decimal(added["confidence"]) == 0
    assert added["confidence_band"] == "LOW"
    assert added["notes"] == "@added_by_human"
    assert added["currency"] == "EUR"  # the invoice's own

    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{added['id']}", json={"accepted": True})
    confirmed = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert confirmed.status_code == 200, confirmed.text
    (cost,) = client.get("/api/v1/costs").json()
    assert (cost["cost_type"], cost["amount"]) == ("BL_FEE", "65.00")


def test_a_line_added_by_hand_still_needs_a_target(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, _ = review(client, db, org)
    added = client.post(
        f"/api/v1/invoices/{invoice_id}/lines",
        json={"description": "Frais divers", "amount": "1200.00"},
    ).json()["lines"][-1]
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{added['id']}", json={"accepted": True})
    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "LINE_INCOMPLETE"


def test_a_batch_keeps_and_adds_lines_together(client: TestClient, db: Session, org: Organization) -> None:
    """« Enregistrer » sends the corrections and the charge the reading missed in one call."""
    invoice_id, lines = review(client, db, org)
    typed = {
        "description": "Frais de B/L",
        "amount": "65.00",
        "cost_type": "BL_FEE",
        "scope": "CONTAINER",
        "target_id": lines[0]["target_id"],
        "accepted": True,
    }
    url = f"/api/v1/invoices/{invoice_id}/lines"
    assert client.patch(url, json={"lines": [], "added": []}).status_code == 422

    # All or nothing: a line that is not on the invoice takes the typed one down with it.
    refused = client.patch(url, json={"lines": [{"id": str(uuid.uuid4())}], "added": [typed]})
    assert refused.json()["code"] == "INVOICE_LINES_REFUSED"
    assert len(client.get(f"/api/v1/invoices/{invoice_id}").json()["lines"]) == len(lines)

    res = client.patch(url, json={"lines": [{"id": lines[0]["id"], "accepted": True}], "added": [typed]})
    assert res.status_code == 200, res.text
    after = res.json()["lines"]
    assert [ln["accepted"] for ln in after] == [True, *[False] * (len(lines) - 1), True]
    assert (after[-1]["line_no"], after[-1]["amount"]) == (len(lines) + 1, "65.00")


def test_the_charges_of_a_scan_are_typed_and_land_on_the_container_that_exists(
    client: TestClient, db: Session, org: Organization
) -> None:
    """A scan has nothing to read: its charges are typed beside it. The document stays with them, the
    invoice ends confirmed, and the history says who took over from the reader."""
    container_id = seed_container(client)
    invoice_id = upload(client, make_pdf_without_text(), "scan.pdf").json()["id"]
    assert run_extraction(db, org, invoice_id) == "FAILED"
    before = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert (before["failure"], before["lines"]) == ("NO_TEXT_LAYER", [])

    # The paper's own header first: its date is the cost's, and its number what a second copy is refused on.
    header = {"vendor": "Transports de l'Estran", "invoice_number": "F-14", "invoice_date": "2026-03-12"}
    assert client.patch(f"/api/v1/invoices/{invoice_id}", json=header).status_code == 200
    on_it = {"scope": "CONTAINER", "target_id": container_id, "accepted": True}
    typed = client.patch(
        f"/api/v1/invoices/{invoice_id}/lines",
        json={
            "added": [
                {"amount": "425.00", "cost_type": "DRAYAGE", **on_it},
                {"amount": "60.00", "cost_type": "WAREHOUSING", **on_it},
            ]
        },
    )
    assert typed.status_code == 200, typed.text
    assert (typed.json()["status"], typed.json()["failure"]) == ("NEEDS_REVIEW", None)
    assert client.get("/api/v1/costs").json() == []  # typed is not yet a cost

    confirmed = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["invoice"]["status"] == "CONFIRMED"
    assert [c["id"] for c in confirmed.json()["containers"]] == [container_id]
    costs = client.get("/api/v1/costs").json()
    assert {c["cost_type"]: c["amount"] for c in costs} == {"DRAYAGE": "425.00", "WAREHOUSING": "60.00"}
    assert {(c["cost_date"], c["vendor"], c["invoice_number"]) for c in costs} == {
        ("2026-03-12", "Transports de l'Estran", "F-14")
    }
    assert client.get(f"/api/v1/invoices/{invoice_id}/document").status_code == 200

    entries = client.get("/api/v1/audit-log", params={"action": "invoice.typed"}).json()["entries"]
    assert (entries[0]["before"], entries[0]["after"]) == ({"status": "FAILED"}, {"status": "NEEDS_REVIEW"})
    assert client.get("/api/v1/audit-log", params={"action": "invoice.confirmed"}).json()["entries"]


def test_the_total_is_found_only_when_the_lines_reach_it(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["adds_up"] is True
    url = f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}"
    assert client.patch(url, json={"accepted": True}).json()["adds_up"] is True  # what is kept is another sum
    assert client.patch(url, json={"currency": "USD"}).json()["adds_up"] is False
    cent_more = {"currency": "EUR", "amount": str(Decimal(lines[0]["amount"]) + Decimal("0.01"))}
    assert client.patch(url, json=cent_more).json()["adds_up"] is False


def test_what_is_missing_from_the_total_is_counted_on_the_lines_as_they_stand(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    first, printed = lines[0], Decimal(lines[0]["amount"])
    url = f"/api/v1/invoices/{invoice_id}"

    def gap(amount: Decimal) -> list[str]:
        body = client.patch(f"{url}/lines/{first['id']}", json={"amount": str(amount)}).json()
        return [note for note in body["notes"] if note.startswith("@arithmetic_mismatch")]

    assert gap(printed - 100) == ["@arithmetic_mismatch|100.00|less_than"]
    typed = {"amount": "60.00", "cost_type": "OTHER"}
    body = client.post(f"{url}/lines", json=typed).json()
    assert "@arithmetic_mismatch|40.00|less_than" in body["notes"]
    assert gap(printed + 1) == ["@arithmetic_mismatch|61.00|more_than"]
    assert gap(printed - 60) == []


def test_the_total_is_found_from_the_total_less_its_vat(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, _ = review(client, db, org)
    invoice = db.get(Invoice, uuid.UUID(invoice_id))
    assert invoice is not None
    invoice.subtotal_amount = None
    db.commit()
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["adds_up"] is True
    # Without its VAT, a total that differs from the lines says nothing of what is missing…
    invoice.vat_amount = None
    db.commit()
    unknown = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert (unknown["adds_up"], unknown["notes"]) == (False, [])
    # …and one they reach to the cent is found all the same.
    invoice.total_amount = Decimal("3830.00")
    db.commit()
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["adds_up"] is True


# ---------------------------------------------------------------------------- refunds


def test_a_discount_is_no_refund_before_anyone_has_decided(
    client: TestClient, db: Session, org: Organization
) -> None:
    """The screen proposes the whole invoice: a discount printed beside its charge lowers that charge,
    and asking which cost on file it reduces would be asking about nothing."""
    seed_container(client)
    invoice_id = upload(client, make_pdf(FRENCH_WITH_DISCOUNT)).json()["id"]
    run_extraction(db, org, invoice_id)
    _, discount = client.get(f"/api/v1/invoices/{invoice_id}").json()["lines"]
    url = f"/api/v1/invoices/{invoice_id}/lines/{discount['id']}"
    typed = client.patch(url, json={"cost_type": "OCEAN_FREIGHT"}).json()
    assert [(ln["accepted"], ln["refund"]) for ln in typed["lines"]] == [(False, False), (False, False)]
    # Kept without its charge, it is one: it can only lower a cost already on file.
    alone = client.patch(url, json={"accepted": True}).json()
    assert alone["lines"][1]["refund"] is True


def credit_note(client: TestClient, db: Session, org: Organization) -> tuple[str, list[dict]]:  # type: ignore[type-arg]
    seed_container(client)
    invoice_id = upload(client, make_pdf(CREDIT_NOTE_MINUS_GLUED), "avoir.pdf").json()["id"]
    run_extraction(db, org, invoice_id)
    return invoice_id, client.get(f"/api/v1/invoices/{invoice_id}").json()["lines"]


def test_a_credit_note_is_shown_as_one_and_never_becomes_a_charge(
    client: TestClient, db: Session, org: Organization
) -> None:
    """An « AVOIR » of 2 450 € used to be indistinguishable from a bill: positive lines, arithmetic
    holding, confidence untouched. Confirmed, it put a 2 450 € charge where a 2 450 € refund was —
    an error of 4 900 € on the container, and in the customer's stock valuation at the next push.
    It now reduces the invoiced cost it corrects (`test_cost_credits.py`); with none, it is refused."""
    invoice_id, lines = credit_note(client, db, org)
    body = client.get(f"/api/v1/invoices/{invoice_id}").json()
    assert body["total_amount"] == "-2940.00"
    assert [line["amount"] for line in lines] == ["-2450.00"]
    assert any(note.startswith("@credit_note|") for note in body["notes"])
    assert body["confidence_band"] in ("LOW", "MEDIUM")

    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"accepted": True})
    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "CREDIT_WITHOUT_COST"
    assert client.get("/api/v1/costs").json() == []


def test_a_negative_line_never_becomes_a_negative_cost(
    client: TestClient, db: Session, org: Organization
) -> None:
    """The database refuses a negative cost. A discount with no charge beside it reduces the invoiced
    cost on file — and with none on file, the refusal arrives before the database's, by name."""
    from app.domain.models import Invoice, InvoiceLine

    invoice_id, lines = review(client, db, org)
    invoice = db.get(Invoice, uuid.UUID(invoice_id))
    assert invoice is not None
    invoice.raw = {"reading": {}, "notes": []}  # not read as a credit note: one discount line
    line = db.get(InvoiceLine, uuid.UUID(lines[0]["id"]))
    assert line is not None
    line.amount, line.accepted = Decimal("-150.00"), True
    db.commit()

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "CREDIT_WITHOUT_COST"
    assert res.json()["params"]["line"] == "1"
    assert client.get("/api/v1/costs").json() == []


def test_rejecting_creates_nothing(client: TestClient, db: Session, org: Organization) -> None:
    invoice_id, lines = review(client, db, org)
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"accepted": True})
    res = client.post(f"/api/v1/invoices/{invoice_id}/reject")
    assert res.status_code == 200
    assert res.json()["status"] == "REJECTED"
    assert client.get("/api/v1/costs").json() == []
    assert client.post(f"/api/v1/invoices/{invoice_id}/confirm").status_code == 422


def test_a_rejected_invoice_can_be_reopened_for_review(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    client.post(f"/api/v1/invoices/{invoice_id}/reject")
    reopened = client.post(f"/api/v1/invoices/{invoice_id}/reopen")
    assert reopened.status_code == 200
    assert reopened.json()["status"] == "NEEDS_REVIEW"
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[1]['id']}", json={"accepted": True})
    confirmed = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert confirmed.status_code == 200
    assert confirmed.json()["costs_created"] == 1


def test_the_list_can_be_filtered_by_status(client: TestClient, db: Session, org: Organization) -> None:
    seed_container(client)
    first = upload(client, make_pdf(FRENCH_ONE_CONTAINER)).json()["id"]
    upload(client, make_pdf(FRENCH_TWO_CONTAINERS), "autre.pdf")
    run_extraction(db, org, first)

    everything = client.get("/api/v1/invoices").json()
    assert len(everything) == 2
    needing = client.get("/api/v1/invoices", params={"invoice_status": "NEEDS_REVIEW"}).json()
    assert [i["id"] for i in needing] == [first]


def test_invoices_are_invisible_to_another_organization(
    client: TestClient, db: Session, org: Organization
) -> None:
    review(client, db, org)
    db.execute(text("SET ROLE freightsight_app"))
    try:
        set_current_org(db, org.id)
        assert len(list(db.scalars(select(Invoice)))) == 1
        assert len(list(db.scalars(select(Document)))) == 1
        set_current_org(db, uuid.uuid4())
        assert list(db.scalars(select(Invoice))) == []
        assert list(db.scalars(select(Document))) == []
    finally:
        db.execute(text("RESET ROLE"))
        set_current_org(db, org.id)


def test_the_fx_rate_is_the_one_of_the_invoice_date(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    client.patch(
        f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}",
        json={"accepted": True, "currency": "USD"},
    )
    client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    (cost,) = client.get("/api/v1/costs").json()
    assert cost["currency"] == "USD"
    assert cost["fx_date"] == "2026-03-12"
    assert Decimal(cost["amount_base"]) == Decimal(cost["amount"]) * Decimal(cost["fx_rate"])


# ---------------------------------------------------------------------------- the duplicate check


def manual_cost(client: TestClient, container_id: str, *, cost_type: str, amount: str) -> str:
    res = client.post(
        "/api/v1/costs",
        json={
            "scope": "CONTAINER",
            "target_id": container_id,
            "cost_type": cost_type,
            "amount": amount,
            "currency": "EUR",
            "cost_date": "2026-03-10",
            "status": "ACTUAL",
        },
    )
    assert res.status_code == 201, res.text
    return str(res.json()["id"])


def test_a_cost_keyed_in_since_the_reading_stops_the_confirmation(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Monday the logistics manager keys in the freight to close the month; the invoice was read on
    Friday, when there was nothing to warn about. Tuesday's confirmation used to put 3 000 € of
    freight on the container twice, because the duplicate check only ever ran at extraction time."""
    invoice_id, lines = review(client, db, org)
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    assert "@duplicate_cost" not in (freight["notes"] or "")  # nothing existed when it was read
    manual_cost(client, freight["target_id"], cost_type="OCEAN_FREIGHT", amount="3000.00")
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{freight['id']}", json={"accepted": True})

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 422
    assert res.json()["code"] == "DUPLICATE_COST"
    assert res.json()["errors"][0]["message"].startswith("@duplicate_cost|OCEAN_FREIGHT|")
    assert len(client.get("/api/v1/costs").json()) == 1  # only the one keyed in by hand
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["status"] == "NEEDS_REVIEW"

    forced = client.post(f"/api/v1/invoices/{invoice_id}/confirm", json={"force": True})
    assert forced.status_code == 200, forced.text
    assert forced.json()["costs_created"] == 1
    assert forced.json()["notes"][0].startswith("@forced_duplicate|1|OCEAN_FREIGHT|")


def test_what_is_already_billed_is_looked_for_each_time_the_invoice_is_shown(
    client: TestClient, db: Session, org: Organization
) -> None:
    """The screen leaves out a line already billed: a cost keyed in or deleted since the reading, or a
    type a person has corrected, must change the answer."""
    invoice_id, lines = review(client, db, org)
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    url = f"/api/v1/invoices/{invoice_id}"

    def billed() -> set[str]:
        found = client.get(url).json()["lines"]
        return {ln["id"] for ln in found if "@duplicate_cost|" in (ln["notes"] or "")}

    assert billed() == set()
    cost_id = manual_cost(client, freight["target_id"], cost_type="OCEAN_FREIGHT", amount="3000.00")
    assert billed() == {freight["id"]}
    client.patch(f"{url}/lines/{freight['id']}", json={"cost_type": "INSURANCE"})
    assert billed() == set()
    client.patch(f"{url}/lines/{freight['id']}", json={"cost_type": "OCEAN_FREIGHT"})
    assert billed() == {freight["id"]}
    assert client.delete(f"/api/v1/costs/{cost_id}").status_code == 204
    assert billed() == set()


def test_a_line_left_out_creates_nothing_and_keeps_its_reason(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    manual_cost(client, freight["target_id"], cost_type="OCEAN_FREIGHT", amount="3000.00")
    decisions = [{"id": ln["id"], "accepted": ln["id"] != freight["id"]} for ln in lines]
    client.patch(f"/api/v1/invoices/{invoice_id}/lines", json={"lines": decisions})

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 200, res.text  # no force: what repeats a cost was left out
    left = next(ln for ln in res.json()["invoice"]["lines"] if ln["id"] == freight["id"])
    assert (left["accepted"], left["cost_id"]) == (False, None)
    assert "@duplicate_cost|OCEAN_FREIGHT|" in left["notes"]
    assert len(client.get("/api/v1/costs").json()) == len(lines)  # the one keyed in, and all but one line


def test_a_line_kept_before_it_was_billed_elsewhere_was_not_kept_twice(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Kept on Friday, billed by another invoice on Monday: « yes » to the line is not « yes, twice »."""
    invoice_id, lines = review(client, db, org)
    url = f"/api/v1/invoices/{invoice_id}/lines"
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    other = next(line for line in lines if line["cost_type"] == "THC")

    def billed_since(body: dict[str, Any]) -> set[str]:
        return {ln["id"] for ln in body["lines"] if ln["billed_since"]}

    kept = {"lines": [{"id": ln["id"], "accepted": True} for ln in lines]}
    assert billed_since(client.patch(url, json=kept).json()) == set()
    manual_cost(client, freight["target_id"], cost_type="OCEAN_FREIGHT", amount="3000.00")
    assert billed_since(client.get(f"/api/v1/invoices/{invoice_id}").json()) == {freight["id"]}
    # A word on another line says nothing of this one, whatever it changes there…
    about_other = {"lines": [{"id": other["id"], "cost_type": "OCEAN_FREIGHT"}]}
    assert billed_since(client.patch(url, json=about_other).json()) == {freight["id"], other["id"]}
    # …and keeping it again, in front of the cost it repeats, is the choice itself.
    again = {"lines": [{"id": freight["id"], "accepted": True}]}
    assert billed_since(client.patch(url, json=again).json()) == {other["id"]}


def test_what_was_left_out_does_not_come_back_with_the_last_line_kept(
    client: TestClient, db: Session, org: Organization
) -> None:
    """All but the freight left out, then the freight refused as already billed and taken out too: no
    line is accepted, exactly as before anyone looked — but somebody has, and the screen must know."""
    invoice_id, lines = review(client, db, org)
    url = f"/api/v1/invoices/{invoice_id}"
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    assert client.get(url).json()["decided"] is False
    # Naming a type is not choosing which lines to keep.
    typed = client.patch(
        f"{url}/lines", json={"lines": [{"id": freight["id"], "cost_type": "OCEAN_FREIGHT"}]}
    )
    assert typed.json()["decided"] is False

    kept = [{"id": ln["id"], "accepted": ln["id"] == freight["id"]} for ln in lines]
    assert client.patch(f"{url}/lines", json={"lines": kept}).json()["decided"] is True
    manual_cost(client, freight["target_id"], cost_type="OCEAN_FREIGHT", amount="3000.00")
    assert client.post(f"{url}/confirm").json()["code"] == "DUPLICATE_COST"
    client.patch(f"{url}/lines", json={"lines": [{"id": freight["id"], "accepted": False}]})

    after = client.get(url).json()  # a reload
    assert not any(ln["accepted"] for ln in after["lines"])
    assert after["decided"] is True

    # A new reading brings new lines, which nobody has looked at.
    client.post(f"{url}/retry")
    assert run_extraction(db, org, invoice_id) == "NEEDS_REVIEW"
    assert client.get(url).json()["decided"] is False


# ---------------------------------------------------------------------------- undoing a confirmation


def test_a_confirmation_can_be_taken_back_while_nothing_has_left_for_the_erp(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Nine lines are plain, the tenth waits for the forwarder's answer. Confirming the nine used to
    freeze the invoice for good: the correction had to be keyed in as a cost of its own, unlinked,
    and flagged as a duplicate on the next invoice."""
    invoice_id, lines = review(client, db, org)
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"accepted": True})
    confirmed = client.post(f"/api/v1/invoices/{invoice_id}/confirm").json()
    assert confirmed["costs_created"] == 1

    reopened = client.post(f"/api/v1/invoices/{invoice_id}/reopen")
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["status"] == "NEEDS_REVIEW"
    assert client.get("/api/v1/costs").json() == []  # what it wrote, it took back
    assert all(line["cost_id"] is None for line in reopened.json()["lines"])

    entries = client.get("/api/v1/audit-log", params={"action": "invoice.reopened"}).json()["entries"]
    assert entries[0]["after"]["costs_deleted"] == confirmed["cost_ids"]

    # and the correction is made on the invoice it came from
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"amount": "2950.00"})
    again = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert again.status_code == 200, again.text
    (cost,) = client.get("/api/v1/costs").json()
    assert cost["amount"] == "2950.00"


def test_a_confirmation_already_in_the_customers_erp_is_not_ours_to_undo(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Once a cost has been written into a landed cost over there, deleting it here would leave
    their stock valuation carrying a figure nothing on our side remembers."""
    from app.domain.models import Container, ErpConnection, ErpKind, ErpPush

    invoice_id, lines = review(client, db, org)
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{lines[0]['id']}", json={"accepted": True})
    confirmed = client.post(f"/api/v1/invoices/{invoice_id}/confirm").json()
    connection = ErpConnection(
        org_id=org.id,
        kind=ErpKind.ODOO,
        url="https://erp.example.test",
        database="fstest",
        login="admin",
        api_key_sealed=b"sealed",
    )
    db.add(connection)
    db.flush()
    db.add(
        ErpPush(
            org_id=org.id,
            connection_id=connection.id,
            container_id=db.scalars(select(Container)).first().id,  # type: ignore[union-attr]
            cost_ids=confirmed["cost_ids"],
            carried={},
            odoo_model="stock.landed.cost",
            odoo_id=42,
            odoo_name="LC/2026/0042",
            status="done",
        )
    )
    db.commit()

    res = client.post(f"/api/v1/invoices/{invoice_id}/reopen")
    assert res.status_code == 422
    assert res.json()["code"] == "COSTS_PUSHED_TO_ERP"
    assert res.json()["errors"][0]["message"] == "@pushed_cost|LC/2026/0042|done"
    assert len(client.get("/api/v1/costs").json()) == 1  # nothing was taken back
    assert client.get(f"/api/v1/invoices/{invoice_id}").json()["status"] == "CONFIRMED"


# ---------------------------------------------------------------------------- replacing an estimate


def estimate_on(client: TestClient, container_id: str, *, cost_type: str, amount: str) -> str:
    res = client.post(
        "/api/v1/costs",
        json={
            "scope": "CONTAINER",
            "target_id": container_id,
            "cost_type": cost_type,
            "amount": amount,
            "currency": "EUR",
            "cost_date": "2026-03-01",
            "status": "ESTIMATE",
        },
    )
    assert res.status_code == 201, res.text
    return str(res.json()["id"])


def test_confirming_replaces_the_single_estimate_that_was_waiting(
    client: TestClient, db: Session, org: Organization
) -> None:
    invoice_id, lines = review(client, db, org)
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    container_id = freight["target_id"]
    estimate_id = estimate_on(client, container_id, cost_type="OCEAN_FREIGHT", amount="3000.00")
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{freight['id']}", json={"accepted": True})

    res = client.post(f"/api/v1/invoices/{invoice_id}/confirm")
    assert res.status_code == 200, res.text
    assert res.json()["superseded_estimate_ids"] == [estimate_id]

    costs = {c["id"]: c for c in client.get("/api/v1/costs").json()}
    created = costs[res.json()["cost_ids"][0]]
    assert created["supersedes_cost_id"] == estimate_id  # the quote stepped aside for the invoice
    assert created["status"] == "ACTUAL"
    assert costs[estimate_id]["status"] == "ESTIMATE"  # and is still on file, as the comparison


def test_several_estimates_are_left_alone_and_the_confirmation_says_so(
    client: TestClient, db: Session, org: Organization
) -> None:
    """Which of two open estimates an invoice settles is a judgement; guessing would silently drop a
    real estimate out of the landed cost."""
    invoice_id, lines = review(client, db, org)
    freight = next(line for line in lines if line["cost_type"] == "OCEAN_FREIGHT")
    container_id = freight["target_id"]
    estimate_on(client, container_id, cost_type="OCEAN_FREIGHT", amount="2000.00")
    estimate_on(client, container_id, cost_type="OCEAN_FREIGHT", amount="1000.00")
    client.patch(f"/api/v1/invoices/{invoice_id}/lines/{freight['id']}", json={"accepted": True})

    body = client.post(f"/api/v1/invoices/{invoice_id}/confirm").json()
    assert body["superseded_estimate_ids"] == []
    # A code the front end words in each language: the lines it came from, how many, of what type.
    assert body["notes"] == [f"@several_estimates|{freight['line_no']}|2|OCEAN_FREIGHT"]

    created = {c["id"]: c for c in client.get("/api/v1/costs").json()}[body["cost_ids"][0]]
    assert created["supersedes_cost_id"] is None  # both estimates are still standing
