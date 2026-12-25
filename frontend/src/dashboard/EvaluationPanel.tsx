import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { api } from '../services/api';
import type { EvaluationReport } from '../types/aeronivara';

export const EvaluationPanel: React.FC = () => {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seed, setSeed] = useState(42);

  const runEval = async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await api.runEvaluation(seed, 30));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="panel-surface rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Simulation Detection Evaluation
          </h3>
          <p className="text-[11px] text-slate-400">
            Executes all 9 deterministic scenarios to measure real detection delay, false alarms, and missed faults.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-slate-400">Seed:</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
            className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono-telemetry text-xs"
          />
          <button
            type="button"
            onClick={runEval}
            disabled={loading}
            className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            {loading ? 'Running...' : 'Run Evaluation'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="panel-surface rounded-lg p-3">
              <div className="text-[10px] uppercase text-slate-400">Scenarios Passed</div>
              <div className="text-lg font-bold font-mono-telemetry text-cyan-300">
                {report.passed_scenarios}/{report.total_scenarios}
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3">
              <div className="text-[10px] uppercase text-slate-400">Mean Detection Delay</div>
              <div className="text-lg font-bold font-mono-telemetry text-slate-100">
                {report.mean_detection_delay_sec} s
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3">
              <div className="text-[10px] uppercase text-slate-400">False Alarms</div>
              <div className={`text-lg font-bold font-mono-telemetry ${report.total_false_alarms === 0 ? 'text-cyan-300' : 'text-amber-300'}`}>
                {report.total_false_alarms}
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3">
              <div className="text-[10px] uppercase text-slate-400">Missed Faults</div>
              <div className={`text-lg font-bold font-mono-telemetry ${report.total_missed_faults === 0 ? 'text-cyan-300' : 'text-red-400'}`}>
                {report.total_missed_faults}
              </div>
            </div>
          </div>

          <div className="panel-surface rounded-lg p-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="py-1.5 pr-3">Scenario</th>
                  <th className="py-1.5 pr-3">Expected Faults</th>
                  <th className="py-1.5 pr-3">Avg Delay (s)</th>
                  <th className="py-1.5 pr-3">False Alarms</th>
                  <th className="py-1.5 pr-3">Missed</th>
                  <th className="py-1.5">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.scenarios.map((s) => (
                  <tr key={s.scenario_id} className="hover:bg-slate-800/30">
                    <td className="py-1.5 pr-3 font-medium text-slate-200">{s.scenario_name}</td>
                    <td className="py-1.5 pr-3 font-mono-telemetry text-[11px] text-slate-300">
                      {s.expected_faults.length ? s.expected_faults.join(', ') : 'none'}
                    </td>
                    <td className="py-1.5 pr-3 font-mono-telemetry">{s.avg_detection_delay_sec}</td>
                    <td className="py-1.5 pr-3 font-mono-telemetry">{s.false_alarms.length}</td>
                    <td className="py-1.5 pr-3 font-mono-telemetry">{s.missed_faults.length}</td>
                    <td className="py-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                          s.passed ? 'bg-cyan-500/15 text-cyan-300' : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {s.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-400">{report.note}</p>
          </div>
        </>
      )}
    </div>
  );
};
