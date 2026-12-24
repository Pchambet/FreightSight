"""One drop zone: the file says what it is by its columns, and a person can still say otherwise.

Nobody is asked which file goes where. The kind picked opens the right screen; what the file would do is
still previewed before anything is written, whatever the kind it was read as."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from previews import commit_previewed

from app.domain.imports.fields import FIELDS, MAIN_KINDS
from app.domain.imports.service import recognise
from app.domain.models import ImportKind

KIT = Path(__file__).resolve().parents[2] / "docs" / "demo" / "kit-testeur"
KIT_FILES = {
    "1-tarif.csv": "PRODUCTS",
    "2-commandes.csv": "PURCHASE_ORDERS",
    "3-suivi-conteneurs.csv": "CONTAINERS",
    "4-frais-trimestre.csv": "COSTS",
}


def drop(client: TestClient, name: str, content: bytes) -> Any:
    return client.post("/api/v1/imports", files={"file": (name, content, "text/csv")})


def dropped(client: TestClient, name: str, *lines: str) -> dict[str, Any]:
    res = drop(client, name, ("\n".join(lines) + "\n").encode() if lines else (KIT / name).read_bytes())
    assert res.status_code == 201, res.text
    job: dict[str, Any] = res.json()
    return job


def imported(client: TestClient, job: dict[str, Any], mapping: dict[str, str] | None = None) -> None:
    body = {"mapping": mapping or job["mapping"]}
    previewed = client.post(f"/api/v1/imports/{job['id']}/validate", json=body)
    assert previewed.status_code == 200, previewed.text
    committed = commit_previewed(client, job["id"])
    assert committed.status_code == 200, committed.text


def said(header: str) -> str:
    return recognise(header.split(";")).value


@pytest.mark.parametrize(("name", "kind"), KIT_FILES.items())
def test_each_file_of_the_kit_is_recognised(client: TestClient, name: str, kind: str) -> None:
    job = dropped(client, name)
    assert (job["kind"], job["status"]) == (kind, "PARSED")
    # Read as that kind to the last column: nothing is left for a person to decide about them.
    assert set(job["mapping"].values()) == set(job["columns"])


def test_the_four_files_go_in_without_anyone_saying_what_they_are(client: TestClient) -> None:
    for name in KIT_FILES:
        imported(client, dropped(client, name))
    assert [j["kind"] for j in client.get("/api/v1/imports").json()] == [*reversed(KIT_FILES.values())]


@pytest.mark.parametrize("language", ["header_fr", "header_en"])
@pytest.mark.parametrize("kind", MAIN_KINDS)
def test_a_template_is_recognised_as_the_kind_it_was_written_for(kind: ImportKind, language: str) -> None:
    # The screen's templates leave these out: they are read when an export brings them.
    exports_only = {"account", "credit", "line_weight_kg", "line_volume_cbm"}
    assert recognise([getattr(f, language) for f in FIELDS[kind]]) is kind
    assert recognise([getattr(f, language) for f in FIELDS[kind] if f.name not in exports_only]) is kind


def test_an_orders_export_that_carries_tracking_columns_is_an_orders_file() -> None:
    """Both kinds have all they need, and tracking reads more of its columns: but only an orders file
    states a quantity and a price, and read as tracking those would be left out."""
    header = "N° commande;Référence;Quantité;Prix unitaire;N° conteneur;N° B/L;Port de chargement;ETD;ETA"
    assert said(header) == "PURCHASE_ORDERS"


def test_a_file_that_lacks_a_column_is_still_the_kind_most_of_it_says() -> None:
    # The price column has a name nobody knows: an article reference alone does not make a price list.
    assert said("N° commande;Fournisseur;Référence;Désignation;Qté;Px achat net") == "PURCHASE_ORDERS"
    # The amount has one: a container number alone does not make a tracking sheet.
    assert said("Date;Fournisseur;Libellé;N° facture;Net à payer;N° conteneur") == "COSTS"
    assert said("Désignation;Quantité;Prix unitaire;Fournisseur") == "PURCHASE_ORDERS"
    assert said("Date;Fournisseur") == "COSTS"


def test_a_column_borrowed_from_another_kind_does_not_change_what_a_file_is() -> None:
    assert said("Référence;Désignation;Fournisseur;Code SH;Droits;Quantité;Prix de vente") == "PRODUCTS"
    assert said("Référence;Désignation;Code SH;Taux de droits;Poids unitaire (kg)") == "PRODUCTS"
    assert said("N° conteneur;N° commande;Quantité;ETD;ETA;Port de chargement") == "CONTAINERS"
    assert said("N° conteneur;N° commande;Date;ETD;ETA;Port de chargement") == "CONTAINERS"
    assert said("N° conteneur;N° commande;Valeur;ETD;ETA;Port de chargement") == "CONTAINERS"
    assert said("Date;N° facture;Libellé;Quantité;Prix unitaire;Montant HT;Compte;N° commande") == "COSTS"
    assert said("Date;Référence;Libellé;Débit") == "COSTS"
    # The accounts' standard export, purchase journal included.
    fec = "JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;CompAuxNum;CompAuxLib;PieceRef"
    assert said(f"{fec};PieceDate;EcritureLib;Debit;Credit;EcritureLet;DateLet;ValidDate") == "COSTS"


def test_the_old_format_is_never_guessed() -> None:
    """It puts an order's total on its first line, over a quantity and a price already there: a summary
    of orders is not taken for one. A person still picks it."""
    assert said("N° commande;Fournisseur;Valeur totale;N° conteneur") == "CONTAINERS"
    assert said("N° commande;Fournisseur;Valeur totale") == "PURCHASE_ORDERS"


def test_a_packing_list_is_not_a_price_list() -> None:
    """Its weights are those of whole lines: read as an article's own, every later order would carry
    them, and freight spread by weight with them."""
    assert said("N° conteneur;Référence;Quantité;Poids") == "CONTAINERS"
    assert said("N° conteneur;Référence;Désignation;Quantité;Poids unitaire (kg);Code SH") == "CONTAINERS"
    assert said("Référence;Désignation;Quantité;Poids unitaire (kg)") == "PURCHASE_ORDERS"


def test_columns_nobody_knows_open_on_the_columns_of_an_orders_file(client: TestClient) -> None:
    job = dropped(client, "export.csv", "zone;agent;note", "A;B;C")
    assert (job["kind"], job["status"], job["mapping"]) == ("PURCHASE_ORDERS", "PARSED", {})


def test_a_file_that_cannot_be_read_is_refused_and_leaves_nothing(client: TestClient) -> None:
    res = drop(client, "export.xlsx", b"PK\x03\x04 not a workbook")
    assert (res.status_code, res.json()["code"]) == (422, "XLSX_UNREADABLE")
    assert client.get("/api/v1/imports").json() == []


def test_a_kind_a_person_settled_is_remembered_for_the_next_file(client: TestClient) -> None:
    header = "Zone;Agent;Ref interne"
    first = dropped(client, "interne.csv", header, "TYRE;Pneu;A1")
    assert first["kind"] == "PURCHASE_ORDERS"
    read = client.post(f"/api/v1/imports/{first['id']}/kind", json={"kind": "PRODUCTS"})
    assert (read.status_code, read.json()["kind"], read.json()["status"]) == (200, "PRODUCTS", "PARSED")
    # Chosen, but nothing went in yet: it says nothing about the next file.
    assert dropped(client, "interne-2.csv", header, "PUMP;Pompe;A2")["kind"] == "PURCHASE_ORDERS"

    settled = {"sku": "Zone", "description": "Agent"}
    imported(client, first, settled)
    again = dropped(client, "interne-3.csv", header, "PUMP;Pompe;A2")
    assert (again["kind"], again["mapping"]) == ("PRODUCTS", settled)

    # Taken back, that import was a mistake: it no longer says what its columns are.
    assert client.delete(f"/api/v1/imports/{first['id']}").status_code == 200
    assert dropped(client, "interne-4.csv", header, "PUMP;Pompe;A2")["kind"] == "PURCHASE_ORDERS"


def test_a_ledger_dropped_twice_is_refused_without_being_told_it_is_one(client: TestClient) -> None:
    for name in list(KIT_FILES)[:3]:
        imported(client, dropped(client, name))
    ledger = dropped(client, "4-frais-trimestre.csv")
    imported(client, ledger)
    twice = drop(client, "frais.csv", (KIT / "4-frais-trimestre.csv").read_bytes())
    assert (twice.status_code, twice.json()["code"]) == (409, "FILE_ALREADY_IMPORTED")
    assert twice.json()["existing_id"] == ledger["id"]
    # The other kinds write what their file says: said again, it changes nothing and is not refused.
    assert dropped(client, "1-tarif.csv")["kind"] == "PRODUCTS"
