import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from './App';

const mockStatePacket = {
  status: {
    session_id: 'sim_test123',
    running: false,
    paused: false,
    speed_multiplier: 1,
    scenario_id: 'normal_flight',
    scenario_name: 'Scenario 1: Normal Flight',
    seed: 42,
    sim_time_sec: 0,
    simulator_backend: 'deterministic_internal',
    jsbsim_available: false,
    ollama_available: false,
  },
  telemetry: {
    session_id: 'sim_test123',
    sim_time_sec: 0,
    timestamp: new Date().toISOString(),
    simulator_backend: 'deterministic_internal',
    aircraft_model: 'Research Twin-Turboprop (Illustrative)',
    flight_phase: 'cruise',
    parameters: {
      altitude_ft: { name: 'altitude_ft', value: 12000, unit: 'ft', status: 'normal', timestamp: '', source: 'baro_alt_1' },
      airspeed_kts: { name: 'airspeed_kts', value: 185, unit: 'kts', status: 'normal', timestamp: '', source: 'pitot_adc_1' },
      heading_deg: { name: 'heading_deg', value: 90, unit: 'deg', status: 'normal', timestamp: '', source: 'ahrs_1' },
      engine_temp_c: { name: 'engine_temp_c', value: 620, unit: 'C', status: 'normal', timestamp: '', source: 'eng_itt_1' },
      bus_voltage_v: { name: 'bus_voltage_v', value: 28, unit: 'V', status: 'normal', timestamp: '', source: 'elec_voltmeter' },
      hydraulic_pressure_psi: { name: 'hydraulic_pressure_psi', value: 3000, unit: 'psi', status: 'normal', timestamp: '', source: 'hyd_press_1' },
      pitch_deg: { name: 'pitch_deg', value: 1.5, unit: 'deg', status: 'normal', timestamp: '', source: 'ahrs_1' },
      roll_deg: { name: 'roll_deg', value: 0, unit: 'deg', status: 'normal', timestamp: '', source: 'ahrs_1' },
    },
  },
  correlation: {
    active_faults: [],
    affected_subsystems: [],
    relationships: [],
    alert_groups: [],
    potential_consequences: [],
    unknown_information: [],
    conflicting_telemetry: [],
    overall_severity: 'low',
    summary: 'All simulated subsystems operating within nominal parameters.',
  },
  pilot: {
    response_delay_sec: 1.2,
    interaction_frequency_per_min: 12,
    missed_acknowledgements: 0,
    consecutive_missed: 0,
    workload_level: 0.25,
    responsiveness_state: 'normal',
    alert_active: false,
    alert_reason: null,
    disclaimer: 'Simulated pilot responsiveness indicator only.',
  },
  prediction: {
    anomaly_score: 0.05,
    is_anomalous: false,
    risk_progression: 'stable',
    confidence: 0.85,
    uncertainty_note: 'Research indicator trained on synthetic baseline.',
    contributing_parameters: [],
    trends: [],
    model_name: 'IsolationForest',
  },
  decision_support: {
    situation_summary: 'All simulated subsystems operating within nominal parameters.',
    confirmed_abnormalities: [],
    possible_relationships: [],
    affected_systems: [],
    relevant_references: [],
    available_information: [],
    missing_information: [],
    uncertainty_statements: [],
    crew_attention_areas: ['Continue routine monitoring.'],
    safety_notice: 'SIMULATED RESEARCH DECISION SUPPORT ONLY.',
  },
  recent_events: [],
};

describe('AeroNivara Dashboard', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/api/scenarios')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ scenarios: [], fault_catalog: {} }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockStatePacket),
        });
      })
    );

    class MockWebSocket {
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      readyState = 1;
      close() {}
    }
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  it('renders AeroNivara header and live telemetry overview', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('AeroNivara')).toBeInTheDocument();
    });
    expect(screen.getByText('Research simulation prototype')).toBeInTheDocument();
    expect(screen.getAllByText(/185 kts/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Evaluation').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Run 3-min walkthrough')).toBeInTheDocument();
  });
});
