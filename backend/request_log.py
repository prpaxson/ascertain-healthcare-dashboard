import logging
from time import perf_counter

from fastapi import Request

logger = logging.getLogger("uvicorn.error.requests")


async def log_request(request: Request, call_next):
    start = perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
    finally:
        # Route templates exclude chart identifiers, search terms, and request bodies.
        route = getattr(request.scope.get("route"), "path", "unmatched")
        logger.info(
            "request method=%s route=%s status=%d duration_ms=%.1f",
            request.method, route, status, (perf_counter() - start) * 1000,
        )
