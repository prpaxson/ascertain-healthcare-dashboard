"""Give recorded procedures an optional expected recovery duration."""

import sqlalchemy as sa
from alembic import op

revision = "0005_recovery_estimates"
down_revision = "0004_recovery_updates"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("notes", sa.Column("recovery_days", sa.Integer(), nullable=True))
    op.execute("UPDATE notes SET recovery_days = 42 WHERE recovery_procedure IS NOT NULL")
    op.create_check_constraint(
        "valid_recovery_days", "notes",
        "recovery_days IS NULL OR (recovery_procedure IS NOT NULL AND recovery_days BETWEEN 1 AND 730)",
    )


def downgrade():
    op.drop_constraint("valid_recovery_days", "notes", type_="check")
    op.drop_column("notes", "recovery_days")
