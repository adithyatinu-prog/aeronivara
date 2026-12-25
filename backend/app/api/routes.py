"""FastAPI REST and WebSocket routes for AeroNivara."""

import hmac
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import PlainTextResponse, Response
from pydantic import BaseModel, Field

from app.core.config import settings
from app.correlation.graph import KNOWN_DEPENDENCY_EDGES
from app.database.pdf_report import build_after_action_pdf
from app.evaluation.runner import run_full_evaluation
from app.simulation.base import FAULT_CATALOG, SCENARIOS, ScenarioDefinition, ScheduledFault
from app.simulation.manager import SimulationManager
from app.websocket.manager import WebSocketManager


class ScenarioRequest(BaseModel):
    scenario_id: str = Field(..., min_length=1, max_length=64)
    seed: int = Field(default=42, ge=0, le=999999)


class SpeedRequest(BaseModel):
    speed_multiplier: float = Field(..., ge=0.25, le=8.0)


class FaultRequest(BaseModel):
    fault_type: str = Field(..., min_length=1, max_length=64)


class PilotModeRequest(BaseModel):
    mode: str = Field(..., pattern="^(normal|delayed|missed_ack|unresponsive)$")


class AIQuestionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)


class CustomScheduledFaultModel(BaseModel):
    fault_type: str = Field(..., min_length=1, max_length=64)
    trigger_at_sec: float = Field(..., ge=0.0, le=3600.0)
    severity_override: Optional[str] = Field(default=None, pattern="^(low|moderate|high|critical)$")


class CustomScenarioModel(BaseModel):
    scenario_id: str = Field(..., min_length=3, max_length=48, pattern="^[a-z0-9_]+$")
    name: str = Field(..., min_length=2, max_length=100)
    description: str = Field(default="Custom research scenario", max_length=500)
    initial_altitude_ft: float = Field(default=12000.0, ge=0.0, le=50000.0)
    initial_airspeed_kts: float = Field(default=185.0, ge=40.0, le=600.0)
    initial_heading_deg: float = Field(default=90.0, ge=0.0, le=359.9)
    scheduled_faults: List[CustomScheduledFaultModel] = Field(default_factory=list, max_length=20)


def require_api_token(
    x_api_token: Optional[str] = Header(default=None, alias="X-API-Token"),
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
) -> None:
    """Enforce constant-time token auth on mutating/upload endpoints when AERONIVARA_API_TOKEN is set."""
    expected = settings.api_token.strip()
    if not expected:
        return
    provided = x_api_token or ""
    if not provided and authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid or missing API token.")


def create_router(sim_manager: SimulationManager, ws_manager: WebSocketManager) -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    async def health():
        return {
            "status": "ok",
            "simulator_backend": sim_manager.adapter.backend_name,
            "jsbsim_available": sim_manager.jsbsim_available,
            "ollama_available": await sim_manager.refresh_ollama_status(),
            "ws_clients": ws_manager.client_count,
        }

    @router.get("/api/state")
    async def get_state():
        return sim_manager.get_live_packet()

    @router.get("/api/telemetry/history")
    async def get_telemetry_history(limit: int = Query(default=60, ge=1, le=120)):
        return [f.model_dump(mode="json") for f in sim_manager.get_history_frames(limit=limit)]

    @router.get("/api/scenarios")
    async def list_scenarios():
        all_scenarios = sim_manager.list_all_scenarios()
        return {
            "scenarios": [
                {
                    "scenario_id": s.scenario_id,
                    "name": s.name,
                    "description": s.description,
                    "is_custom": s.scenario_id not in SCENARIOS,
                    "scheduled_faults": [
                        {
                            "fault_type": sf.fault_type,
                            "trigger_at_sec": sf.trigger_at_sec,
                            "severity_override": sf.severity_override,
                        }
                        for sf in s.scheduled_faults
                    ],
                }
                for s in all_scenarios.values()
            ],
            "fault_catalog": FAULT_CATALOG,
        }

    @router.get("/api/scenarios/custom")
    async def list_custom_scenarios():
        return [
            {
                "scenario_id": s.scenario_id,
                "name": s.name,
                "description": s.description,
                "initial_altitude_ft": s.initial_altitude_ft,
                "initial_airspeed_kts": s.initial_airspeed_kts,
                "initial_heading_deg": s.initial_heading_deg,
                "scheduled_faults": [
                    {
                        "fault_type": sf.fault_type,
                        "trigger_at_sec": sf.trigger_at_sec,
                        "severity_override": sf.severity_override,
                    }
                    for sf in s.scheduled_faults
                ],
            }
            for s in sim_manager.list_custom_scenarios()
        ]

    @router.post("/api/scenarios/custom", dependencies=[Depends(require_api_token)])
    async def create_custom_scenario(req: CustomScenarioModel):
        if req.scenario_id in SCENARIOS:
            raise HTTPException(status_code=400, detail="Cannot overwrite built-in scenario ID.")
        for sf in req.scheduled_faults:
            if sf.fault_type not in FAULT_CATALOG:
                raise HTTPException(status_code=400, detail=f"Unknown fault_type: {sf.fault_type}")
        definition = ScenarioDefinition(
            scenario_id=req.scenario_id,
            name=req.name,
            description=req.description,
            initial_altitude_ft=req.initial_altitude_ft,
            initial_airspeed_kts=req.initial_airspeed_kts,
            initial_heading_deg=req.initial_heading_deg,
            scheduled_faults=[
                ScheduledFault(
                    fault_type=sf.fault_type,
                    trigger_at_sec=sf.trigger_at_sec,
                    severity_override=sf.severity_override,
                )
                for sf in req.scheduled_faults
            ],
        )
        sim_manager.register_custom_scenario(definition)
        return req.model_dump()

    @router.delete("/api/scenarios/custom/{scenario_id}", dependencies=[Depends(require_api_token)])
    async def delete_custom_scenario(scenario_id: str):
        if not sim_manager.delete_custom_scenario(scenario_id):
            raise HTTPException(status_code=404, detail="Custom scenario not found.")
        return {"deleted": scenario_id}

    @router.get("/api/correlation/graph")
    async def get_dependency_graph():
        nodes = sorted(
            {
                (e.source_code, e.source_subsystem)
                for e in KNOWN_DEPENDENCY_EDGES
            }
            | {
                (e.target_code, e.target_subsystem)
                for e in KNOWN_DEPENDENCY_EDGES
            }
        )
        return {
            "nodes": [{"code": code, "subsystem": sub} for code, sub in nodes],
            "edges": [
                {
                    "source_code": e.source_code,
                    "target_code": e.target_code,
                    "source_subsystem": e.source_subsystem,
                    "target_subsystem": e.target_subsystem,
                    "relationship_type": e.relationship_type,
                    "confidence": e.confidence,
                    "explanation": e.explanation,
                }
                for e in KNOWN_DEPENDENCY_EDGES
            ],
        }

    @router.get("/api/evaluation/run")
    async def run_evaluation(
        seed: int = Query(default=42, ge=0, le=999999),
        duration_sec: float = Query(default=30.0, ge=10.0, le=120.0),
    ):
        return run_full_evaluation(seed=seed, duration_sec=duration_sec)

    @router.post("/api/simulation/start", dependencies=[Depends(require_api_token)])
    async def start_simulation():
        sim_manager.start()
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/pause", dependencies=[Depends(require_api_token)])
    async def pause_simulation():
        sim_manager.pause()
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/resume", dependencies=[Depends(require_api_token)])
    async def resume_simulation():
        sim_manager.resume()
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/reset", dependencies=[Depends(require_api_token)])
    async def reset_simulation(req: Optional[ScenarioRequest] = None):
        scenario_id = req.scenario_id if req else sim_manager.scenario_id
        seed = req.seed if req else sim_manager.seed
        if sim_manager.get_scenario(scenario_id) is None:
            raise HTTPException(status_code=400, detail=f"Unknown scenario_id: {scenario_id}")
        packet = sim_manager.reset(scenario_id=scenario_id, seed=seed)
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/speed", dependencies=[Depends(require_api_token)])
    async def set_simulation_speed(req: SpeedRequest):
        sim_manager.set_speed(req.speed_multiplier)
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/inject-fault", dependencies=[Depends(require_api_token)])
    async def inject_fault(req: FaultRequest):
        if not sim_manager.inject_fault(req.fault_type):
            raise HTTPException(status_code=400, detail=f"Unknown fault_type: {req.fault_type}")
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/simulation/clear-fault", dependencies=[Depends(require_api_token)])
    async def clear_fault(req: FaultRequest):
        sim_manager.clear_fault(req.fault_type)
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/pilot/mode", dependencies=[Depends(require_api_token)])
    async def set_pilot_mode(req: PilotModeRequest):
        sim_manager.set_pilot_mode(req.mode)
        packet = sim_manager.get_live_packet()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.post("/api/ai/ask")
    async def ask_ai(req: AIQuestionRequest):
        result = await sim_manager.ai_assistant.answer_question(
            question=req.question,
            frame=sim_manager.latest_frame,
            correlation=sim_manager.latest_correlation,
            pilot=sim_manager.latest_pilot,
            prediction=sim_manager.latest_prediction,
            timeline=sim_manager.get_timeline(),
        )
        sim_manager.db.save_ai_explanation(
            session_id=sim_manager.session_id,
            question=req.question,
            answer=result["answer"],
            mode=result["mode"],
        )
        return result

    @router.get("/api/knowledge-base/documents")
    async def list_kb_documents():
        return [
            {
                "document_name": d.document_name,
                "aircraft_model": d.aircraft_model,
                "file_type": d.file_type,
                "page_count": d.page_count,
                "chunk_count": d.chunk_count,
                "source_label": d.source_label,
            }
            for d in sim_manager.kb.list_documents()
        ]

    @router.get("/api/knowledge-base/search")
    async def search_kb(
        q: str = Query(..., min_length=1, max_length=300),
        aircraft_model: Optional[str] = Query(default=None),
    ):
        return [c.model_dump() for c in sim_manager.kb.search(q, top_k=5, aircraft_model=aircraft_model)]

    @router.post("/api/knowledge-base/upload", dependencies=[Depends(require_api_token)])
    async def upload_kb_document(
        file: UploadFile = File(...),
        aircraft_model: str = Form(default="Research Twin-Turboprop (Synthetic)"),
    ):
        if not file.filename:
            raise HTTPException(status_code=400, detail="Missing filename.")
        content = await file.read()
        try:
            meta = sim_manager.kb.ingest_bytes(
                filename=file.filename,
                content=content,
                aircraft_model=aircraft_model,
                source_label="User Uploaded Reference",
            )
            sim_manager.db.save_document_metadata(
                document_name=meta.document_name,
                aircraft_model=meta.aircraft_model,
                file_type=meta.file_type,
                page_count=meta.page_count,
                chunk_count=meta.chunk_count,
                source_label=meta.source_label,
            )
            return meta.__dict__
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.get("/api/sessions")
    async def list_sessions():
        return sim_manager.db.list_sessions()

    @router.get("/api/sessions/{session_id}/events")
    async def get_session_events(session_id: str):
        session = sim_manager.db.get_session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")
        return {
            "session": session,
            "faults": sim_manager.db.get_session_faults(session_id),
            "timeline": sim_manager.db.get_session_timeline(session_id),
        }

    @router.post("/api/sessions/{session_id}/replay", dependencies=[Depends(require_api_token)])
    async def replay_session(session_id: str):
        session = sim_manager.db.get_session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")
        packet = sim_manager.reset(scenario_id=session["scenario_id"], seed=session["seed"])
        sim_manager.start()
        await ws_manager.broadcast_json(packet.model_dump(mode="json"))
        return packet

    @router.get("/api/sessions/{session_id}/snapshots")
    async def get_session_snapshots(session_id: str, limit: int = Query(default=300, ge=1, le=600)):
        session = sim_manager.db.get_session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")
        return {
            "session": session,
            "snapshots": sim_manager.db.get_session_snapshots(session_id, limit=limit),
            "timeline": sim_manager.db.get_session_timeline(session_id),
        }

    @router.get("/api/sessions/{session_id}/export")
    async def export_session(
        session_id: str,
        fmt: str = Query(default="json", pattern="^(json|csv|pdf)$"),
    ):
        session = sim_manager.db.get_session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")
        if fmt == "pdf":
            pdf_bytes = build_after_action_pdf(
                session=session,
                faults=sim_manager.db.get_session_faults(session_id),
                timeline=sim_manager.db.get_session_timeline(session_id),
            )
            return Response(
                content=pdf_bytes,
                media_type="application/pdf",
                headers={"Content-Disposition": f'attachment; filename="aeronivara_{session_id}.pdf"'},
            )
        if fmt == "csv":
            csv_data = sim_manager.db.export_session_csv(session_id)
            return PlainTextResponse(
                content=csv_data,
                media_type="text/csv",
                headers={"Content-Disposition": f'attachment; filename="aeronivara_{session_id}.csv"'},
            )
        json_data = sim_manager.db.export_session_json(session_id)
        return PlainTextResponse(
            content=json_data,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="aeronivara_{session_id}.json"'},
        )

    @router.websocket("/ws/telemetry")
    async def telemetry_websocket(websocket: WebSocket):
        origin = websocket.headers.get("origin")
        if origin and origin not in settings.cors_origins_list:
            await websocket.close(code=1008)
            return
        await ws_manager.connect(websocket)
        try:
            await websocket.send_json(sim_manager.get_live_packet().model_dump(mode="json"))
            while True:
                # Keep socket open; client may send ping
                await websocket.receive_text()
        except WebSocketDisconnect:
            ws_manager.disconnect(websocket)
        except Exception:
            ws_manager.disconnect(websocket)

    return router
