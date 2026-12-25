import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ParameterStatus, TelemetryFrame } from '../types/aeronivara';

export interface TelemetryPoint {
  t: number;
  altitude_ft: number;
  airspeed_kts: number;
  engine_temp_c: number;
  bus_voltage_v: number;
  hydraulic_pressure_psi: number;
}

interface Props {
  latest: TelemetryFrame;
  history: TelemetryPoint[];
}

const badgeClass = (status: ParameterStatus) => {
  switch (status) {
    case 'normal':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'warning':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'abnormal':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'unavailable':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-purple-50 text-purple-700 border-purple-200';
  }
};

export const TelemetryCharts: React.FC<Props> = ({ latest, history }) => {
  const orderedKeys = [
    'altitude_ft',
    'vertical_speed_fpm',
    'airspeed_kts',
    'airspeed_backup_kts',
    'ground_speed_kts',
    'heading_deg',
    'pitch_deg',
    'roll_deg',
    'engine_temp_c',
    'engine_rpm',
    'engine_oil_pressure_psi',
    'main_elec_status',
    'backup_elec_status',
    'bus_voltage_v',
    'hydraulic_pressure_psi',
    'hydraulic_status',
    'nav_available',
    'gps_available',
    'comm_available',
    'atc_comm_status',
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel-surface rounded-lg p-4">
          <h4 className="text-xs font-semibold text-slate-900 mb-3">
            Engine ITT (°C) & Bus Voltage (V)
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="t" stroke="#64748b" fontSize={11} unit="s" />
                <YAxis yAxisId="left" stroke="#d97706" fontSize={11} domain={['auto', 'auto']} />
                <YAxis yAxisId="right" orientation="right" stroke="#2563eb" fontSize={11} domain={[18, 30]} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a', fontSize: 12 }} />
                <Line yAxisId="left" type="monotone" dataKey="engine_temp_c" name="Engine ITT (C)" stroke="#d97706" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="bus_voltage_v" name="Bus Voltage (V)" stroke="#2563eb" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-surface rounded-lg p-4">
          <h4 className="text-xs font-semibold text-slate-900 mb-3">
            Hydraulic Pressure (psi) & Airspeed (kts)
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="t" stroke="#64748b" fontSize={11} unit="s" />
                <YAxis yAxisId="left" stroke="#1d4ed8" fontSize={11} domain={[0, 3400]} />
                <YAxis yAxisId="right" orientation="right" stroke="#475569" fontSize={11} domain={[80, 240]} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a', fontSize: 12 }} />
                <Line yAxisId="left" type="monotone" dataKey="hydraulic_pressure_psi" name="Hydraulic (psi)" stroke="#1d4ed8" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="airspeed_kts" name="Airspeed (kts)" stroke="#475569" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-lg p-4 overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold text-slate-900">
            Live Simulated Telemetry Parameters ({latest.aircraft_model})
          </h4>
          <span className="text-[11px] text-slate-500">
            Backend: {latest.simulator_backend} · t={latest.sim_time_sec.toFixed(1)}s
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="py-2 pr-3">Parameter</th>
              <th className="py-2 pr-3">Value</th>
              <th className="py-2 pr-3">Unit</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orderedKeys.map((key) => {
              const param = latest.parameters[key];
              if (!param) return null;
              return (
                <tr key={key} className="hover:bg-slate-50">
                  <td className="py-2 pr-3 font-medium text-slate-800">{param.name}</td>
                  <td className="py-2 pr-3 font-mono-telemetry text-slate-900">
                    {param.value === null || param.value === undefined ? 'UNAVAILABLE' : String(param.value)}
                  </td>
                  <td className="py-2 pr-3 text-slate-500">{param.unit}</td>
                  <td className="py-2 pr-3">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${badgeClass(param.status)}`}>
                      {param.status}
                    </span>
                  </td>
                  <td className="py-2 text-slate-500 font-mono-telemetry">{param.source}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
