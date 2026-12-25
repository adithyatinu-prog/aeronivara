"""Lightweight pure-Python PDF generator for AeroNivara after-action reports.

Produces a valid multi-page PDF 1.4 document with zero external dependencies.
"""

from typing import Any, Dict, List


def _escape_pdf_text(text: str) -> str:
    safe = text.encode("latin-1", errors="replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_line(line: str, width: int = 92) -> List[str]:
    if len(line) <= width:
        return [line]
    words = line.split(" ")
    wrapped: List[str] = []
    cur = ""
    for w in words:
        candidate = f"{cur} {w}".strip()
        if len(candidate) <= width:
            cur = candidate
        else:
            if cur:
                wrapped.append(cur)
            cur = w[:width]
    if cur:
        wrapped.append(cur)
    return wrapped or [""]


def build_after_action_pdf(
    session: Dict[str, Any],
    faults: List[Dict[str, Any]],
    timeline: List[Dict[str, Any]],
) -> bytes:
    """Build a valid PDF after-action report for a simulation session."""
    raw_lines: List[str] = [
        "AERONIVARA - AFTER-ACTION SIMULATION REPORT",
        "===========================================",
        "NOTICE: Research simulation prototype only. Not for operational flight use.",
        "",
        f"Session ID:        {session.get('session_id', 'unknown')}",
        f"Scenario:          {session.get('scenario_name', 'unknown')} ({session.get('scenario_id', '')})",
        f"Deterministic Seed:{session.get('seed', '')}",
        f"Simulator Backend: {session.get('simulator_backend', 'unknown')}",
        f"Started At (UTC):  {session.get('started_at', 'unknown')}",
        f"Ended At (UTC):    {session.get('ended_at', 'active')}",
        "",
        f"DETECTED FAULTS ({len(faults)})",
        "-------------------------------------------",
    ]
    if not faults:
        raw_lines.append("No abnormal conditions were detected during this session.")
    else:
        for f in faults:
            raw_lines.append(
                f"[t={f.get('sim_time_sec', 0):.1f}s] {f.get('fault_code')} "
                f"({str(f.get('severity', '')).upper()} | {f.get('subsystem')}) - {f.get('title')}"
            )
            if f.get("details"):
                raw_lines.append(f"  Evidence: {f['details']}")

    raw_lines.append("")
    raw_lines.append(f"EVENT TIMELINE ({len(timeline)} events)")
    raw_lines.append("-------------------------------------------")
    for ev in timeline[:120]:
        raw_lines.append(
            f"[t={ev.get('sim_time_sec', 0):.1f}s] ({ev.get('category')}/{ev.get('severity')}) "
            f"{ev.get('title')}: {ev.get('details', '')}"
        )

    lines: List[str] = []
    for line in raw_lines:
        lines.extend(_wrap_line(line, width=90))

    # Paginate (~48 lines per page)
    lines_per_page = 48
    pages = [lines[i : i + lines_per_page] for i in range(0, max(1, len(lines)), lines_per_page)]

    objects: List[bytes] = []
    # Obj 1: Catalog, Obj 2: Pages (placeholder), Obj 3: Font
    objects.append(b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n")
    objects.append(b"")  # placeholder for obj 2
    objects.append(b"3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj\n")

    page_obj_nums: List[int] = []
    for page_lines in pages:
        content_parts = ["BT /F1 9 Tf 42 750 Td 13 TL"]
        for pl in page_lines:
            content_parts.append(f"({_escape_pdf_text(pl)}) Tj T*")
        content_parts.append("ET")
        stream_data = "\n".join(content_parts).encode("latin-1", errors="replace")

        content_num = len(objects) + 1
        objects.append(
            f"{content_num} 0 obj << /Length {len(stream_data)} >> stream\n".encode("ascii")
            + stream_data
            + b"\nendstream endobj\n"
        )

        page_num = len(objects) + 1
        page_obj_nums.append(page_num)
        objects.append(
            f"{page_num} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_num} 0 R >> endobj\n".encode("ascii")
        )

    kids = " ".join(f"{n} 0 R" for n in page_obj_nums)
    objects[1] = f"2 0 obj << /Type /Pages /Kids [{kids}] /Count {len(page_obj_nums)} >> endobj\n".encode("ascii")

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_offset = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    out.extend(
        f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)
