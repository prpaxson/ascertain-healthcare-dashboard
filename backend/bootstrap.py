"""Run schema setup as the owner and provision the separate API login."""

import os

from psycopg import sql

from db import STARTUP_LOCK, initialize, pool


def setup_runtime_login():
    password = os.environ["APP_DATABASE_PASSWORD"]
    if not password:
        raise ValueError("APP_DATABASE_PASSWORD must be set.")
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (STARTUP_LOCK,))
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'ascertain_app'").fetchone():
            conn.execute("CREATE ROLE ascertain_app")
        conn.execute(sql.SQL(
            "ALTER ROLE ascertain_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
            "NOREPLICATION NOBYPASSRLS PASSWORD {}"
        ).format(sql.Literal(password)))
        conn.execute("GRANT USAGE ON SCHEMA public TO ascertain_app")
        conn.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON patients, notes TO ascertain_app")
        conn.execute("GRANT USAGE ON SEQUENCE patients_id_seq, notes_id_seq TO ascertain_app")


if __name__ == "__main__":
    with pool:
        initialize()
        setup_runtime_login()
