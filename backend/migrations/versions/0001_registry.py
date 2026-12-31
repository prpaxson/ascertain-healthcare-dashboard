"""Create registry tables and adopt existing demo databases."""

from pathlib import Path

from alembic import op

revision = "0001_registry"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    schema = Path(__file__).resolve().parents[2] / "schema.sql"
    for statement in schema.read_text().split(";"):
        if statement.strip():
            op.execute(statement)


def downgrade():
    # The baseline can adopt existing databases with patient data.
    raise RuntimeError("The registry baseline cannot be downgraded automatically.")
