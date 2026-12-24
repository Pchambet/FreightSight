"""The price an article should become: `reporting/pricing.py`, through the screens' own routes."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import date
from decimal import Decimal
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_arrivals import RECORDED, ROOT, record

from app.domain.reporting.pricing import pricing_of
from app.domain.reporting.skus import ZERO, SkuBox, SkuSummary

EXAMPLE = ROOT / "frontend/src/features/arrival/example.json"

CHAIR = {"label": "Chaise", "quantity": "100", "unit_price": "20", "sale_price": "39"}


def arrive(client: TestClient, box: str, freight: str, coefficient: str | None = None, **good: str) -> None:
    body: dict[str, Any] = {
        "container_number": box,
        "goods": [CHAIR | good],
        "invoices": [{"charges": [{"amount": freight, "cost_type": "OCEAN_FREIGHT"}]}],
        "assumed_coefficient": coefficient,
    }
    answer = record(client, body)
    assert answer.status_code == 201, answer.text


def chair(client: TestClient) -> tuple[dict[str, Any], dict[str, Any]]:
    report = client.get("/api/v1/reports/skus").json()
    (sku,) = report["skus"]
    return report, sku


def test_the_coefficient_typed_with_the_arrival_says_what_was_meant(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    report, sku = chair(client)
    pricing = sku["pricing"]
    # Bought 20, believed 24 with 1.2, so 15 a chair was meant; it cost 30, and 6 of them went.
    assert (pricing["cost"], pricing["margin_unit"], pricing["margin_pct"]) == ("30.0000", "9.0000", "23.1")
    assert (pricing["basis"], pricing["advised_price"]) == ("COEFFICIENT", "45.00")
    assert (pricing["advised_margin_unit"], pricing["advised_margin_pct"]) == ("15.0000", "33.3")
    assert (pricing["to_recover"], report["to_recover"], report["margin"]) == ("600.00", "600.00", "900.00")
    assert report["assumed_coefficient"] == "1.2000"


def test_the_home_page_announces_the_figure_the_arrival_announced(client: TestClient) -> None:
    """Rounded by unit, 2 696 became 2 695 from one screen to the next."""
    recorded = json.loads(RECORDED.read_text(encoding="utf-8"))
    example = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    charges = [{k: c[k] for k in ("amount", "currency", "cost_type")} for c in recorded["reading"]["charges"]]
    goods = [{k: v.replace(",", ".") for k, v in g.items()} for g in example["goods"]]
    body = {
        "container_number": "MSCU6714439",
        "goods": goods,
        "invoices": [{"charges": charges, "invoice_date": recorded["reading"]["invoice_date"]}],
        "assumed_coefficient": example["coefficient"].replace(",", "."),
    }
    assert record(client, body).status_code == 201
    report = client.get("/api/v1/reports/skus").json()
    assert abs(Decimal(report["to_recover"]) - Decimal(recorded["preview"]["forgotten"])) <= Decimal("0.02")


def test_nothing_is_advised_while_nothing_says_what_was_meant(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000")
    report, sku = chair(client)
    assert (sku["pricing"]["basis"], sku["pricing"]["advised_price"]) == (None, None)
    assert (report["to_recover"], report["margin"], report["assumed_coefficient"]) == ("0.00", "900.00", None)


def test_a_price_taken_is_settled_until_an_arrival_costs_more(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    _, sku = chair(client)
    taken = {"sku": "Chaise", "sale_price": "45.00", "decided_on_cost": sku["pricing"]["cost"]}
    assert client.post("/api/v1/products", json=taken).status_code == 200
    report, sku = chair(client)
    assert (sku["pricing"]["basis"], sku["pricing"]["advised_price"]) == ("DECIDED", None)
    assert (report["to_recover"], report["margin"]) == ("0.00", "1500.00")
    # The next box costs 5 more a chair: the same 15 is asked for again, whatever the coefficient says.
    arrive(client, "MSCU2222222", "1500", "1.2", sale_price="45")
    _, sku = chair(client)
    assert (sku["pricing"]["cost"], sku["pricing"]["advised_price"]) == ("35.0000", "50.00")


def test_a_price_kept_is_not_argued_with(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    _, sku = chair(client)
    kept = client.patch(f"/api/v1/products/{sku['product_id']}", json={"decided_on_cost": "30"})
    assert kept.status_code == 200 and Decimal(kept.json()["sale_price"]) == 39
    _, sku = chair(client)
    assert (sku["pricing"]["basis"], sku["pricing"]["advised_price"]) == ("DECIDED", None)


def test_a_price_raised_elsewhere_is_not_asked_for_twice(client: TestClient) -> None:
    """The advice was followed in the ERP and came back by a file: the margin meant has not moved."""
    arrive(client, "MSCU1111111", "1000", "1.2")
    assert client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": "45"}).status_code == 200
    _, sku = chair(client)
    assert (sku["pricing"]["margin_unit"], sku["pricing"]["advised_price"]) == ("15.0000", None)
    # And a price put back by an older file is seen.
    client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": "39"})
    assert chair(client)[1]["pricing"]["advised_price"] == "45.00"


@pytest.mark.parametrize("by_hand", [{"decided_on_cost": None}, {}])
def test_a_mistyped_price_is_not_what_was_meant(client: TestClient, by_hand: dict[str, None]) -> None:
    """390 corrected to 39 before the invoice came, on screen or by a file: 390 was never meant."""
    for price in ("390", "39"):
        client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": price} | by_hand)
    arrive(client, "MSCU1111111", "1000", "1.2")
    assert chair(client)[1]["pricing"]["advised_price"] == "45.00"


def test_a_price_typed_too_low_then_put_right_is_forgotten(client: TestClient) -> None:
    for price in ("3.9", "39"):
        said = {"sku": "Chaise", "sale_price": price, "decided_on_cost": None}
        client.post("/api/v1/products", json=said)
    arrive(client, "MSCU1111111", "1000", "1.2")
    assert chair(client)[1]["pricing"]["advised_price"] == "45.00"


def test_a_price_in_another_currency_is_no_reference(client: TestClient) -> None:
    client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": "60", "sale_currency": "USD"})
    arrive(client, "MSCU1111111", "1000", "1.2")  # recorded at 39 euros
    pricing = chair(client)[1]["pricing"]
    assert (pricing["margin_unit"], pricing["advised_price"]) == ("9.0000", "45.00")


def test_what_is_undone_leaves_no_trace(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    before = chair(client)[1]["pricing"]
    for click in ({"sale_price": "45"}, {"sale_price": "39"}):  # the price applied, then the price kept
        client.post("/api/v1/products", json={"sku": "Chaise", "decided_on_cost": "30"} | click)
        assert chair(client)[1]["pricing"]["advised_price"] is None
        back = {"sku": "Chaise", "sale_price": "39", "meant": before["meant"]}
        assert client.post("/api/v1/products", json=back).status_code == 200
        assert chair(client)[1]["pricing"] == before
    # The article follows the company's coefficient again, like the ones nobody touched.
    client.patch("/api/v1/organization", json={"settings": {"assumed_coefficient": "1.3"}})
    assert chair(client)[1]["pricing"]["advised_price"] == "43.00"


def test_an_arrival_whose_cost_is_unknown_is_not_replaced_by_an_older_one(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    (sku,) = client.get("/api/v1/reports/skus").json()["skus"]
    assert sku["pricing"]["cost"] == sku["last_unit_landed"] == "30.0000"
    earlier = SkuBox(
        uuid4(),
        "A",
        date(2026, 3, 1),
        False,
        quantity=Decimal(10),
        fob=Decimal(200),
        landed=Decimal(300),
        unit_fob=Decimal(20),
        unit_landed=Decimal(30),
        by_cost_type={},
        unit_by_cost_type={},
        estimated=ZERO,
    )
    unknown = replace(earlier, container_number="B", arrived_on=date(2026, 5, 1), fob=None, landed=None)
    unknown = replace(unknown, unit_fob=None, unit_landed=None)
    summary = SkuSummary("A", None, boxes=[earlier, unknown])
    assert pricing_of(summary, None, "EUR", None) is None
    assert pricing_of(replace(summary, boxes=[earlier]), None, "EUR", None) is not None


def test_a_cent_is_no_decision_and_a_loss_no_margin_to_come_back_to(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "410", "1.2")  # 24.10 against 24 believed
    assert chair(client)[1]["pricing"]["advised_price"] is None
    client.patch("/api/v1/organization", json={"settings": {"assumed_coefficient": "2.5"}})
    assert chair(client)[1]["pricing"]["advised_price"] is None  # believed at a loss already


def test_an_article_without_a_price_or_in_another_currency_is_told_its_cost_only(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "1.2")
    client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": "39", "sale_currency": "USD"})
    report, sku = chair(client)
    assert (sku["pricing"]["cost"], sku["pricing"]["margin_unit"], report["margin"]) == (
        "30.0000",
        None,
        None,
    )
    client.post("/api/v1/products", json={"sku": "Chaise", "sale_price": None, "sale_currency": None})
    assert chair(client)[1]["pricing"]["margin_unit"] is None


def test_a_coefficient_the_settings_would_refuse_does_not_lose_the_arrival(client: TestClient) -> None:
    arrive(client, "MSCU1111111", "1000", "9")
    assert chair(client)[0]["assumed_coefficient"] is None


def test_the_sample_company_has_prices_to_revise(client: TestClient) -> None:
    client.post("/api/v1/organization/sample-data", params={"profile": "history"})
    client.patch("/api/v1/organization", json={"settings": {"assumed_coefficient": "1.12"}})
    report = client.get("/api/v1/reports/skus").json()
    parts = [Decimal(s["pricing"]["to_recover"]) for s in report["skus"] if s["pricing"]]
    assert Decimal(report["to_recover"]) == sum(parts) > 0
