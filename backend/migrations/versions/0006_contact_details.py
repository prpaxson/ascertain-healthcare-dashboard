"""Keep middle names and structured addresses without replacing legacy address text."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006_contact_details"
down_revision = "0005_recovery_estimates"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("patients", sa.Column("middle_name", sa.Text(), nullable=True))
    op.add_column("patients", sa.Column("postal_address", JSONB(), nullable=True))


def downgrade():
    op.drop_column("patients", "postal_address")
    op.drop_column("patients", "middle_name")
