"""Compose the API and configure application-wide middleware."""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from psycopg import OperationalError
from psycopg_pool import PoolTimeout

import notes
import patients
import summaries
from db import initialize, pool
from request_log import log_request


@asynccontextmanager
async def lifespan(_app):
    pool.open()
    try:
        pool.wait()
        if os.getenv("AUTO_MIGRATE", "true").lower() == "true":
            initialize()
        yield
    finally:
        pool.close()


app = FastAPI(title="Patient Registry API", version="1.0", lifespan=lifespan)
app.middleware("http")(log_request)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(","),
)


@app.exception_handler(PoolTimeout)
@app.exception_handler(OperationalError)
async def database_unavailable(_request, _error):
    return JSONResponse({"detail": "The patient database is temporarily unavailable."}, status_code=503)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request, error):
    # Return field guidance without reflecting submitted record data.
    detail = [
        {key: issue[key] for key in ("loc", "msg", "type")}
        for issue in error.errors()
    ]
    return JSONResponse({"detail": detail}, status_code=422)


@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(patients.router)
app.include_router(notes.router)
app.include_router(summaries.router)
