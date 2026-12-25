import React, { useEffect, useState } from 'react';
import { ChevronRight, Play, X } from 'lucide-react';
import { api } from '../services/api';

type TabId = 'overview' | 'telemetry' | 'intelligence' | 'assistant' | 'scenarios' | 'evaluation' | 'kb';

interface Props {
  onStateUpdate: (packet: any) => void;
  onNavigateTab: (tab: TabId) => void;
  onClose: () => void;
}

const DEMO_STEPS: Array<{ timeLabel: string; title: string; detail: string; tab: TabId }> = [
  {
    timeLabel: '0:00',
    title: 'Nominal Cruise & Baseline',
    detail: 'Scenario 7 (Multiple Simultaneous Failures) initialized at 12,000 ft. Observe normal blue status on the 3D Digital Twin.',
    tab: 'overview',
  },
  {
    timeLabel: '0:30',
    title: 'Electrical Bus Undervoltage',
    detail: 'At t=4s, main electrical bus drops offline and backup battery engages. Live telemetry plots begin diverging.',
    tab: 'telemetry',
  },
  {
    timeLabel: '1:00',
    title: 'Engine Overtemp & Nav Loss',
    detail: 'Staggered engine thermal/oil fault (t=8s) and navigation sensor loss (t=12s) appear as distinct faults.',
    tab: 'intelligence',
  },
  {
    timeLabel: '1:40',
    title: 'Multi-Fault Graph & Alert Grouping',
    detail: 'Inspect supported dependencies (ELEC_BUS_DROP -> NAV_SENSOR_UNAVAILABLE) and priority alert groups without hiding any fault.',
    tab: 'intelligence',
  },
  {
    timeLabel: '2:15',
    title: 'Grounded Explanation Assistant',
    detail: 'Ask "Are multiple failures connected?" to see cited, deterministic reasoning with uncertainty notes.',
    tab: 'assistant',
  },
  {
    timeLabel: '2:45',
    title: 'Evaluation & After-Action PDF',
    detail: 'Review measured detection delays, false alarms, and missed faults across all 9 scenarios, or export PDF report.',
    tab: 'evaluation',
  },
];

export const GuidedDemoBar: React.FC<Props> = ({ onStateUpdate, onNavigateTab, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [started, setStarted] = useState(false);

  const startWalkthrough = async () => {
    const resetPacket = await api.resetSimulation('multiple_simultaneous_failures', 42);
    onStateUpdate(resetPacket);
    const startPacket = await api.startSimulation();
    onStateUpdate(startPacket);
    setStarted(true);
    setStepIdx(0);
    onNavigateTab(DEMO_STEPS[0].tab);
  };

  useEffect(() => {
    if (!started) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= DEMO_STEPS.length - 1) return prev;
        const next = prev + 1;
        onNavigateTab(DEMO_STEPS[next].tab);
        return next;
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [started, onNavigateTab]);

  const step = DEMO_STEPS[stepIdx];

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="space-y-0.5 max-w-3xl">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white font-mono-telemetry text-[10px] font-semibold">
            DEMO {stepIdx + 1}/{DEMO_STEPS.length} · {step.timeLabel}
          </span>
          <span className="font-semibold text-slate-900">{step.title}</span>
        </div>
        <p className="text-slate-700 text-[11px]">{step.detail}</p>
      </div>
      <div className="flex items-center gap-2">
        {!started ? (
          <button
            type="button"
            onClick={startWalkthrough}
            className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" /> Start 3-Min Demo
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              const next = (stepIdx + 1) % DEMO_STEPS.length;
              setStepIdx(next);
              onNavigateTab(DEMO_STEPS[next].tab);
            }}
            className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            Next Step <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit demo mode"
          className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
