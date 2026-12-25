"""Alert prioritisation and grouping engine.

Reduces alert flood by grouping causally supported downstream faults under
their root-cause fault while guaranteeing that NO active fault is ever hidden.
"""

from typing import Dict, List

from app.core.models import ActiveFault, AlertGroup, FaultRelationship, FaultSeverity


SEVERITY_WEIGHT = {
    FaultSeverity.LOW: 10.0,
    FaultSeverity.MODERATE: 35.0,
    FaultSeverity.HIGH: 70.0,
    FaultSeverity.CRITICAL: 100.0,
}


def build_alert_groups(
    faults: List[ActiveFault],
    relationships: List[FaultRelationship],
) -> List[AlertGroup]:
    """Group active faults by supported root cause or subsystem, ordered by priority."""
    if not faults:
        return []

    by_code: Dict[str, ActiveFault] = {f.code: f for f in faults}
    parent_of: Dict[str, str] = {}

    # Link downstream target faults to upstream supported_dependency source
    for rel in relationships:
        if (
            rel.is_supported_by_model
            and rel.relationship_type == "supported_dependency"
            and rel.source_fault_code in by_code
            and rel.target_fault_code in by_code
            and rel.target_fault_code not in parent_of
        ):
            parent_of[rel.target_fault_code] = rel.source_fault_code

    def find_root(code: str) -> str:
        seen = set()
        cur = code
        while cur in parent_of and cur not in seen:
            seen.add(cur)
            cur = parent_of[cur]
        return cur

    buckets: Dict[str, List[ActiveFault]] = {}
    for fault in faults:
        root_code = find_root(fault.code)
        buckets.setdefault(root_code, []).append(fault)

    groups: List[AlertGroup] = []
    for root_code, group_faults in buckets.items():
        root_fault = by_code.get(root_code, group_faults[0])
        ordered = sorted(
            group_faults,
            key=lambda f: (
                -SEVERITY_WEIGHT[f.severity],
                0 if f.confirmed else 1,
                f.detected_at_sim_sec,
            ),
        )
        highest_sev = max(ordered, key=lambda f: SEVERITY_WEIGHT[f.severity]).severity
        confirmed_bonus = 10.0 if any(f.confirmed for f in ordered) else 0.0
        score = SEVERITY_WEIGHT[highest_sev] + confirmed_bonus + min(20.0, 4.0 * (len(ordered) - 1))

        if len(ordered) == 1:
            summary = f"{ordered[0].title} ({ordered[0].subsystem})"
        else:
            related_names = ", ".join(f.code for f in ordered if f.code != root_fault.code)
            summary = (
                f"Root: {root_fault.code} with {len(ordered) - 1} related alert(s): {related_names}"
            )

        groups.append(
            AlertGroup(
                group_id=f"grp_{root_code.lower()}",
                root_subsystem=root_fault.subsystem,
                root_fault_code=root_fault.code,
                priority_score=round(score, 1),
                highest_severity=highest_sev,
                summary=summary,
                faults=ordered,
            )
        )

    groups.sort(key=lambda g: (-g.priority_score, g.root_fault_code or ""))
    for rank, grp in enumerate(groups, start=1):
        grp.priority_rank = rank
    return groups
