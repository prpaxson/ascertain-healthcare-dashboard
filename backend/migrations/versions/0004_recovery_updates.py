"""Store clinician-entered recovery updates with their source notes."""

import sqlalchemy as sa
from alembic import op

revision = "0004_recovery_updates"
down_revision = "0003_patient_scheduling"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("notes", sa.Column("recovery_procedure", sa.Text(), nullable=True))
    op.add_column("notes", sa.Column("recovery_on", sa.Date(), nullable=True))
    op.add_column("notes", sa.Column("recovery_status", sa.Text(), nullable=True))
    op.create_check_constraint(
        "complete_recovery_update", "notes",
        """(recovery_procedure IS NULL AND recovery_on IS NULL AND recovery_status IS NULL)
           OR (recovery_procedure IS NOT NULL AND recovery_on IS NOT NULL
               AND recovery_status IS NOT NULL AND recovery_status IN ('recovering', 'resolved')
               AND recovery_on <= ("timestamp" AT TIME ZONE 'UTC')::date)""",
    )
    op.create_index(
        "notes_recovery_history_idx", "notes",
        ["patient_id", sa.text("lower(recovery_procedure)"), "recovery_on", sa.text('"timestamp" DESC'), sa.text("id DESC")],
        postgresql_where=sa.text("recovery_procedure IS NOT NULL"),
    )


def downgrade():
    op.drop_index("notes_recovery_history_idx", table_name="notes")
    op.drop_constraint("complete_recovery_update", "notes", type_="check")
    for column in ("recovery_status", "recovery_on", "recovery_procedure"):
        op.drop_column("notes", column)
