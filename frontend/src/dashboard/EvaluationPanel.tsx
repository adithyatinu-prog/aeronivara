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
      <div className="panel-surface rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">Simulation Detection Evaluation</h3>
          <p className="text-[11px] text-slate-500">
            Executes all 9 scripted deterministic scenarios to measure detection delay, false alarms, and missed faults (not real-world accuracy).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-slate-500">Seed:</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
            className="w-20 bg-white border border-slate-300 rounded-md px-2 py-1 font-mono-telemetry text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={runEval}
            disabled={loading}
            className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            {loading ? 'Running...' : 'Run Evaluation'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[11px] text-slate-500">Scenarios Passed</div>
              <div className="text-lg font-bold font-mono-telemetry text-blue-700">
                {report.passed_scenarios}/{report.total_scenarios}
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[11px] text-slate-500">Mean Detection Delay</div>
              <div className="text-lg font-bold font-mono-telemetry text-slate-900">
                {report.mean_detection_delay_sec} s
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[11px] text-slate-500">False Alarms</div>
              <div className={`text-lg font-bold font-mono-telemetry ${report.total_false_alarms === 0 ? 'text-blue-700' : 'text-amber-700'}`}>
                {report.total_false_alarms}
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[11px] text-slate-500">Missed Faults</div>
              <div className={`text-lg font-bold font-mono-telemetry ${report.total_missed_faults === 0 ? 'text-blue-700' : 'text-red-600'}`}>
                {report.total_missed_faults}
              </div>
            </div>
          </div>

          <div className="panel-surface rounded-lg p-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="py-2 pr-3">Scenario</th>
                  <th className="py-2 pr-3">Expected Faults</th>
                  <th className="py-2 pr-3">Avg Delay (s)</th>
                  <th className="py-2 pr-3">False Alarms</th>
                  <th className="py-2 pr-3">Missed</th>
                  <th className="py-2">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.scenarios.map((s) => (
                  <tr key={s.scenario_id} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-medium text-slate-900">{s.scenario_name}</td>
                    <td className="py-2 pr-3 font-mono-telemetry text-[11px] text-slate-600">
                      {s.expected_faults.length ? s.expected_faults.join(', ') : 'none'}
                    </td>
                    <td className="py-2 pr-3 font-mono-telemetry text-slate-800">{s.avg_detection_delay_sec}</td>
                    <td className="py-2 pr-3 font-mono-telemetry text-slate-800">{s.false_alarms.length}</td>
                    <td className="py-2 pr-3 font-mono-telemetry text-slate-800">{s.missed_faults.length}</td>
                    <td className="py-2">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${
                          s.passed ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {s.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2.5 text-[11px] text-slate-500">{report.note}</p>
          </div>
        </>
      )}
    </div>
  );
};
