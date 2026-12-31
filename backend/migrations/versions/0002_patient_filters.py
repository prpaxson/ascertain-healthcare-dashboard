"""Index advanced filters and keep their ordering stable."""

from alembic import op

revision = "0002_patient_filters"
down_revision = "0001_registry"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("patients_blood_visit_idx", "patients", ["blood_type", "last_visit", "id"])


def downgrade():
    op.drop_index("patients_blood_visit_idx", table_name="patients")
