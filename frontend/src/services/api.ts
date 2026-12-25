import type {
  Citation,
  CustomScenarioPayload,
  DependencyGraphData,
  EvaluationReport,
  KBDocument,
  LiveStatePacket,
  ScenarioInfo,
  SessionSummary,
  TelemetryFrame,
  TimelineEvent,
} from '../types/aeronivara';

function getAuthHeaders(): Record<string, string> {
  try {
    const storage = typeof window !== 'undefined' ? window.localStorage : undefined;
    const token = storage && typeof storage.getItem === 'function' ? storage.getItem('aeronivara_api_token') : null;
    return token ? { 'X-API-Token': token } : {};
  } catch {
    return {};
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(detail || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getState: () => requestJson<LiveStatePacket>('/api/state'),
  getScenarios: () =>
    requestJson<{ scenarios: ScenarioInfo[]; fault_catalog: Record<string, string> }>('/api/scenarios'),
  startSimulation: () => requestJson<LiveStatePacket>('/api/simulation/start', { method: 'POST' }),
  pauseSimulation: () => requestJson<LiveStatePacket>('/api/simulation/pause', { method: 'POST' }),
  resumeSimulation: () => requestJson<LiveStatePacket>('/api/simulation/resume', { method: 'POST' }),
  resetSimulation: (scenario_id: string, seed: number) =>
    requestJson<LiveStatePacket>('/api/simulation/reset', {
      method: 'POST',
      body: JSON.stringify({ scenario_id, seed }),
    }),
  setSpeed: (speed_multiplier: number) =>
    requestJson<LiveStatePacket>('/api/simulation/speed', {
      method: 'POST',
      body: JSON.stringify({ speed_multiplier }),
    }),
  injectFault: (fault_type: string) =>
    requestJson<LiveStatePacket>('/api/simulation/inject-fault', {
      method: 'POST',
      body: JSON.stringify({ fault_type }),
    }),
  clearFault: (fault_type: string) =>
    requestJson<LiveStatePacket>('/api/simulation/clear-fault', {
      method: 'POST',
      body: JSON.stringify({ fault_type }),
    }),
  setPilotMode: (mode: 'normal' | 'delayed' | 'missed_ack' | 'unresponsive') =>
    requestJson<LiveStatePacket>('/api/pilot/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  askAI: (question: string) =>
    requestJson<{
      answer: string;
      mode: string;
      citations: Citation[];
      facts_vs_hypotheses: { confirmed_facts: string[]; supported_hypotheses: string[] };
      missing_information: string[];
    }>('/api/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  listDocuments: () => requestJson<KBDocument[]>('/api/knowledge-base/documents'),
  searchDocuments: (q: string) =>
    requestJson<Citation[]>(`/api/knowledge-base/search?q=${encodeURIComponent(q)}`),
  uploadDocument: async (file: File, aircraftModel: string): Promise<KBDocument> => {
    const form = new FormData();
    form.append('file', file);
    form.append('aircraft_model', aircraftModel);
    const res = await fetch('/api/knowledge-base/upload', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return res.json() as Promise<KBDocument>;
  },
  listSessions: () => requestJson<SessionSummary[]>('/api/sessions'),
  getSessionSnapshots: (sessionId: string) =>
    requestJson<{ session: SessionSummary; snapshots: TelemetryFrame[]; timeline: TimelineEvent[] }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/snapshots`
    ),
  replaySession: (sessionId: string) =>
    requestJson<LiveStatePacket>(`/api/sessions/${encodeURIComponent(sessionId)}/replay`, {
      method: 'POST',
    }),
  createCustomScenario: (payload: CustomScenarioPayload) =>
    requestJson<CustomScenarioPayload>('/api/scenarios/custom', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCustomScenario: (scenarioId: string) =>
    requestJson<{ deleted: string }>(`/api/scenarios/custom/${encodeURIComponent(scenarioId)}`, {
      method: 'DELETE',
    }),
  getDependencyGraph: () => requestJson<DependencyGraphData>('/api/correlation/graph'),
  runEvaluation: (seed = 42, durationSec = 30) =>
    requestJson<EvaluationReport>(`/api/evaluation/run?seed=${seed}&duration_sec=${durationSec}`),
  getExportUrl: (sessionId: string, fmt: 'json' | 'csv' | 'pdf') =>
    `/api/sessions/${encodeURIComponent(sessionId)}/export?fmt=${fmt}`,
};
