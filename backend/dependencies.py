"""Request-scoped database access and common path parameter validation."""

from typing import Annotated

from fastapi import Depends, Path
from psycopg import Connection

from db import database

DB = Annotated[Connection, Depends(database, scope="function")]
ID = Annotated[int, Path(ge=1, le=2**63 - 1)]
