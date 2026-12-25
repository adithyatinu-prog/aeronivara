"""SQLAlchemy ORM models for AeroNivara persistence."""

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import declarative_base

Base = declarative_base()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SimulationSessionRecord(Base):
    __tablename__ = "simulation_sessions"

    session_id = Column(String(64), primary_key=True)
    scenario_id = Column(String(64), nullable=False)
    scenario_name = Column(String(128), nullable=False)
    seed = Column(Integer, nullable=False)
    simulator_backend = Column(String(64), nullable=False)
    started_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    ended_at = Column(DateTime(timezone=True), nullable=True)


class TelemetrySnapshotRecord(Base):
    __tablename__ = "telemetry_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    sim_time_sec = Column(Float, nullable=False)
    payload_json = Column(Text, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class FaultEventRecord(Base):
    __tablename__ = "fault_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(String(64), unique=True, nullable=False)
    session_id = Column(String(64), index=True, nullable=False)
    fault_code = Column(String(64), nullable=False)
    subsystem = Column(String(64), nullable=False)
    severity = Column(String(32), nullable=False)
    title = Column(String(200), nullable=False)
    details = Column(Text, nullable=False)
    sim_time_sec = Column(Float, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class TimelineEventRecord(Base):
    __tablename__ = "timeline_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(String(64), unique=True, nullable=False)
    session_id = Column(String(64), index=True, nullable=False)
    category = Column(String(32), nullable=False)
    severity = Column(String(32), nullable=False)
    title = Column(String(200), nullable=False)
    details = Column(Text, nullable=False)
    subsystem = Column(String(64), nullable=True)
    sim_time_sec = Column(Float, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class AIExplanationRecord(Base):
    __tablename__ = "ai_explanations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    mode = Column(String(64), nullable=False)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class DocumentMetadataRecord(Base):
    __tablename__ = "document_metadata"

    document_name = Column(String(255), primary_key=True)
    aircraft_model = Column(String(128), nullable=False)
    file_type = Column(String(16), nullable=False)
    page_count = Column(Integer, nullable=False)
    chunk_count = Column(Integer, nullable=False)
    source_label = Column(String(128), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class UserSettingRecord(Base):
    __tablename__ = "user_settings"

    key = Column(String(64), primary_key=True)
    value = Column(Text, nullable=False)
