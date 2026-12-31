"""Add optional names and scheduling information to patient charts."""

import sqlalchemy as sa
from alembic import op

revision = "0003_patient_scheduling"
down_revision = "0002_patient_filters"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("patients", sa.Column("preferred_name", sa.Text(), nullable=True))
    op.add_column("patients", sa.Column("primary_care_clinician", sa.Text(), nullable=True))
    op.add_column("patients", sa.Column("next_appointment", sa.Date(), nullable=True))


def downgrade():
    op.drop_column("patients", "next_appointment")
    op.drop_column("patients", "primary_care_clinician")
    op.drop_column("patients", "preferred_name")
