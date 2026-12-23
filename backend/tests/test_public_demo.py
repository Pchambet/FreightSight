"""The figures of the public demo (/demo), held to the engine.

The page tells the quarter of the tester kit's made-up importer without an account and without a call to
the API: its figures are a file, `frontend/src/features/demo/story.json`. This loads the kit through the
API, as `test_tester_kit` does, and holds that file to what the application answers, so that the page a
prospect opens and the screens a customer uses can never say two different things.

After a change of the kit or of the engine, write the file again, and read the diff:

    WRITE_DEMO_STORY=1 .venv/bin/python -m pytest tests/test_public_demo.py
"""

from __future__ import annotations

import json
import os
import re
import uuid
from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_tester_kit import KIT, L1, day, load, read, rows

from app.domain.models import Organization

STORY = Path(__file__).resolve().parents[2] / "frontend" / "src" / "features" / "demo" / "story.json"
ASSUMED = "1.12"
# Two boxes of the quarter that hold the same volume and not at all the same value.
CHAIRS, TABLES, BOOKED = "MSCU6627740", "CMAU4410585", "MSCU6678835"


def prepared_on() -> str:
    """The day the kit says it was prepared: the demo's "today", whatever day this runs."""
    found = re.search(r"préparé le (\d\d/\d\d/\d{4})", (KIT / "GUIDE.md").read_text(encoding="utf-8"))
    assert found, "GUIDE.md lost its kit-dates block"
    return day(found[1]).isoformat()


def box(client: TestClient, number: str, container_id: str) -> dict[str, Any]:
    """One container holding one reference: the room it takes, what it is worth, what it cost to bring."""
    report = client.get(f"/api/v1/landed-costs/containers/{container_id}").json()
    (line,) = report["lines"]
    sheet = next(r for r in rows("1-tarif.csv") if r["Référence"] == line["sku"])
    unit_volume = Decimal(sheet["Volume unitaire (m³)"].replace(",", "."))
    return {
        "container_number": number,
        "description": line["description"],
        "quantity": line["quantity"],
        "unit_price": str(Decimal(line["fob"]) / Decimal(line["quantity"])),
        "unit_volume_m3": str(unit_volume),
        "duty_rate_pct": sheet["Taux de droits"].replace(",", "."),
        "volume_m3": f"{unit_volume * Decimal(line['quantity']):.1f}",
        "fob": line["fob"],
        "fees": line["allocated"],
        "fees_by_type": report["by_cost_type"],
        "coefficient": report["coefficient"],
    }


def without_ids(audit: dict[str, Any]) -> dict[str, Any]:
    """The audit as the public page shows it: no database id, and dated from the day of the kit."""
    for row in audit["findings"] + audit["demurrage"]:
        row["container_id"] = row["container_number"]
    for finding in audit["findings"]:
        finding["cost_ids"] = []
    for supplier in audit["coefficient_by_supplier"]:
        supplier["key"] = supplier["label"]
    return audit | {"as_of": prepared_on()}


def tell(client: TestClient, db: Session, org: Organization) -> dict[str, Any]:
    load(client, "PRODUCTS", "1-tarif.csv")
    load(client, "PURCHASE_ORDERS", "2-commandes.csv")
    load(client, "CONTAINERS", "3-suivi-conteneurs.csv")
    ledger = load(client, "COSTS", "4-frais-trimestre.csv")
    boxes = {c["container_number"]: c["id"] for c in client.get("/api/v1/containers").json()}

    invoice = read(client, db, org, f"5-facture-transitaire-{L1}.pdf")
    assert client.post(f"/api/v1/invoices/{invoice['id']}/confirm").status_code == 200
    arrived = client.get(f"/api/v1/landed-costs/containers/{boxes[L1]}").json()
    copy = read(client, db, org, f"6-facture-transitaire-{BOOKED}.pdf")
    refused = client.post(f"/api/v1/invoices/{copy['id']}/confirm")
    assert refused.json()["code"] == "INVOICE_ALREADY_RECORDED"
    assert client.post(f"/api/v1/invoices/{copy['id']}/reject").is_success

    # The ledger covers one quarter: the audit is asked for that quarter, from its first day to its last.
    first = min(day(r["Date du coût"]) for r in rows("4-frais-trimestre.csv"))
    start = first.replace(month=(first.month - 1) // 3 * 3 + 1, day=1)
    end = (start + timedelta(days=95)).replace(day=1) - timedelta(days=1)
    quarter = {"period_from": start.isoformat(), "period_to": end.isoformat()}
    assert client.patch(
        "/api/v1/organization", json={"settings": {"assumed_coefficient": ASSUMED}}
    ).is_success
    audit = client.get("/api/v1/reports/audit", params=quarter).json()
    chair = next(m for m in audit["margins"] if m["sku"] == "CHA-ALU-ANT")

    return {
        "tour": {
            "assumed_coefficient": ASSUMED,
            "chair": {
                k: chair[k] for k in ("sale_price", "unit_fob", "unit_landed", "margin_real_pct", "quantity")
            },
            "boxes": {
                "chairs": box(client, CHAIRS, boxes[CHAIRS]),
                "tables": box(client, TABLES, boxes[TABLES]),
            },
            "quarter": {
                "containers": audit["completeness"]["containers"],
                "fob": audit["completeness"]["fob"],
                "landed": audit["completeness"]["landed"],
                "coefficient": audit["coefficient"],
                "fees_by_type": {t["cost_type"]: t["total_base"] for t in ledger["money"]["by_type"]},
            },
            "invoice": {
                "vendor": invoice["vendor"],
                "number": invoice["invoice_number"],
                "date": invoice["invoice_date"],
                "total": invoice["total_amount"],
                "container_number": L1,
                "lines": [
                    {k: line[k] for k in ("description", "cost_type", "amount")} for line in invoice["lines"]
                ],
                "units": [
                    {
                        "description": line["description"],
                        "unit_fob": str(Decimal(line["fob"]) / Decimal(line["quantity"])),
                        "unit_landed": line["unit_landed_cost"],
                    }
                    for line in arrived["lines"]
                ],
            },
            "copy": {
                "number": copy["invoice_number"],
                "total": copy["total_amount"],
                "container_number": BOOKED,
            },
            "findings": [
                {k: f[k] for k in ("code", "confidence", "amount", "container_number", "params")}
                for f in audit["findings"]
            ],
            "demurrage": {k: audit["demurrage"][0][k] for k in ("container_number", "paid", "days_over")},
        },
        "audit": without_ids(audit),
    }


def test_the_public_demo_says_what_the_application_answers(
    client: TestClient, db: Session, org_id: uuid.UUID
) -> None:
    assert client.get("/api/v1/organization").status_code == 200
    org = db.get(Organization, org_id)
    assert org is not None
    story = tell(client, db, org)
    if os.environ.get("WRITE_DEMO_STORY"):
        STORY.write_text(json.dumps(story, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    assert json.loads(STORY.read_text(encoding="utf-8")) == story, "write the demo's story again (see above)"
