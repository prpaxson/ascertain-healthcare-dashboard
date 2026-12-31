import os
from collections.abc import Iterator
from pathlib import Path

from alembic import command
from alembic.config import Config
from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from seed import seed

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://ascertain:ascertain@127.0.0.1:5432/ascertain")
STARTUP_LOCK = 902132

pool = ConnectionPool(
    DATABASE_URL,
    kwargs={"row_factory": dict_row, "options": "-c timezone=UTC"},
    min_size=1,
    max_size=8,
    open=False,
)


def initialize():
    """Apply versioned schema changes before inserting optional demo fixtures."""
    command.upgrade(Config(Path(__file__).with_name("alembic.ini")), "head")
    if os.getenv("SEED_DEMO_DATA", "true").lower() == "true":
        with pool.connection() as conn:
            conn.execute("SELECT pg_advisory_xact_lock(%s)", (STARTUP_LOCK,))
            seed(conn)


def database() -> Iterator[Connection]:
    """Give each request a pooled transaction that commits or rolls back once."""
    with pool.connection() as conn:
        yield conn
