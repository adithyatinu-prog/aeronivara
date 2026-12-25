import React, { useEffect, useState } from 'react';
import { Download, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { api } from '../services/api';
import { ReplayScrubberPanel } from './ReplayScrubberPanel';
import { ScenarioBuilderPanel } from './ScenarioBuilderPanel';
import type { ScenarioInfo, SessionSummary, SimulationStatus } from '../types/aeronivara';

interface Props {
  status: SimulationStatus;
  scenarios: ScenarioInfo[];
  faultCatalog: Record<string, string>;
  onStateUpdate: (packet: any) => void;
  onScenariosChanged: () => void;
}

export const ScenarioAndHistoryPanel: React.FC<Props> = ({
  status,
  scenarios,
  faultCatalog,
  onStateUpdate,
  onScenariosChanged,
}) => {
  const [selectedScenario, setSelectedScenario] = useState(status.scenario_id);
  const [seed, setSeed] = useState(status.seed);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [scrubSessionId, setScrubSessionId] = useState<string | null>(status.session_id);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedScenario(status.scenario_id);
    setSeed(status.seed);
  }, [status.scenario_id, status.seed]);

  const runAction = async (fn: () => Promise<any>) => {
    setActionError(null);
    try {
      onStateUpdate(await fn());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const loadSessions = async () => {
    try {
      setSessions(await api.listSessions());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, [status.session_id]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="panel-surface rounded-lg p-3 flex flex-col gap-3 text-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          Scenario & Fault Injection Control
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-2">
            <label className="text-[11px] text-slate-400 block mb-1">Select Scenario</label>
            <select
              value={selectedScenario}
              onChange={(e) => setSelectedScenario(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
            >
              {scenarios.map((s) => (
                <option key={s.scenario_id} value={s.scenario_id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Deterministic Seed</label>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 0)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100 font-mono-telemetry"
            />
          </div>
        </div>

        {actionError && (
          <div className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-red-300 text-[11px]">
            {actionError}
          </div>
        )}

        <button
          type="button"
          onClick={() => runAction(() => api.resetSimulation(selectedScenario, seed))}
          className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Apply Scenario & Reset Simulation
        </button>

        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] uppercase font-semibold text-slate-400 mb-1.5">
            Manual Fault Injection
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {Object.entries(faultCatalog).map(([code, label]) => (
              <div key={code} className="flex items-center justify-between gap-1 bg-slate-950/70 border border-slate-800 rounded px-2 py-1.5">
                <span className="truncate text-[11px]" title={label}>{code}</span>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => runAction(() => api.injectFault(code))}
                    className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] cursor-pointer"
                  >
                    Inject
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(() => api.clearFault(code))}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] uppercase font-semibold text-slate-400 mb-1.5">
            Simulated Pilot Responsiveness Mode
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['normal', 'delayed', 'missed_ack', 'unresponsive'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => runAction(() => api.setPilotMode(mode))}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] uppercase cursor-pointer"
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3 flex flex-col gap-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Saved Simulation Sessions & Replay
          </h3>
          <button
            type="button"
            onClick={loadSessions}
            className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
          >
            Refresh
          </button>
        </div>

        <div className="space-y-2 overflow-y-auto max-h-96">
          {sessions.map((s) => (
            <div key={s.session_id} className="rounded border border-slate-800 bg-slate-950/70 p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">{s.scenario_name}</span>
                <span className="font-mono-telemetry text-[11px] text-slate-400">
                  {s.session_id} | seed={s.seed}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>Backend: {s.simulator_backend}</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScrubSessionId(s.session_id)}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" /> Scrub
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(() => api.replaySession(s.session_id))}
                    className="px-2 py-0.5 rounded bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Replay
                  </button>
                  <a
                    href={api.getExportUrl(s.session_id, 'json')}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> JSON
                  </a>
                  <a
                    href={api.getExportUrl(s.session_id, 'csv')}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> CSV
                  </a>
                  <a
                    href={api.getExportUrl(s.session_id, 'pdf')}
                    className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> PDF
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>

      <ReplayScrubberPanel sessionId={scrubSessionId} />
      <ScenarioBuilderPanel
        faultCatalog={faultCatalog}
        onCreatedAndLoaded={onStateUpdate}
        onScenariosChanged={onScenariosChanged}
      />
    </div>
  );
};
