import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  Cpu,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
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

export function App() {
  const [packet, setPacket] = useState<LiveStatePacket | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioInfo[]>([]);
  const [faultCatalog, setFaultCatalog] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [showOnboarding, setShowOnboarding] = useState(true);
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
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] text-slate-900 p-6">
        <div className="panel-surface rounded-xl p-8 max-w-md w-full text-center space-y-3">
          <Cpu className="w-8 h-8 text-blue-600 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">AeroNivara</h1>
          <p className="text-xs text-slate-500">
            {apiError ? `Waiting for backend API (${apiError})...` : 'Connecting to simulation engine...'}
          </p>
        </div>
      </div>
    );
  }

  const { status, telemetry, correlation, pilot, prediction, decision_support, recent_events } = packet;
  const p = telemetry.parameters;

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'telemetry', label: 'Live Telemetry', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'intelligence', label: 'Emergency Intelligence', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { id: 'assistant', label: 'Assistant', icon: <Bot className="w-3.5 h-3.5" /> },
    { id: 'scenarios', label: 'Scenarios & History', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'evaluation', label: 'Evaluation', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'kb', label: 'Knowledge Base', icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white px-5 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-xs tracking-wide">
              AN
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-slate-900">AERONIVARA</h1>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  Research Simulation Prototype
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {status.scenario_name} · t={status.sim_time_sec.toFixed(1)}s · {status.simulator_backend}
              </p>
            </div>
          </div>

          {/* Simulation Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!status.running ? (
              <button
                type="button"
                onClick={async () => handlePacket(await api.startSimulation())}
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5" /> Start
              </button>
            ) : status.paused ? (
              <button
                type="button"
                onClick={async () => handlePacket(await api.resumeSimulation())}
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5" /> Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => handlePacket(await api.pauseSimulation())}
                className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pause className="w-3.5 h-3.5" /> Pause
              </button>
            )}

            <button
              type="button"
              onClick={async () => handlePacket(await api.resetSimulation(status.scenario_id, status.seed))}
              className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>

            <select
              aria-label="Simulation Speed"
              value={status.speed_multiplier}
              onChange={async (e) => handlePacket(await api.setSpeed(Number(e.target.value)))}
              className="bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 font-mono-telemetry"
            >
              <option value={0.5}>0.5x</option>
              <option value={1}>1.0x</option>
              <option value={2}>2.0x</option>
              <option value={4}>4.0x</option>
            </select>

            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="px-2.5 py-1.5 rounded-md bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" /> Guided Demo
            </button>

            <div
              className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${
                connectionState === 'connected'
                  ? 'bg-white border-slate-200 text-blue-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
              title={lastError || 'WebSocket stream status'}
            >
              {connectionState === 'connected' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {connectionState}
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="border-b border-slate-200 bg-white px-5">
        <div className="max-w-[1440px] mx-auto flex overflow-x-auto gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'intelligence' && correlation.active_faults.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-mono-telemetry">
                  {correlation.active_faults.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-5 flex flex-col gap-4">
        {showDemo && (
          <GuidedDemoBar
            onStateUpdate={handlePacket}
            onNavigateTab={setActiveTab}
            onClose={() => setShowDemo(false)}
          />
        )}

        {showOnboarding && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-slate-600">
              <span className="font-semibold text-slate-900">Quick start:</span>{' '}
              Pick a scenario in <span className="font-medium text-slate-800">Scenarios & History</span> (try{' '}
              <em>Multiple Simultaneous Failures</em>), click <span className="font-medium text-slate-800">Start</span>,
              then check <span className="font-medium text-slate-800">Emergency Intelligence</span> and the 3D view.
            </div>
            <button
              type="button"
              onClick={() => setShowOnboarding(false)}
              className="text-[11px] font-medium text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="flex flex-col gap-4">
            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Flight Phase</div>
                <div className="text-base font-semibold uppercase text-slate-900 mt-0.5">{telemetry.flight_phase}</div>
                <div className="text-[11px] text-slate-500 font-mono-telemetry mt-0.5">
                  ALT {p.altitude_ft?.value ?? '--'} ft
                </div>
              </div>
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Airspeed / HDG</div>
                <div className="text-base font-semibold font-mono-telemetry text-slate-900 mt-0.5">
                  {p.airspeed_kts?.value ?? '--'} kts
                </div>
                <div className="text-[11px] text-slate-500 font-mono-telemetry mt-0.5">
                  HDG {p.heading_deg?.value ?? '--'}°
                </div>
              </div>
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Active Faults</div>
                <div
                  className={`text-base font-semibold font-mono-telemetry mt-0.5 ${
                    correlation.active_faults.length > 0 ? 'text-red-600' : 'text-blue-700'
                  }`}
                >
                  {correlation.active_faults.length}
                </div>
                <div className="text-[11px] text-slate-500 capitalize mt-0.5">
                  Severity: {correlation.overall_severity}
                </div>
              </div>
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Engine / Elec / Hyd</div>
                <div className="text-xs font-mono-telemetry text-slate-800 mt-1 space-y-0.5">
                  <div>ITT {p.engine_temp_c?.value ?? '--'} °C</div>
                  <div className="text-slate-500">
                    {p.bus_voltage_v?.value ?? '--'} V · {p.hydraulic_pressure_psi?.value ?? '--'} psi
                  </div>
                </div>
              </div>
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Pilot (Simulated)</div>
                <div
                  className={`text-sm font-semibold uppercase mt-0.5 ${
                    pilot.alert_active ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {pilot.responsiveness_state}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-telemetry mt-0.5">
                  Workload {(pilot.workload_level * 100).toFixed(0)}%
                </div>
              </div>
              <div className="panel-surface rounded-lg p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Predictive Trend</div>
                <div
                  className={`text-sm font-semibold uppercase mt-0.5 ${
                    prediction.is_anomalous ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {prediction.risk_progression}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-telemetry mt-0.5">
                  Score {(prediction.anomaly_score * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            {/* 3D Digital Twin + Situation Summary */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <AircraftDigitalTwin telemetry={telemetry} correlation={correlation} />

              <div className="panel-surface rounded-lg p-4 flex flex-col gap-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Situation Summary & Decision Support
                  </h3>
                  {correlation.active_faults.length > 0 && (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                </div>
                <p className="text-slate-700 leading-relaxed">{decision_support.situation_summary}</p>

                <div>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                    Crew Attention Areas
                  </div>
                  <ul className="list-disc list-inside text-slate-700 space-y-1">
                    {decision_support.crew_attention_areas.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {decision_support.possible_relationships.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                      Evaluated Relationships
                    </div>
                    <ul className="space-y-1.5 text-slate-700">
                      {decision_support.possible_relationships.slice(0, 3).map((r, idx) => (
                        <li key={idx} className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-auto text-[11px] text-slate-500 border-t border-slate-100 pt-2.5">
                  {decision_support.safety_notice}
                </div>
              </div>
            </div>

            {/* Event Timeline */}
            <div className="panel-surface rounded-lg p-4">
              <h3 className="text-xs font-semibold text-slate-900 mb-2">
                Event Timeline
              </h3>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                {[...recent_events].reverse().map((ev) => (
                  <div key={ev.event_id} className="py-2 flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono-telemetry text-blue-700 font-medium mr-2">
                        t={ev.sim_time_sec.toFixed(1)}s
                      </span>
                      <span className="font-medium text-slate-900">{ev.title}</span>
                      <span className="text-slate-500 ml-2">{ev.details}</span>
                    </div>
                    <span className="text-[10px] font-medium uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                      {ev.category}
                    </span>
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
      </main>
    </div>
  );
}

export default App;
