"""FastAPI application entrypoint for AeroNivara."""

import asyncio
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import create_router
from app.core.config import settings
from app.simulation.manager import SimulationManager
from app.websocket.manager import WebSocketManager


sim_manager = SimulationManager()
ws_manager = WebSocketManager()
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


async def _simulation_loop() -> None:
    while True:
        await asyncio.sleep(settings.sim_tick_interval_sec)
        if sim_manager.running and not sim_manager.paused:
            packet = sim_manager.tick()
            await ws_manager.broadcast_json(packet.model_dump(mode="json"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    await sim_manager.refresh_ollama_status()
    task = asyncio.create_task(_simulation_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        sim_manager.db.end_session(sim_manager.session_id)


app = FastAPI(
    title="AeroNivara API",
    description=(
        "AI-Powered Aircraft Emergency Intelligence & Decision Support System "
        "(Academic & Research Simulation Prototype)"
    ),
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-API-Token", "Authorization"],
)


@app.middleware("http")
async def security_and_limits_middleware(request: Request, call_next):
    # Rate limiting (sliding 60-second window per client IP)
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _rate_buckets[client_ip]
    while bucket and now - bucket[0] > 60.0:
        bucket.popleft()
    if len(bucket) >= settings.rate_limit_per_min:
        return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded."})
    bucket.append(now)

    # Request size limit for non-multipart endpoints
    content_type = request.headers.get("content-type", "")
    content_length = request.headers.get("content-length")
    if content_length and "multipart/form-data" not in content_type:
        try:
            if int(content_length) > settings.max_json_body_bytes:
                return JSONResponse(status_code=413, content={"detail": "Request payload too large."})
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(Exception)
async def safe_exception_handler(_: Request, __: Exception):
    # Never leak stack traces or internal details to clients
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal error occurred. Please check server logs."},
    )


app.include_router(create_router(sim_manager, ws_manager))
