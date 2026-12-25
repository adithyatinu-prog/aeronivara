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
      return 'bg-red-50 text-red-700 border-red-200';
    case 'high':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'moderate':
      return 'bg-yellow-50 text-yellow-800 border-yellow-200';
    default:
      return 'bg-blue-50 text-blue-700 border-blue-200';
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
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
        {decisionSupport.safety_notice}
      </div>

      {correlation.alert_groups && correlation.alert_groups.length > 0 && (
        <div className="panel-surface rounded-lg p-4 flex flex-col gap-2.5">
          <h3 className="text-xs font-semibold text-slate-900">
            Prioritised Alert Groups ({correlation.alert_groups.length} group(s), {correlation.active_faults.length} active fault(s) shown)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {correlation.alert_groups.map((grp) => (
              <div key={grp.group_id} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    P{grp.priority_rank}: {grp.root_fault_code || grp.root_subsystem}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${severityStyle(grp.highest_severity)}`}>
                    {grp.highest_severity} (score {grp.priority_score})
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{grp.summary}</p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {grp.faults.map((f) => (
                    <span key={f.fault_id} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono-telemetry text-slate-700">
                      {f.code}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <DependencyGraphView correlation={correlation} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="panel-surface rounded-lg p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">Active Abnormalities & Evidence</h3>
            <span className={`px-2 py-0.5 rounded border text-[10px] uppercase font-semibold ${severityStyle(correlation.overall_severity)}`}>
              Overall: {correlation.overall_severity}
            </span>
          </div>
          <p className="text-xs text-slate-600">{correlation.summary}</p>

          {correlation.active_faults.length === 0 ? (
            <div className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 rounded-md">
              No active abnormal conditions detected.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {correlation.active_faults.map((f) => (
                <div key={f.fault_id} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {f.code} — {f.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] uppercase font-medium">
                        {f.confirmed ? 'Confirmed' : 'Unconfirmed'}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${severityStyle(f.severity)}`}>
                        {f.severity}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Subsystem: {f.subsystem} · Detected at t={f.detected_at_sim_sec.toFixed(1)}s
                  </div>
                  <ul className="mt-1.5 list-disc list-inside text-slate-700 space-y-0.5">
                    {f.evidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel-surface rounded-lg p-4 flex flex-col gap-2.5">
          <h3 className="text-xs font-semibold text-slate-900">Multi-Fault Relationships & Uncertainty</h3>
          {correlation.relationships.length === 0 ? (
            <div className="text-xs text-slate-500 py-5 border border-dashed border-slate-200 rounded-md text-center">
              Fewer than two active conditions; no pairwise relationships to evaluate.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {correlation.relationships.map((r, idx) => (
                <div key={idx} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-telemetry font-semibold text-slate-900">
                      {r.source_fault_code} ↔ {r.target_fault_code}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${
                        r.is_supported_by_model
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {r.is_supported_by_model ? `${r.relationship_type} (${Math.round(r.confidence * 100)}%)` : 'UNKNOWN / INDEPENDENT'}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{r.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {correlation.potential_consequences.length > 0 && (
            <div className="mt-1">
              <div className="text-[11px] font-semibold text-amber-800 mb-1">
                Possible Cascading Consequences (Model-Supported)
              </div>
              <ul className="text-xs text-slate-700 list-disc list-inside space-y-0.5">
                {correlation.potential_consequences.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {(correlation.unknown_information.length > 0 || correlation.conflicting_telemetry.length > 0) && (
            <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
              <div className="font-semibold text-slate-800 text-[11px] mb-1">
                Missing / Conflicting Information
              </div>
              <ul className="list-disc list-inside text-slate-600 space-y-0.5">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="panel-surface rounded-lg p-4 text-xs flex flex-col gap-2">
          <h4 className="font-semibold text-slate-900">Crew Attention Areas</h4>
          <ul className="list-disc list-inside text-slate-700 space-y-1">
            {decisionSupport.crew_attention_areas.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
          {decisionSupport.relevant_references.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-100">
              <div className="text-[11px] text-slate-500 font-semibold mb-1">Cited Reference Passages</div>
              {decisionSupport.relevant_references.map((ref, i) => (
                <div key={i} className="text-[11px] text-slate-700 mb-1.5">
                  <span className="text-blue-700 font-medium">
                    {ref.document_name} (p.{ref.page_number}, {ref.section})
                  </span>
                  <p className="text-slate-500 line-clamp-2">{ref.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel-surface rounded-lg p-4 text-xs flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-900">Pilot Monitoring (Simulated)</h4>
            <span
              className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${
                pilot.alert_active ? 'bg-red-50 text-red-700 border-red-200' : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {pilot.responsiveness_state}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono-telemetry">
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Response Delay</div>
              <div className="text-sm font-semibold text-slate-900">{pilot.response_delay_sec} s</div>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Workload Index</div>
              <div className="text-sm font-semibold text-slate-900">{(pilot.workload_level * 100).toFixed(0)}%</div>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Interactions / min</div>
              <div className="text-sm font-semibold text-slate-900">{pilot.interaction_frequency_per_min}</div>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Missed Acks (Consec)</div>
              <div className="text-sm font-semibold text-slate-900">
                {pilot.missed_acknowledgements} ({pilot.consecutive_missed})
              </div>
            </div>
          </div>
          {pilot.alert_reason && (
            <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2">
              {pilot.alert_reason}
            </div>
          )}
          <p className="text-[11px] text-slate-500">{pilot.disclaimer}</p>
        </div>

        <div className="panel-surface rounded-lg p-4 text-xs flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-900">Predictive Analysis (Synthetic)</h4>
            <span
              className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${
                prediction.is_anomalous ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {prediction.risk_progression}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono-telemetry">
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Anomaly Score</div>
              <div className="text-sm font-semibold text-slate-900">{(prediction.anomaly_score * 100).toFixed(1)}%</div>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-md border border-slate-200">
              <div className="text-[10px] text-slate-500">Confidence</div>
              <div className="text-sm font-semibold text-slate-900">{(prediction.confidence * 100).toFixed(0)}%</div>
            </div>
          </div>
          {prediction.contributing_parameters.length > 0 && (
            <div>
              <div className="text-[11px] text-slate-500 font-semibold mb-1">Contributing Parameters</div>
              <ul className="space-y-0.5 font-mono-telemetry text-[11px] text-slate-700">
                {prediction.contributing_parameters.map((cp) => (
                  <li key={cp.parameter}>
                    {cp.parameter}: {cp.current_value} (nominal {cp.nominal_mean}, z={cp.z_score})
                  </li>
                ))}
              </ul>
            </div>
          )}
          {prediction.trends.length > 0 && (
            <ul className="list-disc list-inside text-amber-800 text-[11px]">
              {prediction.trends.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-slate-500">{prediction.uncertainty_note}</p>
        </div>
      </div>
    </div>
  );
};
