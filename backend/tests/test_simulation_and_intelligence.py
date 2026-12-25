"""Comprehensive unit and integration tests for AeroNivara simulation and intelligence modules."""

from pathlib import Path
import asyncio
import pytest

from app.core.models import FaultSeverity, PilotResponsivenessState
from app.database.db import DatabaseRepository
from app.knowledge_base.kb import EmergencyKnowledgeBase, sanitize_filename
from app.simulation.base import SCENARIOS
from app.simulation.manager import SimulationManager


@pytest.fixture()
def sim_manager(tmp_path: Path) -> SimulationManager:
    db_path = tmp_path / "test_aeronivara.db"
    db = DatabaseRepository(database_url=f"sqlite:///{db_path.as_posix()}")
    return SimulationManager(db=db)


def test_normal_flight_no_false_alerts(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="normal_flight", seed=42)
    sim_manager.start()
    for _ in range(12):
        packet = sim_manager.tick()

    assert packet.telemetry.sim_time_sec == pytest.approx(6.0, abs=0.01)
    assert packet.correlation.active_faults == []
    assert packet.correlation.overall_severity == FaultSeverity.LOW
    assert packet.pilot.responsiveness_state == PilotResponsivenessState.NORMAL
    assert packet.prediction.risk_progression == "stable"


def test_deterministic_repeatability_and_reset(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="engine_abnormality", seed=123)
    sim_manager.start()
    for _ in range(14):
        p1 = sim_manager.tick()

    alt1 = p1.telemetry.parameters["altitude_ft"].value
    temp1 = p1.telemetry.parameters["engine_temp_c"].value

    # Reset with same scenario & seed must reproduce identical telemetry
    sim_manager.reset(scenario_id="engine_abnormality", seed=123)
    assert sim_manager.latest_frame.sim_time_sec == 0.0
    assert sim_manager.latest_correlation.active_faults == []

    sim_manager.start()
    for _ in range(14):
        p2 = sim_manager.tick()

    assert p2.telemetry.parameters["altitude_ft"].value == alt1
    assert p2.telemetry.parameters["engine_temp_c"].value == temp1


def test_injected_fault_detection_and_clear(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="normal_flight", seed=7)
    assert sim_manager.inject_fault("hydraulic_pressure_loss")
    sim_manager.start()
    for _ in range(14):
        packet = sim_manager.tick()

    codes = [f.code for f in packet.correlation.active_faults]
    assert "HYD_LOW_PRESSURE" in codes
    assert "hydraulic" in packet.correlation.affected_subsystems

    assert sim_manager.clear_fault("hydraulic_pressure_loss")
    for _ in range(20):
        packet = sim_manager.tick()
    assert "HYD_LOW_PRESSURE" not in [f.code for f in packet.correlation.active_faults]


def test_multiple_simultaneous_failures_and_dependency_graph(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="multiple_simultaneous_failures", seed=42)
    sim_manager.start()
    for _ in range(34):  # advance to t=17s
        packet = sim_manager.tick()

    codes = [f.code for f in packet.correlation.active_faults]
    assert "ELEC_BUS_DROP" in codes
    assert "ENG_OVERTEMP" in codes
    assert "NAV_SENSOR_UNAVAILABLE" in codes

    # Supported dependency: ELEC_BUS_DROP -> NAV_SENSOR_UNAVAILABLE
    supported = [
        r
        for r in packet.correlation.relationships
        if r.is_supported_by_model
        and {r.source_fault_code, r.target_fault_code} == {"ELEC_BUS_DROP", "NAV_SENSOR_UNAVAILABLE"}
    ]
    assert len(supported) == 1
    assert supported[0].relationship_type == "supported_dependency"


def test_unsupported_relationship_not_invented(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="normal_flight", seed=9)
    sim_manager.inject_fault("hydraulic_pressure_loss")
    sim_manager.inject_fault("comm_loss")
    sim_manager.start()
    for _ in range(16):
        packet = sim_manager.tick()

    codes = {f.code for f in packet.correlation.active_faults}
    assert {"HYD_LOW_PRESSURE", "COMM_LOSS"}.issubset(codes)

    rel = [
        r
        for r in packet.correlation.relationships
        if {r.source_fault_code, r.target_fault_code} == {"HYD_LOW_PRESSURE", "COMM_LOSS"}
    ]
    assert len(rel) == 1
    assert rel[0].is_supported_by_model is False
    assert rel[0].relationship_type == "unknown"


def test_sensor_failure_distinguished_from_confirmed_fault(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="sensor_failure", seed=42)
    sim_manager.start()
    for _ in range(24):  # t=12s
        packet = sim_manager.tick()

    conflict_faults = [f for f in packet.correlation.active_faults if f.code == "SENSOR_IAS_CONFLICT"]
    assert len(conflict_faults) == 1
    assert conflict_faults[0].confirmed is False
    assert conflict_faults[0].is_sensor_fault is True
    assert len(packet.correlation.conflicting_telemetry) >= 1
    assert len(packet.correlation.unknown_information) >= 1


def test_pilot_responsiveness_requires_sustained_window(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="pilot_incapacitation", seed=42)
    sim_manager.start()
    # Early ticks before confirmation window should not falsely mark UNRESPONSIVE_SIMULATED
    for _ in range(12):  # t=6.0s
        early = sim_manager.tick()
    assert early.pilot.responsiveness_state != PilotResponsivenessState.UNRESPONSIVE_SIMULATED

    # Advance through sustained confirmation window
    for _ in range(28):  # t=20.0s
        late = sim_manager.tick()
    assert late.pilot.responsiveness_state == PilotResponsivenessState.UNRESPONSIVE_SIMULATED
    assert late.pilot.alert_active is True
    assert "medical diagnosis" in late.pilot.disclaimer.lower()


def test_predictive_engine_detects_engine_anomaly(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="engine_abnormality", seed=42)
    sim_manager.start()
    for _ in range(28):
        packet = sim_manager.tick()

    assert packet.prediction.is_anomalous is True
    assert packet.prediction.anomaly_score > 0.5
    assert len(packet.prediction.contributing_parameters) >= 1
    assert "synthetic" in packet.prediction.uncertainty_note.lower()


def test_knowledge_base_citations_and_security(tmp_path: Path):
    kb = EmergencyKnowledgeBase(seed_dir=Path(__file__).resolve().parents[2] / "knowledge_base")
    docs = kb.list_documents()
    assert len(docs) >= 3

    citations = kb.search("engine overtemperature oil pressure", top_k=2)
    assert len(citations) >= 1
    assert citations[0].page_number >= 1

    assert sanitize_filename("../../etc/passwd.txt") == "passwd.txt"
    with pytest.raises(ValueError):
        kb.ingest_bytes("malware.exe", b"MZ...", aircraft_model="Test")


def test_ai_fallback_offline_and_grounded(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="electrical_failure", seed=42)
    sim_manager.start()
    for _ in range(24):
        sim_manager.tick()

    result = asyncio.run(
        sim_manager.ai_assistant.answer_question(
            question="Are multiple failures connected?",
            frame=sim_manager.latest_frame,
            correlation=sim_manager.latest_correlation,
            pilot=sim_manager.latest_pilot,
            prediction=sim_manager.latest_prediction,
            timeline=sim_manager.get_timeline(),
        )
    )
    assert result["mode"] == "deterministic_grounded"
    assert "ELEC_BUS_DROP" in result["answer"]
    assert "NAV_SENSOR_UNAVAILABLE" in result["answer"]


def test_database_sessions_replay_and_export(sim_manager: SimulationManager):
    sim_manager.reset(scenario_id="engine_abnormality", seed=77)
    first_session = sim_manager.session_id
    sim_manager.start()
    for _ in range(32):
        sim_manager.tick()

    sessions = sim_manager.db.list_sessions()
    assert any(s["session_id"] == first_session for s in sessions)

    json_export = sim_manager.db.export_session_json(first_session)
    assert "ENG_OVERTEMP" in json_export

    csv_export = sim_manager.db.export_session_csv(first_session)
    assert "event_id,sim_time_sec,category" in csv_export
