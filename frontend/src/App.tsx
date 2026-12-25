import { useCallback, useEffect, useState } from 'react';
import { AircraftDigitalTwin } from './aircraft/AircraftDigitalTwin';
import { AIAssistantPanel } from './assistant/AIAssistantPanel';
import { EvaluationPanel } from './dashboard/EvaluationPanel';
import { GuidedDemoBar } from './dashboard/GuidedDemoBar';
import { KnowledgeBasePanel } from './dashboard/KnowledgeBasePanel';
import { ScenarioAndHistoryPanel } from './dashboard/ScenarioAndHistoryPanel';
import { EmergencyIntelligencePanel } from './emergency/EmergencyIntelligencePanel';
import { useTelemetrySocket } from './hooks/useTelemetrySocket';
import { api } from './services/api';
import { TelemetryCharts, type TelemetryPoint } from './telemetry/TelemetryCharts';
import type { LiveStatePacket, ScenarioInfo } from './types/aeronivara';

type TabId = 'overview' | 'telemetry' | 'intelligence' | 'assistant' | 'scenarios' | 'evaluation' | 'kb';

const NAV_ITEMS: Array<{ id: TabId; label: string; title: string }> = [
  { id: 'overview', label: 'Overview', title: 'Overview' },
  { id: 'telemetry', label: 'Telemetry', title: 'Live Telemetry' },
  { id: 'intelligence', label: 'Emergency analysis', title: 'Emergency Analysis' },
  { id: 'assistant', label: 'Assistant', title: 'Explanation Assistant' },
  { id: 'scenarios', label: 'Scenarios & replay', title: 'Scenarios & Replay' },
  { id: 'evaluation', label: 'Evaluation', title: 'Scripted Evaluation' },
  { id: 'kb', label: 'Reference docs', title: 'Reference Knowledge Base' },
];

export function App() {
  const [packet, setPacket] = useState<LiveStatePacket | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioInfo[]>([]);
  const [faultCatalog, setFaultCatalog] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [showDemo, setShowDemo] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadScenarios = useCallback(() => {
    api
      .getScenarios()
      .then((res) => {
        setScenarios(res.scenarios);
        setFaultCatalog(res.fault_catalog);
      })
      .catch(() => {});
  }, []);

  const handlePacket = useCallback((next: LiveStatePacket) => {
    setPacket(next);
    const p = next.telemetry.parameters;
    const point: TelemetryPoint = {
      t: Number(next.telemetry.sim_time_sec.toFixed(1)),
      altitude_ft: Number(p.altitude_ft?.value ?? 0),
      airspeed_kts: Number(p.airspeed_kts?.value ?? 0),
      engine_temp_c: Number(p.engine_temp_c?.value ?? 0),
      bus_voltage_v: Number(p.bus_voltage_v?.value ?? 0),
      hydraulic_pressure_psi: Number(p.hydraulic_pressure_psi?.value ?? 0),
    };
    setHistory((prev) => {
      if (next.telemetry.sim_time_sec === 0) return [point];
      const updated = [...prev, point];
      return updated.length > 80 ? updated.slice(-80) : updated;
    });
  }, []);

  const { connectionState, lastError } = useTelemetrySocket(handlePacket);

  useEffect(() => {
    api
      .getState()
      .then((initial) => {
        handlePacket(initial);
        setApiError(null);
      })
      .catch((err) => setApiError(err instanceof Error ? err.message : 'Backend unreachable'));

    loadScenarios();
  }, [handlePacket, loadScenarios]);

  if (!packet) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-900 p-6">
        <div className="max-w-sm w-full text-center space-y-2">
          <h1 className="text-base font-semibold tracking-tight">AeroNivara</h1>
          <p className="text-sm text-slate-500">
            {apiError ? `Cannot reach simulation server (${apiError}).` : 'Connecting to simulation server...'}
          </p>
        </div>
      </div>
    );
  }

  const { status, telemetry, correlation, pilot, prediction, decision_support, recent_events } = packet;
  const p = telemetry.parameters;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex">
      {/* Left Sidebar */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="px-5 pt-5 pb-4 border-b border-slate-100">
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">AeroNivara</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Research simulation prototype</div>
        </div>

        <nav className="flex-1 py-3 flex flex-col">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative px-5 py-2 text-left text-[13px] transition-colors cursor-pointer flex items-center justify-between ${
                  isActive
                    ? 'text-blue-700 font-medium bg-blue-50/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] bg-blue-700 rounded-r" />
                )}
                <span>{item.label}</span>
                {item.id === 'intelligence' && correlation.active_faults.length > 0 && (
                  <span className="text-[11px] font-mono-telemetry text-red-600 font-medium">
                    {correlation.active_faults.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-slate-100 space-y-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2" title={lastError || 'Live telemetry stream'}>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connectionState === 'connected' ? 'bg-blue-600' : 'bg-amber-500'
              }`}
            />
            <span className="capitalize">{connectionState}</span>
          </div>
          <div className="font-mono-telemetry text-[11px] text-slate-400">
            {status.simulator_backend}
          </div>
          <button
            type="button"
            onClick={() => setShowDemo((v) => !v)}
            className="text-blue-700 hover:underline font-medium cursor-pointer"
          >
            {showDemo ? 'Close walkthrough' : 'Run 3-min walkthrough'}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex items-baseline gap-3">
            <h1 className="text-[15px] font-semibold text-slate-900 truncate">{activeNav.title}</h1>
            <span className="text-xs text-slate-500 truncate hidden sm:inline">
              {status.scenario_name} · <span className="font-mono-telemetry">t={status.sim_time_sec.toFixed(1)}s</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Simulation Speed"
              value={status.speed_multiplier}
              onChange={async (e) => handlePacket(await api.setSpeed(Number(e.target.value)))}
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-700 font-mono-telemetry"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1.0×</option>
              <option value={2}>2.0×</option>
              <option value={4}>4.0×</option>
            </select>

            <button
              type="button"
              onClick={async () => handlePacket(await api.resetSimulation(status.scenario_id, status.seed))}
              className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              Reset
            </button>

            {!status.running ? (
              <button
                type="button"
                onClick={async () => handlePacket(await api.startSimulation())}
                className="px-3.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
              >
                Start
              </button>
            ) : status.paused ? (
              <button
                type="button"
                onClick={async () => handlePacket(await api.resumeSimulation())}
                className="px-3.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
              >
                Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => handlePacket(await api.pauseSimulation())}
                className="px-3.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
              >
                Pause
              </button>
            )}
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="md:hidden border-b border-slate-200 px-3 py-2 flex overflow-x-auto gap-1 bg-white">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-2.5 py-1 rounded text-xs whitespace-nowrap cursor-pointer ${
                activeTab === item.id ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Workspace */}
        <main className="flex-1 bg-[#f9fafb] p-6 overflow-y-auto">
          <div className="max-w-[1280px] mx-auto space-y-6">
            {showDemo && (
              <GuidedDemoBar
                onStateUpdate={handlePacket}
                onNavigateTab={setActiveTab}
                onClose={() => setShowDemo(false)}
              />
            )}

            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Flat Hairline KPI Row */}
                <div className="bg-white border border-slate-200 grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Flight phase</div>
                    <div className="text-[15px] font-semibold capitalize text-slate-900 mt-0.5">{telemetry.flight_phase}</div>
                    <div className="text-xs text-slate-500 font-mono-telemetry">{p.altitude_ft?.value ?? '--'} ft</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Airspeed</div>
                    <div className="text-[15px] font-semibold font-mono-telemetry text-slate-900 mt-0.5">
                      {p.airspeed_kts?.value ?? '--'} kts
                    </div>
                    <div className="text-xs text-slate-500 font-mono-telemetry">HDG {p.heading_deg?.value ?? '--'}°</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Active faults</div>
                    <div
                      className={`text-[15px] font-semibold font-mono-telemetry mt-0.5 ${
                        correlation.active_faults.length > 0 ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {correlation.active_faults.length}
                    </div>
                    <div className="text-xs text-slate-500 capitalize">{correlation.overall_severity}</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Engine ITT</div>
                    <div className="text-[15px] font-semibold font-mono-telemetry text-slate-900 mt-0.5">
                      {p.engine_temp_c?.value ?? '--'} °C
                    </div>
                    <div className="text-xs text-slate-500 font-mono-telemetry">{p.engine_rpm?.value ?? '--'} rpm</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Electrical / Hydraulic</div>
                    <div className="text-[15px] font-semibold font-mono-telemetry text-slate-900 mt-0.5">
                      {p.bus_voltage_v?.value ?? '--'} V
                    </div>
                    <div className="text-xs text-slate-500 font-mono-telemetry">
                      {p.hydraulic_pressure_psi?.value ?? '--'} psi
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] text-slate-500">Pilot (simulated)</div>
                    <div
                      className={`text-[15px] font-semibold capitalize mt-0.5 ${
                        pilot.alert_active ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {pilot.responsiveness_state.replace('_', ' ')}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-telemetry">
                      Load {(pilot.workload_level * 100).toFixed(0)}% · Risk {(prediction.anomaly_score * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>

                {/* 3D Aircraft + Situation Notes */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <div className="xl:col-span-7">
                    <AircraftDigitalTwin telemetry={telemetry} correlation={correlation} />
                  </div>

                  <div className="xl:col-span-5 bg-white border border-slate-200 p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Situation summary</h2>
                      <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed">
                        {decision_support.situation_summary}
                      </p>
                    </div>

                    <div className="border-t border-slate-100 pt-4">
                      <h3 className="text-xs font-semibold text-slate-900 mb-2">Crew attention</h3>
                      <ul className="space-y-1.5 text-[13px] text-slate-700">
                        {decision_support.crew_attention_areas.map((item, idx) => (
                          <li key={idx} className="pl-3 border-l-2 border-slate-200">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {decision_support.possible_relationships.length > 0 && (
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-semibold text-slate-900 mb-2">Linked faults</h3>
                        <ul className="space-y-1.5 text-xs text-slate-600">
                          {decision_support.possible_relationships.slice(0, 3).map((r, idx) => (
                            <li key={idx}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-3">
                      Simulated research output only. Crew and approved aircraft procedures remain authoritative.
                    </p>
                  </div>
                </div>

                {/* Clean Tabular Event Log */}
                <div className="bg-white border border-slate-200">
                  <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">Event log</h2>
                    <span className="text-xs text-slate-400">{recent_events.length} entries</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-[13px]">
                    {[...recent_events].reverse().map((ev) => (
                      <div key={ev.event_id} className="px-5 py-2.5 flex items-baseline justify-between gap-4">
                        <div className="min-w-0">
                          <span className="font-mono-telemetry text-xs text-blue-700 mr-3">
                            {ev.sim_time_sec.toFixed(1)}s
                          </span>
                          <span className="font-medium text-slate-900">{ev.title}</span>
                          <span className="text-slate-500 ml-2 text-xs">{ev.details}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 capitalize shrink-0">{ev.category}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'telemetry' && <TelemetryCharts latest={telemetry} history={history} />}

            {activeTab === 'intelligence' && (
              <EmergencyIntelligencePanel
                correlation={correlation}
                decisionSupport={decision_support}
                pilot={pilot}
                prediction={prediction}
              />
            )}

            {activeTab === 'assistant' && <AIAssistantPanel />}

            {activeTab === 'scenarios' && (
              <ScenarioAndHistoryPanel
                status={status}
                scenarios={scenarios}
                faultCatalog={faultCatalog}
                onStateUpdate={handlePacket}
                onScenariosChanged={loadScenarios}
              />
            )}

            {activeTab === 'evaluation' && <EvaluationPanel />}

            {activeTab === 'kb' && <KnowledgeBasePanel />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
