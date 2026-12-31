"""Verify actual PostgreSQL privileges using the same credentials as the API."""

from db import pool


def verify_runtime_access():
    with pool, pool.connection() as conn:
        groups = conn.execute("""
            SELECT current_user AS username, rolcanlogin AS can_connect,
                   rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls AS elevated,
                   has_schema_privilege('public', 'CREATE') AS schema_create,
                   has_database_privilege(current_database(), 'CREATE') AS database_create
            FROM pg_roles WHERE rolname = current_user
        """).fetchone()
        assert groups["username"] == "ascertain_app" and groups["can_connect"], groups
        assert not any(groups[key] for key in ("elevated", "schema_create", "database_create")), groups

        privileges = conn.execute("""
            SELECT relname,
                   pg_has_role(c.relowner, 'MEMBER') AS owner_equivalent,
                   has_table_privilege(c.oid, 'TRUNCATE') AS can_truncate,
                   has_table_privilege(c.oid, 'SELECT') AS can_read
            FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND relname IN ('patients', 'notes', 'alembic_version', 'demo_seed')
        """).fetchall()
        assert len(privileges) == 4, privileges
        for row in privileges:
            assert not row["owner_equivalent"] and not row["can_truncate"], row
            assert row["can_read"] == (row["relname"] in {"patients", "notes"}), row
    print("The API login can read chart data and has no persistent schema privileges.")


if __name__ == "__main__":
    verify_runtime_access()
