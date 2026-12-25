import React from 'react';
import { DependencyGraphView } from './DependencyGraphView';
import type { CorrelationReport, DecisionSupportBrief, PilotMonitorState, PredictionReport } from '../types/aeronivara';

interface Props {
  correlation: CorrelationReport;
  decisionSupport: DecisionSupportBrief;
  pilot: PilotMonitorState;
  prediction: PredictionReport;
}

const severityStyle = (sev: string) => {
  switch (sev) {
    case 'critical':
      return 'bg-red-500/15 text-red-300 border-red-500/40';
    case 'high':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'moderate':
      return 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30';
    default:
      return 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30';
  }
};

export const EmergencyIntelligencePanel: React.FC<Props> = ({
  correlation,
  decisionSupport,
  pilot,
  prediction,
}) => {
  return (
    <div className="flex flex-col gap-4">
      {/* Safety Notice */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
        {decisionSupport.safety_notice}
      </div>

      {/* Priority Alert Grouping (Never Hides Any Active Fault) */}
      {correlation.alert_groups && correlation.alert_groups.length > 0 && (
        <div className="panel-surface rounded-lg p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Prioritised Alert Groups ({correlation.alert_groups.length} group(s), {correlation.active_faults.length} active fault(s) shown)
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {correlation.alert_groups.map((grp) => (
              <div key={grp.group_id} className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    P{grp.priority_rank}: {grp.root_fault_code || grp.root_subsystem}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase ${severityStyle(grp.highest_severity)}`}>
                    {grp.highest_severity} (score {grp.priority_score})
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1">{grp.summary}</p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {grp.faults.map((f) => (
                    <span key={f.fault_id} className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono-telemetry text-slate-200">
                      {f.code}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Dependency Graph */}
      <DependencyGraphView correlation={correlation} />

      {/* Active Faults & Multi-Fault Correlation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="panel-surface rounded-lg p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Active Abnormalities & Evidence
            </h3>
            <span className={`px-2 py-0.5 rounded border text-[10px] uppercase font-semibold ${severityStyle(correlation.overall_severity)}`}>
              Overall: {correlation.overall_severity}
            </span>
          </div>
          <p className="text-xs text-slate-300">{correlation.summary}</p>

          {correlation.active_faults.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-800 rounded">
              No active abnormal conditions detected.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {correlation.active_faults.map((f) => (
                <div key={f.fault_id} className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">
                      {f.code} — {f.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] uppercase">
                        {f.confirmed ? 'Confirmed' : 'Unconfirmed'}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase ${severityStyle(f.severity)}`}>
                        {f.severity}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Subsystem: {f.subsystem} | Detected at t={f.detected_at_sim_sec.toFixed(1)}s
                  </div>
                  <ul className="mt-1.5 list-disc list-inside text-slate-300 space-y-0.5">
                    {f.evidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dependency Graph Relationships & Unknowns */}
        <div className="panel-surface rounded-lg p-3 flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Multi-Fault Relationships & Uncertainty
          </h3>
          {correlation.relationships.length === 0 ? (
            <div className="text-xs text-slate-400 py-3 border border-dashed border-slate-800 rounded text-center">
              Fewer than two active conditions; no pairwise relationships to evaluate.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {correlation.relationships.map((r, idx) => (
                <div key={idx} className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-telemetry font-semibold text-slate-200">
                      {r.source_fault_code} ↔ {r.target_fault_code}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                        r.is_supported_by_model
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'bg-purple-500/15 text-purple-300'
                      }`}
                    >
                      {r.is_supported_by_model ? `${r.relationship_type} (${Math.round(r.confidence * 100)}%)` : 'UNKNOWN / INDEPENDENT'}
                    </span>
                  </div>
                  <p className="text-slate-300 mt-1">{r.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {correlation.potential_consequences.length > 0 && (
            <div className="mt-1">
              <div className="text-[11px] font-semibold uppercase text-amber-300 mb-1">
                Possible Cascading Consequences (Model-Supported)
              </div>
              <ul className="text-xs text-slate-300 list-disc list-inside space-y-0.5">
                {correlation.potential_consequences.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {(correlation.unknown_information.length > 0 || correlation.conflicting_telemetry.length > 0) && (
            <div className="mt-1 rounded border border-purple-500/30 bg-purple-500/5 p-2 text-xs">
              <div className="font-semibold text-purple-300 text-[11px] uppercase mb-1">
                Missing / Conflicting Information
              </div>
              <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                {correlation.unknown_information.map((u, i) => (
                  <li key={`u-${i}`}>{u}</li>
                ))}
                {correlation.conflicting_telemetry.map((c, i) => (
                  <li key={`c-${i}`}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Decision Support, Pilot Monitoring, and Predictive Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="panel-surface rounded-lg p-3 text-xs flex flex-col gap-2">
          <h4 className="font-semibold uppercase tracking-wider text-cyan-400">
            Crew Attention Areas (Research)
          </h4>
          <ul className="list-disc list-inside text-slate-200 space-y-1">
            {decisionSupport.crew_attention_areas.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
          {decisionSupport.relevant_references.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-800">
              <div className="text-[11px] uppercase text-slate-400 font-semibold mb-1">
                Cited Reference Passages
              </div>
              {decisionSupport.relevant_references.map((ref, i) => (
                <div key={i} className="text-[11px] text-slate-300 mb-1.5">
                  <span className="text-cyan-300 font-medium">
                    {ref.document_name} (p.{ref.page_number}, {ref.section})
                  </span>
                  <p className="text-slate-400 line-clamp-2">{ref.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel-surface rounded-lg p-3 text-xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold uppercase tracking-wider text-cyan-400">
              Pilot Monitoring (Simulated)
            </h4>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                pilot.alert_active ? 'bg-red-500/15 text-red-300' : 'bg-cyan-500/15 text-cyan-300'
              }`}
            >
              {pilot.responsiveness_state}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono-telemetry">
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Response Delay</div>
              <div className="text-sm font-semibold">{pilot.response_delay_sec} s</div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Workload Index</div>
              <div className="text-sm font-semibold">{(pilot.workload_level * 100).toFixed(0)}%</div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Interactions / min</div>
              <div className="text-sm font-semibold">{pilot.interaction_frequency_per_min}</div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Missed Acks (Consec)</div>
              <div className="text-sm font-semibold">
                {pilot.missed_acknowledgements} ({pilot.consecutive_missed})
              </div>
            </div>
          </div>
          {pilot.alert_reason && (
            <div className="text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded p-2">
              {pilot.alert_reason}
            </div>
          )}
          <p className="text-[11px] text-slate-400">{pilot.disclaimer}</p>
        </div>

        <div className="panel-surface rounded-lg p-3 text-xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold uppercase tracking-wider text-cyan-400">
              Predictive Analysis (Synthetic)
            </h4>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                prediction.is_anomalous ? 'bg-amber-500/15 text-amber-300' : 'bg-cyan-500/15 text-cyan-300'
              }`}
            >
              {prediction.risk_progression}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono-telemetry">
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Anomaly Score</div>
              <div className="text-sm font-semibold">{(prediction.anomaly_score * 100).toFixed(1)}%</div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Confidence</div>
              <div className="text-sm font-semibold">{(prediction.confidence * 100).toFixed(0)}%</div>
            </div>
          </div>
          {prediction.contributing_parameters.length > 0 && (
            <div>
              <div className="text-[11px] text-slate-400 uppercase font-semibold mb-1">
                Contributing Parameters
              </div>
              <ul className="space-y-0.5 font-mono-telemetry text-[11px] text-slate-300">
                {prediction.contributing_parameters.map((cp) => (
                  <li key={cp.parameter}>
                    {cp.parameter}: {cp.current_value} (nominal {cp.nominal_mean}, z={cp.z_score})
                  </li>
                ))}
              </ul>
            </div>
          )}
          {prediction.trends.length > 0 && (
            <ul className="list-disc list-inside text-amber-300 text-[11px]">
              {prediction.trends.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-slate-400">{prediction.uncertainty_note}</p>
        </div>
      </div>
    </div>
  );
};
