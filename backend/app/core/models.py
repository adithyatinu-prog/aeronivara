"""Core Pydantic data models shared across AeroNivara modules."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ParameterStatus(str, Enum):
    NORMAL = "normal"
    WARNING = "warning"
    ABNORMAL = "abnormal"
    UNAVAILABLE = "unavailable"
    UNKNOWN = "unknown"


class FlightPhase(str, Enum):
    PREFLIGHT = "preflight"
    TAKEOFF = "takeoff"
    CLIMB = "climb"
    CRUISE = "cruise"
    DESCENT = "descent"
    APPROACH = "approach"
    LANDING = "landing"


class FaultSeverity(str, Enum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    CRITICAL = "critical"


class PilotResponsivenessState(str, Enum):
    NORMAL = "normal"
    DELAYED = "delayed"
    DEGRADED = "degraded"
    UNRESPONSIVE_SIMULATED = "unresponsive_simulated"


class TelemetryParameter(BaseModel):
    name: str
    value: Optional[float | str | bool] = None
    unit: str
    status: ParameterStatus = ParameterStatus.NORMAL
    timestamp: datetime = Field(default_factory=utc_now)
    source: str = "sim_adapter"
    note: Optional[str] = None


class TelemetryFrame(BaseModel):
    session_id: str
    sim_time_sec: float
    timestamp: datetime = Field(default_factory=utc_now)
    simulator_backend: str = "deterministic_internal"
    aircraft_model: str = "Research Twin-Turboprop (Illustrative)"
    flight_phase: FlightPhase = FlightPhase.CRUISE
    parameters: Dict[str, TelemetryParameter]


class ActiveFault(BaseModel):
    fault_id: str
    code: str
    title: str
    subsystem: str
    severity: FaultSeverity
    detected_at_sim_sec: float
    detected_at_utc: datetime = Field(default_factory=utc_now)
    confirmed: bool = True
    is_sensor_fault: bool = False
    evidence: List[str] = Field(default_factory=list)
    description: str


class FaultRelationship(BaseModel):
    source_fault_code: str
    target_fault_code: str
    source_subsystem: str
    target_subsystem: str
    relationship_type: str  # "supported_dependency", "possible_cascade", "unknown"
    confidence: float = Field(ge=0.0, le=1.0)
    explanation: str
    is_supported_by_model: bool


class AlertGroup(BaseModel):
    group_id: str
    root_subsystem: str
    root_fault_code: Optional[str] = None
    priority_rank: int = 1
    priority_score: float = 0.0
    highest_severity: FaultSeverity = FaultSeverity.LOW
    summary: str
    faults: List[ActiveFault] = Field(default_factory=list)


class CorrelationReport(BaseModel):
    active_faults: List[ActiveFault] = Field(default_factory=list)
    affected_subsystems: List[str] = Field(default_factory=list)
    relationships: List[FaultRelationship] = Field(default_factory=list)
    alert_groups: List[AlertGroup] = Field(default_factory=list)
    potential_consequences: List[str] = Field(default_factory=list)
    unknown_information: List[str] = Field(default_factory=list)
    conflicting_telemetry: List[str] = Field(default_factory=list)
    overall_severity: FaultSeverity = FaultSeverity.LOW
    summary: str = "All simulated subsystems operating within normal parameters."


class PilotMonitorState(BaseModel):
    response_delay_sec: float = 1.2
    interaction_frequency_per_min: float = 12.0
    missed_acknowledgements: int = 0
    consecutive_missed: int = 0
    workload_level: float = Field(default=0.25, ge=0.0, le=1.0)
    responsiveness_state: PilotResponsivenessState = PilotResponsivenessState.NORMAL
    alert_active: bool = False
    alert_reason: Optional[str] = None
    disclaimer: str = (
        "Simulated pilot responsiveness indicator only. "
        "Does not perform medical diagnosis or biometric measurement."
    )


class PredictionReport(BaseModel):
    anomaly_score: float = Field(default=0.0, ge=0.0, le=1.0)
    is_anomalous: bool = False
    risk_progression: str = "stable"
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    uncertainty_note: str = (
        "Research indicator trained on synthetic simulation baseline; "
        "not validated for operational aircraft safety."
    )
    contributing_parameters: List[Dict[str, Any]] = Field(default_factory=list)
    trends: List[str] = Field(default_factory=list)
    model_name: str = "IsolationForest + LinearTrend (Synthetic Baseline)"


class Citation(BaseModel):
    document_name: str
    aircraft_model: str
    page_number: int
    section: str
    excerpt: str
    score: float


class DecisionSupportBrief(BaseModel):
    situation_summary: str
    confirmed_abnormalities: List[str] = Field(default_factory=list)
    possible_relationships: List[str] = Field(default_factory=list)
    affected_systems: List[str] = Field(default_factory=list)
    relevant_references: List[Citation] = Field(default_factory=list)
    available_information: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    uncertainty_statements: List[str] = Field(default_factory=list)
    crew_attention_areas: List[str] = Field(default_factory=list)
    safety_notice: str = (
        "SIMULATED RESEARCH DECISION SUPPORT ONLY. "
        "No flight-control commands are issued. Crew and approved aircraft procedures remain authoritative."
    )


class TimelineEvent(BaseModel):
    event_id: str
    sim_time_sec: float
    timestamp: datetime = Field(default_factory=utc_now)
    category: str  # "simulation", "fault", "correlation", "pilot", "prediction", "ai"
    severity: str = "info"
    title: str
    details: str
    subsystem: Optional[str] = None


class SimulationStatus(BaseModel):
    session_id: str
    running: bool
    paused: bool
    speed_multiplier: float
    scenario_id: str
    scenario_name: str
    seed: int
    sim_time_sec: float
    simulator_backend: str
    jsbsim_available: bool
    ollama_available: bool


class LiveStatePacket(BaseModel):
    status: SimulationStatus
    telemetry: TelemetryFrame
    correlation: CorrelationReport
    pilot: PilotMonitorState
    prediction: PredictionReport
    decision_support: DecisionSupportBrief
    recent_events: List[TimelineEvent] = Field(default_factory=list)
