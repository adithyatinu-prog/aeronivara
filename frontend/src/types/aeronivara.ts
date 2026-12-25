export type ParameterStatus = 'normal' | 'warning' | 'abnormal' | 'unavailable' | 'unknown';
export type FaultSeverity = 'low' | 'moderate' | 'high' | 'critical';

export interface TelemetryParameter {
  name: string;
  value: number | string | boolean | null;
  unit: string;
  status: ParameterStatus;
  timestamp: string;
  source: string;
  note?: string | null;
}

export interface TelemetryFrame {
  session_id: string;
  sim_time_sec: number;
  timestamp: string;
  simulator_backend: string;
  aircraft_model: string;
  flight_phase: string;
  parameters: Record<string, TelemetryParameter>;
}

export interface ActiveFault {
  fault_id: string;
  code: string;
  title: string;
  subsystem: string;
  severity: FaultSeverity;
  detected_at_sim_sec: number;
  detected_at_utc: string;
  confirmed: boolean;
  is_sensor_fault: boolean;
  evidence: string[];
  description: string;
}

export interface FaultRelationship {
  source_fault_code: string;
  target_fault_code: string;
  source_subsystem: string;
  target_subsystem: string;
  relationship_type: string;
  confidence: number;
  explanation: string;
  is_supported_by_model: boolean;
}

export interface AlertGroup {
  group_id: string;
  root_subsystem: string;
  root_fault_code?: string | null;
  priority_rank: number;
  priority_score: number;
  highest_severity: FaultSeverity;
  summary: string;
  faults: ActiveFault[];
}

export interface CorrelationReport {
  active_faults: ActiveFault[];
  affected_subsystems: string[];
  relationships: FaultRelationship[];
  alert_groups: AlertGroup[];
  potential_consequences: string[];
  unknown_information: string[];
  conflicting_telemetry: string[];
  overall_severity: FaultSeverity;
  summary: string;
}

export interface PilotMonitorState {
  response_delay_sec: number;
  interaction_frequency_per_min: number;
  missed_acknowledgements: number;
  consecutive_missed: number;
  workload_level: number;
  responsiveness_state: 'normal' | 'delayed' | 'degraded' | 'unresponsive_simulated';
  alert_active: boolean;
  alert_reason?: string | null;
  disclaimer: string;
}

export interface PredictionReport {
  anomaly_score: number;
  is_anomalous: boolean;
  risk_progression: string;
  confidence: number;
  uncertainty_note: string;
  contributing_parameters: Array<{
    parameter: string;
    current_value: number;
    nominal_mean: number;
    z_score: number;
  }>;
  trends: string[];
  model_name: string;
}

export interface Citation {
  document_name: string;
  aircraft_model: string;
  page_number: number;
  section: string;
  excerpt: string;
  score: number;
}

export interface DecisionSupportBrief {
  situation_summary: string;
  confirmed_abnormalities: string[];
  possible_relationships: string[];
  affected_systems: string[];
  relevant_references: Citation[];
  available_information: string[];
  missing_information: string[];
  uncertainty_statements: string[];
  crew_attention_areas: string[];
  safety_notice: string;
}

export interface TimelineEvent {
  event_id: string;
  sim_time_sec: number;
  timestamp: string;
  category: string;
  severity: string;
  title: string;
  details: string;
  subsystem?: string | null;
}

export interface SimulationStatus {
  session_id: string;
  running: boolean;
  paused: boolean;
  speed_multiplier: number;
  scenario_id: string;
  scenario_name: string;
  seed: number;
  sim_time_sec: number;
  simulator_backend: string;
  jsbsim_available: boolean;
  ollama_available: boolean;
}

export interface LiveStatePacket {
  status: SimulationStatus;
  telemetry: TelemetryFrame;
  correlation: CorrelationReport;
  pilot: PilotMonitorState;
  prediction: PredictionReport;
  decision_support: DecisionSupportBrief;
  recent_events: TimelineEvent[];
}

export interface ScheduledFaultInfo {
  fault_type: string;
  trigger_at_sec: number;
  severity_override?: FaultSeverity | null;
}

export interface ScenarioInfo {
  scenario_id: string;
  name: string;
  description: string;
  is_custom?: boolean;
  scheduled_faults: ScheduledFaultInfo[];
}

export interface CustomScenarioPayload {
  scenario_id: string;
  name: string;
  description: string;
  initial_altitude_ft: number;
  initial_airspeed_kts: number;
  initial_heading_deg: number;
  scheduled_faults: ScheduledFaultInfo[];
}

export interface DependencyGraphData {
  nodes: Array<{ code: string; subsystem: string }>;
  edges: Array<{
    source_code: string;
    target_code: string;
    source_subsystem: string;
    target_subsystem: string;
    relationship_type: string;
    confidence: number;
    explanation: string;
  }>;
}

export interface EvaluationScenarioResult {
  scenario_id: string;
  scenario_name: string;
  expected_faults: string[];
  detected_faults: string[];
  detection_delays_sec: Record<string, number>;
  avg_detection_delay_sec: number;
  false_alarms: string[];
  missed_faults: string[];
  passed: boolean;
}

export interface EvaluationReport {
  seed: number;
  duration_sec: number;
  total_scenarios: number;
  passed_scenarios: number;
  mean_detection_delay_sec: number;
  max_detection_delay_sec: number;
  total_false_alarms: number;
  total_missed_faults: number;
  note: string;
  scenarios: EvaluationScenarioResult[];
}

export interface SessionSummary {
  session_id: string;
  scenario_id: string;
  scenario_name: string;
  seed: number;
  simulator_backend: string;
  started_at: string | null;
  ended_at: string | null;
}

export interface KBDocument {
  document_name: string;
  aircraft_model: string;
  file_type: string;
  page_count: number;
  chunk_count: number;
  source_label: string;
}
