import React, { useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../services/api';
import type { CustomScenarioPayload, FaultSeverity, ScheduledFaultInfo } from '../types/aeronivara';

interface Props {
  faultCatalog: Record<string, string>;
  onCreatedAndLoaded: (packet: any) => void;
  onScenariosChanged: () => void;
}

export const ScenarioBuilderPanel: React.FC<Props> = ({
  faultCatalog,
  onCreatedAndLoaded,
  onScenariosChanged,
}) => {
  const [scenarioId, setScenarioId] = useState('custom_multi_1');
  const [name, setName] = useState('Custom Multi-Fault Research Scenario');
  const [faults, setFaults] = useState<ScheduledFaultInfo[]>([
    { fault_type: 'electrical_bus_drop', trigger_at_sec: 3, severity_override: 'high' },
    { fault_type: 'engine_overtemp', trigger_at_sec: 7, severity_override: 'critical' },
  ]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const catalogKeys = Object.keys(faultCatalog);

  const addRow = () => {
    setFaults((prev) => [
      ...prev,
      { fault_type: catalogKeys[0] || 'comm_loss', trigger_at_sec: 5, severity_override: 'moderate' },
    ]);
  };

  const buildPayload = (): CustomScenarioPayload => ({
    scenario_id: scenarioId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    name: name.trim(),
    description: 'User-created custom research scenario via Scenario Builder.',
    initial_altitude_ft: 12000,
    initial_airspeed_kts: 185,
    initial_heading_deg: 90,
    scheduled_faults: faults,
  });

  const handleSaveAndLoad = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const payload = buildPayload();
      await api.createCustomScenario(payload);
      onScenariosChanged();
      const packet = await api.resetSimulation(payload.scenario_id, 42);
      onCreatedAndLoaded(packet);
      setStatusMsg(`Saved & loaded custom scenario '${payload.scenario_id}'.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save custom scenario.');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(buildPayload(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${buildPayload().scenario_id || 'custom_scenario'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const parsed = JSON.parse(await file.text()) as CustomScenarioPayload;
      if (!parsed.scenario_id || !Array.isArray(parsed.scheduled_faults)) {
        throw new Error('Invalid scenario JSON format.');
      }
      setScenarioId(parsed.scenario_id);
      setName(parsed.name || parsed.scenario_id);
      setFaults(parsed.scheduled_faults);
      setStatusMsg(`Loaded JSON '${file.name}'. Click "Save & Load Scenario" to validate and run.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid JSON file.');
    }
  };

  return (
    <div className="panel-surface rounded-lg p-4 flex flex-col gap-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">
            Custom Scenario Builder (JSON Validated)
          </h3>
          <p className="text-[11px] text-slate-500">
            Configure faults, onset times, and severity overrides. Save/load validated JSON.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11px] inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" /> Export JSON
          </button>
          <label className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11px] inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3 h-3" /> Import JSON
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] text-slate-500 block mb-1">Scenario ID (a-z, 0-9, _)</label>
          <input
            type="text"
            value={scenarioId}
            onChange={(e) => setScenarioId(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 font-mono-telemetry text-slate-900"
          />
        </div>
        <div>
          <label className="text-[11px] text-slate-500 block mb-1">Scenario Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        {faults.map((f, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 border border-slate-200 rounded-md p-1.5">
            <select
              value={f.fault_type}
              onChange={(e) =>
                setFaults((prev) => prev.map((r, i) => (i === idx ? { ...r, fault_type: e.target.value } : r)))
              }
              className="col-span-6 bg-white border border-slate-300 rounded px-2 py-1 text-[11px] text-slate-900"
            >
              {catalogKeys.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              max={3600}
              step={1}
              value={f.trigger_at_sec}
              onChange={(e) =>
                setFaults((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, trigger_at_sec: Number(e.target.value) || 0 } : r))
                )
              }
              className="col-span-2 bg-white border border-slate-300 rounded px-2 py-1 font-mono-telemetry text-[11px] text-slate-900"
              title="Trigger time (seconds)"
            />
            <select
              value={f.severity_override || 'moderate'}
              onChange={(e) =>
                setFaults((prev) =>
                  prev.map((r, i) =>
                    i === idx ? { ...r, severity_override: e.target.value as FaultSeverity } : r
                  )
                )
              }
              className="col-span-3 bg-white border border-slate-300 rounded px-1.5 py-1 text-[11px] text-slate-900"
            >
              <option value="low">low</option>
              <option value="moderate">moderate</option>
              <option value="high">high</option>
              <option value="critical">critical</option>
            </select>
            <button
              type="button"
              onClick={() => setFaults((prev) => prev.filter((_, i) => i !== idx))}
              className="col-span-1 text-slate-400 hover:text-red-600 flex justify-center cursor-pointer"
              aria-label="Remove fault"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addRow}
          className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Fault
        </button>
        <button
          type="button"
          onClick={handleSaveAndLoad}
          className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium cursor-pointer"
        >
          Save & Load Scenario
        </button>
      </div>

      {statusMsg && <div className="text-[11px] text-blue-700 font-medium">{statusMsg}</div>}
      {errorMsg && <div className="text-[11px] text-red-700 font-medium">{errorMsg}</div>}
    </div>
  );
};
