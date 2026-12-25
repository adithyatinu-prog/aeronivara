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
      return 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20';
    case 'warning':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'abnormal':
      return 'bg-red-500/15 text-red-300 border-red-500/30';
    case 'unavailable':
      return 'bg-slate-700/60 text-slate-300 border-slate-600';
    default:
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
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
        <div className="panel-surface rounded-lg p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
            Engine ITT (C) & Bus Voltage (V)
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="t" stroke="#64748b" fontSize={11} unit="s" />
                <YAxis yAxisId="left" stroke="#f59e0b" fontSize={11} domain={['auto', 'auto']} />
                <YAxis yAxisId="right" orientation="right" stroke="#38bdf8" fontSize={11} domain={[18, 30]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Line yAxisId="left" type="monotone" dataKey="engine_temp_c" name="Engine ITT (C)" stroke="#f59e0b" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="bus_voltage_v" name="Bus Voltage (V)" stroke="#38bdf8" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-surface rounded-lg p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
            Hydraulic Pressure (psi) & Airspeed (kts)
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="t" stroke="#64748b" fontSize={11} unit="s" />
                <YAxis yAxisId="left" stroke="#22d3ee" fontSize={11} domain={[0, 3400]} />
                <YAxis yAxisId="right" orientation="right" stroke="#a78bfa" fontSize={11} domain={[80, 240]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Line yAxisId="left" type="monotone" dataKey="hydraulic_pressure_psi" name="Hydraulic (psi)" stroke="#22d3ee" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="airspeed_kts" name="Airspeed (kts)" stroke="#a78bfa" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3 overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Live Simulated Telemetry Parameters ({latest.aircraft_model})
          </h4>
          <span className="text-[11px] text-slate-400">
            Backend: {latest.simulator_backend} | t={latest.sim_time_sec.toFixed(1)}s
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="py-1.5 pr-3">Parameter</th>
              <th className="py-1.5 pr-3">Value</th>
              <th className="py-1.5 pr-3">Unit</th>
              <th className="py-1.5 pr-3">Status</th>
              <th className="py-1.5">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {orderedKeys.map((key) => {
              const param = latest.parameters[key];
              if (!param) return null;
              return (
                <tr key={key} className="hover:bg-slate-800/30">
                  <td className="py-1.5 pr-3 font-medium text-slate-200">{param.name}</td>
                  <td className="py-1.5 pr-3 font-mono-telemetry text-slate-100">
                    {param.value === null || param.value === undefined ? 'UNAVAILABLE' : String(param.value)}
                  </td>
                  <td className="py-1.5 pr-3 text-slate-400">{param.unit}</td>
                  <td className="py-1.5 pr-3">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-semibold ${badgeClass(param.status)}`}>
                      {param.status}
                    </span>
                  </td>
                  <td className="py-1.5 text-slate-400 font-mono-telemetry">{param.source}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
