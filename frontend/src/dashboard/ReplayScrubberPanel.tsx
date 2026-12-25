import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { api } from '../services/api';
import type { SessionSummary, TelemetryFrame, TimelineEvent } from '../types/aeronivara';

interface Props {
  sessionId: string | null;
}

export const ReplayScrubberPanel: React.FC<Props> = ({ sessionId }) => {
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [snapshots, setSnapshots] = useState<TelemetryFrame[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    setPlaying(false);
    setIndex(0);
    api
      .getSessionSnapshots(sessionId)
      .then((res) => {
        setSession(res.session);
        setSnapshots(res.snapshots);
        setTimeline(res.timeline);
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    if (!playing || snapshots.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => {
        if (prev >= snapshots.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 300);
    return () => window.clearInterval(timer);
  }, [playing, snapshots.length]);

  const jumpToTime = (simTimeSec: number) => {
    if (snapshots.length === 0) return;
    let bestIdx = 0;
    let bestDiff = Infinity;
    snapshots.forEach((s, i) => {
      const diff = Math.abs(s.sim_time_sec - simTimeSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    });
    setIndex(bestIdx);
  };

  if (!sessionId) {
    return (
      <div className="panel-surface rounded-lg p-4 text-xs text-slate-500">
        Select a session in History above to open the Replay Timeline Scrubber.
      </div>
    );
  }

  const current = snapshots[index];

  return (
    <div className="panel-surface rounded-lg p-4 flex flex-col gap-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900">Session Replay Scrubber</h4>
          <p className="text-[11px] text-slate-500">
            {session ? `${session.scenario_name} (${session.session_id}, seed=${session.seed})` : sessionId}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={snapshots.length <= 1}
            onClick={() => setPlaying((p) => !p)}
            className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer"
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <span className="font-mono-telemetry text-slate-600 text-[11px]">
            {snapshots.length > 0
              ? `Frame ${index + 1}/${snapshots.length} (t=${current?.sim_time_sec.toFixed(1)}s)`
              : '0 recorded frames'}
          </span>
        </div>
      </div>

      {snapshots.length > 0 ? (
        <>
          <input
            type="range"
            aria-label="Replay timeline scrubber"
            min={0}
            max={Math.max(0, snapshots.length - 1)}
            value={index}
            onChange={(e) => {
              setPlaying(false);
              setIndex(Number(e.target.value));
            }}
            className="w-full accent-blue-600 cursor-pointer"
          />

          {current && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-telemetry">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2">
                <div className="text-[10px] text-slate-500">Altitude</div>
                <div className="text-slate-900 font-semibold">{current.parameters.altitude_ft?.value ?? '--'} ft</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2">
                <div className="text-[10px] text-slate-500">Airspeed</div>
                <div className="text-slate-900 font-semibold">{current.parameters.airspeed_kts?.value ?? '--'} kts</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2">
                <div className="text-[10px] text-slate-500">Engine ITT</div>
                <div className="text-slate-900 font-semibold">{current.parameters.engine_temp_c?.value ?? '--'} °C</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2">
                <div className="text-[10px] text-slate-500">Bus / Hyd</div>
                <div className="text-slate-900 font-semibold">
                  {current.parameters.bus_voltage_v?.value ?? '--'}V /{' '}
                  {current.parameters.hydraulic_pressure_psi?.value ?? '--'}psi
                </div>
              </div>
            </div>
          )}

          {timeline.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500">Jump to Event</div>
              <div className="flex flex-wrap gap-1.5">
                {timeline.slice(0, 12).map((ev) => (
                  <button
                    key={ev.event_id}
                    type="button"
                    onClick={() => jumpToTime(ev.sim_time_sec)}
                    className="px-2 py-0.5 rounded-md bg-white hover:bg-blue-50 border border-slate-200 text-[10px] text-slate-700 hover:text-blue-700 cursor-pointer"
                  >
                    t={ev.sim_time_sec.toFixed(1)}s: {ev.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="text-slate-500 border border-dashed border-slate-200 rounded-md p-4 text-center">
          No telemetry snapshots recorded for this session yet. Start the simulation to record frames.
        </div>
      )}
    </div>
  );
};
