from alembic import context
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

from db import DATABASE_URL, STARTUP_LOCK

url = make_url(DATABASE_URL).set(drivername="postgresql+psycopg")


def migrate():
    if context.is_offline_mode():
        context.configure(url=url, literal_binds=True)
        with context.begin_transaction():
            context.run_migrations()
        return

    engine = create_engine(url, poolclass=NullPool)
    with engine.begin() as connection:
        # Keep the migration lock and version update in the same database transaction.
        connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": STARTUP_LOCK})
        context.configure(connection=connection)
        with context.begin_transaction():
            context.run_migrations()


migrate()
