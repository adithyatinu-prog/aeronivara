"""SQLite database repository and export utilities."""

import csv
import io
import json
from typing import Any, Dict, List, Optional
from sqlalchemy import create_engine, desc
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.models import ActiveFault, TelemetryFrame, TimelineEvent
from app.database.models import (
    AIExplanationRecord,
    Base,
    DocumentMetadataRecord,
    FaultEventRecord,
    SimulationSessionRecord,
    TelemetrySnapshotRecord,
    TimelineEventRecord,
    UserSettingRecord,
    _utcnow,
)


class DatabaseRepository:
    """Encapsulates SQLite persistence for simulation sessions, events, and exports."""

    def __init__(self, database_url: Optional[str] = None) -> None:
        url = database_url or settings.database_url
        connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
        self._engine = create_engine(url, connect_args=connect_args)
        Base.metadata.create_all(bind=self._engine)
        self._session_factory = sessionmaker(autocommit=False, autoflush=False, bind=self._engine)

    def create_session(
        self,
        session_id: str,
        scenario_id: str,
        scenario_name: str,
        seed: int,
        simulator_backend: str,
    ) -> None:
        with self._session_factory() as db:
            existing = db.get(SimulationSessionRecord, session_id)
            if existing is None:
                db.add(
                    SimulationSessionRecord(
                        session_id=session_id,
                        scenario_id=scenario_id,
                        scenario_name=scenario_name,
                        seed=seed,
                        simulator_backend=simulator_backend,
                    )
                )
                db.commit()

    def end_session(self, session_id: str) -> None:
        with self._session_factory() as db:
            rec = db.get(SimulationSessionRecord, session_id)
            if rec is not None and rec.ended_at is None:
                rec.ended_at = _utcnow()
                db.commit()

    def save_telemetry_snapshot(self, frame: TelemetryFrame) -> None:
        with self._session_factory() as db:
            db.add(
                TelemetrySnapshotRecord(
                    session_id=frame.session_id,
                    sim_time_sec=frame.sim_time_sec,
                    payload_json=frame.model_dump_json(),
                )
            )
            db.commit()

    def save_fault_event(self, session_id: str, fault: ActiveFault) -> None:
        event_id = f"{session_id}_{fault.fault_id}"
        with self._session_factory() as db:
            if db.query(FaultEventRecord).filter_by(event_id=event_id).first() is None:
                db.add(
                    FaultEventRecord(
                        event_id=event_id,
                        session_id=session_id,
                        fault_code=fault.code,
                        subsystem=fault.subsystem,
                        severity=fault.severity.value,
                        title=fault.title,
                        details="; ".join(fault.evidence),
                        sim_time_sec=fault.detected_at_sim_sec,
                    )
                )
                db.commit()

    def save_timeline_event(self, session_id: str, event: TimelineEvent) -> None:
        with self._session_factory() as db:
            if db.query(TimelineEventRecord).filter_by(event_id=event.event_id).first() is None:
                db.add(
                    TimelineEventRecord(
                        event_id=event.event_id,
                        session_id=session_id,
                        category=event.category,
                        severity=event.severity,
                        title=event.title,
                        details=event.details,
                        subsystem=event.subsystem,
                        sim_time_sec=event.sim_time_sec,
                    )
                )
                db.commit()

    def save_ai_explanation(self, session_id: str, question: str, answer: str, mode: str) -> None:
        with self._session_factory() as db:
            db.add(
                AIExplanationRecord(
                    session_id=session_id,
                    question=question,
                    answer=answer,
                    mode=mode,
                )
            )
            db.commit()

    def save_document_metadata(
        self,
        document_name: str,
        aircraft_model: str,
        file_type: str,
        page_count: int,
        chunk_count: int,
        source_label: str,
    ) -> None:
        with self._session_factory() as db:
            rec = db.get(DocumentMetadataRecord, document_name)
            if rec is None:
                rec = DocumentMetadataRecord(
                    document_name=document_name,
                    aircraft_model=aircraft_model,
                    file_type=file_type,
                    page_count=page_count,
                    chunk_count=chunk_count,
                    source_label=source_label,
                )
                db.add(rec)
            else:
                rec.aircraft_model = aircraft_model
                rec.file_type = file_type
                rec.page_count = page_count
                rec.chunk_count = chunk_count
                rec.source_label = source_label
            db.commit()

    def set_setting(self, key: str, value: str) -> None:
        with self._session_factory() as db:
            rec = db.get(UserSettingRecord, key)
            if rec is None:
                db.add(UserSettingRecord(key=key, value=value))
            else:
                rec.value = value
            db.commit()

    def get_setting(self, key: str, default: Optional[str] = None) -> Optional[str]:
        with self._session_factory() as db:
            rec = db.get(UserSettingRecord, key)
            return rec.value if rec is not None else default

    def list_sessions(self, limit: int = 30) -> List[Dict[str, Any]]:
        with self._session_factory() as db:
            rows = (
                db.query(SimulationSessionRecord)
                .order_by(desc(SimulationSessionRecord.started_at))
                .limit(limit)
                .all()
            )
            return [
                {
                    "session_id": r.session_id,
                    "scenario_id": r.scenario_id,
                    "scenario_name": r.scenario_name,
                    "seed": r.seed,
                    "simulator_backend": r.simulator_backend,
                    "started_at": r.started_at.isoformat() if r.started_at else None,
                    "ended_at": r.ended_at.isoformat() if r.ended_at else None,
                }
                for r in rows
            ]

    def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        with self._session_factory() as db:
            r = db.get(SimulationSessionRecord, session_id)
            if r is None:
                return None
            return {
                "session_id": r.session_id,
                "scenario_id": r.scenario_id,
                "scenario_name": r.scenario_name,
                "seed": r.seed,
                "simulator_backend": r.simulator_backend,
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "ended_at": r.ended_at.isoformat() if r.ended_at else None,
            }

    def get_session_timeline(self, session_id: str) -> List[Dict[str, Any]]:
        with self._session_factory() as db:
            rows = (
                db.query(TimelineEventRecord)
                .filter_by(session_id=session_id)
                .order_by(TimelineEventRecord.sim_time_sec, TimelineEventRecord.id)
                .all()
            )
            return [
                {
                    "event_id": r.event_id,
                    "sim_time_sec": r.sim_time_sec,
                    "category": r.category,
                    "severity": r.severity,
                    "title": r.title,
                    "details": r.details,
                    "subsystem": r.subsystem,
                    "timestamp": r.timestamp.isoformat() if r.timestamp else None,
                }
                for r in rows
            ]

    def get_session_faults(self, session_id: str) -> List[Dict[str, Any]]:
        with self._session_factory() as db:
            rows = (
                db.query(FaultEventRecord)
                .filter_by(session_id=session_id)
                .order_by(FaultEventRecord.sim_time_sec, FaultEventRecord.id)
                .all()
            )
            return [
                {
                    "event_id": r.event_id,
                    "fault_code": r.fault_code,
                    "subsystem": r.subsystem,
                    "severity": r.severity,
                    "title": r.title,
                    "details": r.details,
                    "sim_time_sec": r.sim_time_sec,
                    "timestamp": r.timestamp.isoformat() if r.timestamp else None,
                }
                for r in rows
            ]

    def get_session_snapshots(self, session_id: str, limit: int = 300) -> List[Dict[str, Any]]:
        with self._session_factory() as db:
            rows = (
                db.query(TelemetrySnapshotRecord)
                .filter_by(session_id=session_id)
                .order_by(TelemetrySnapshotRecord.sim_time_sec, TelemetrySnapshotRecord.id)
                .limit(limit)
                .all()
            )
            results: List[Dict[str, Any]] = []
            for r in rows:
                try:
                    results.append(json.loads(r.payload_json))
                except Exception:
                    continue
            return results

    def export_session_json(self, session_id: str) -> str:
        payload = {
            "session": self.get_session(session_id),
            "faults": self.get_session_faults(session_id),
            "timeline": self.get_session_timeline(session_id),
        }
        return json.dumps(payload, indent=2)

    def export_session_csv(self, session_id: str) -> str:
        events = self.get_session_timeline(session_id)
        output = io.StringIO()
        writer = csv.DictWriter(
            output,
            fieldnames=["event_id", "sim_time_sec", "category", "severity", "subsystem", "title", "details", "timestamp"],
        )
        writer.writeheader()
        for ev in events:
            writer.writerow(ev)
        return output.getvalue()
