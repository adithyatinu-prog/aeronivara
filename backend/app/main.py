"""FastAPI application entrypoint for AeroNivara."""

import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import create_router
from app.core.config import settings
from app.simulation.manager import SimulationManager
from app.websocket.manager import WebSocketManager


sim_manager = SimulationManager()
ws_manager = WebSocketManager()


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
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(create_router(sim_manager, ws_manager))
