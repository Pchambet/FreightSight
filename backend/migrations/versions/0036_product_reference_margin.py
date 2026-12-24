"""The margin a price was meant to leave, so that a dearer arrival can say what the price should become.

`reference_price` is the price that margin is read from, and `reference_cost` the real unit cost it was
decided on. A NULL cost is a price nobody has yet looked at beside its real cost: the margin meant is then
the one the company's own coefficient promised.

Revision ID: 0036
Revises: 0035
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0036"
down_revision: str | None = "0035"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.add_column("products", sa.Column("reference_price", sa.Numeric(14, 4), nullable=True))
    op.add_column("products", sa.Column("reference_cost", sa.Numeric(14, 4), nullable=True))


def downgrade() -> None:
    op.drop_column("products", "reference_cost")
    op.drop_column("products", "reference_price")
