import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { CorrelationReport, DependencyGraphData } from '../types/aeronivara';

interface Props {
  correlation: CorrelationReport;
}

const NODE_POSITIONS: Record<string, { x: number; y: number; label: string }> = {
  ENG_OVERTEMP: { x: 95, y: 65, label: 'ENG_OVERTEMP' },
  HYD_LOW_PRESSURE: { x: 95, y: 175, label: 'HYD_LOW_PRESSURE' },
  ELEC_BUS_DROP: { x: 300, y: 65, label: 'ELEC_BUS_DROP' },
  NAV_SENSOR_UNAVAILABLE: { x: 520, y: 42, label: 'NAV_SENSOR_UNAVAIL' },
  COMM_LOSS: { x: 520, y: 112, label: 'COMM_LOSS' },
  SENSOR_IAS_CONFLICT: { x: 300, y: 175, label: 'SENSOR_IAS_CONFLICT' },
  PILOT_HIGH_WORKLOAD: { x: 520, y: 185, label: 'PILOT_HIGH_WORKLOAD' },
};

export const DependencyGraphView: React.FC<Props> = ({ correlation }) => {
  const [graph, setGraph] = useState<DependencyGraphData | null>(null);
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number>(0);

  useEffect(() => {
    api.getDependencyGraph().then(setGraph).catch(() => {});
  }, []);

  const activeCodes = new Set(correlation.active_faults.map((f) => f.code));
  const selectedEdge = graph?.edges[selectedEdgeIdx];

  const liveRelationship = selectedEdge
    ? correlation.relationships.find(
        (r) =>
          (r.source_fault_code === selectedEdge.source_code &&
            r.target_fault_code === selectedEdge.target_code) ||
          (r.source_fault_code === selectedEdge.target_code &&
            r.target_fault_code === selectedEdge.source_code)
      )
    : undefined;

  return (
    <div className="panel-surface rounded-lg p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">
            Interactive Fault Dependency Graph
          </h3>
          <p className="text-[11px] text-slate-500">
            Click any edge to inspect the explicit rule, confidence, and live evidence.
          </p>
        </div>
        <div className="flex gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />Active Fault
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-0.5 bg-blue-600 inline-block" />Supported Link
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" />Possible Cascade
          </span>
        </div>
      </div>

      {!graph ? (
        <div className="text-xs text-slate-500 py-6 text-center">Loading dependency graph...</div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 items-start">
          <div className="xl:col-span-2 bg-slate-50 border border-slate-200 rounded-md p-2 overflow-x-auto">
            <svg viewBox="0 0 640 230" className="w-full min-w-[520px] h-56" role="img" aria-label="Fault dependency graph">
              <defs>
                <marker id="arrow-blue" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" fill="#2563eb" />
                </marker>
                <marker id="arrow-amber" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" fill="#d97706" />
                </marker>
                <marker id="arrow-red" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" fill="#dc2626" />
                </marker>
              </defs>

              {graph.edges.map((edge, idx) => {
                const src = NODE_POSITIONS[edge.source_code];
                const dst = NODE_POSITIONS[edge.target_code];
                if (!src || !dst) return null;
                const bothActive = activeCodes.has(edge.source_code) && activeCodes.has(edge.target_code);
                const isSelected = idx === selectedEdgeIdx;
                const stroke = bothActive
                  ? '#dc2626'
                  : edge.relationship_type === 'supported_dependency'
                  ? '#2563eb'
                  : '#d97706';
                const marker = bothActive
                  ? 'url(#arrow-red)'
                  : edge.relationship_type === 'supported_dependency'
                  ? 'url(#arrow-blue)'
                  : 'url(#arrow-amber)';

                return (
                  <g
                    key={`${edge.source_code}-${edge.target_code}`}
                    onClick={() => setSelectedEdgeIdx(idx)}
                    className="cursor-pointer"
                  >
                    <line x1={src.x} y1={src.y} x2={dst.x} y2={dst.y} stroke="transparent" strokeWidth={14} />
                    <line
                      x1={src.x}
                      y1={src.y}
                      x2={dst.x}
                      y2={dst.y}
                      stroke={stroke}
                      strokeWidth={isSelected ? 3.5 : bothActive ? 2.8 : 1.8}
                      strokeDasharray={edge.relationship_type === 'possible_cascade' ? '5 4' : undefined}
                      opacity={isSelected || bothActive ? 1 : 0.6}
                      markerEnd={marker}
                    />
                  </g>
                );
              })}

              {Object.entries(NODE_POSITIONS).map(([code, pos]) => {
                const isActive = activeCodes.has(code);
                return (
                  <g key={code}>
                    <rect
                      x={pos.x - 74}
                      y={pos.y - 16}
                      width={148}
                      height={32}
                      rx={6}
                      fill={isActive ? '#fef2f2' : '#ffffff'}
                      stroke={isActive ? '#dc2626' : '#cbd5e1'}
                      strokeWidth={isActive ? 2 : 1.2}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 4}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontFamily="ui-monospace, monospace"
                      fill={isActive ? '#991b1b' : '#1e293b'}
                    >
                      {pos.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs space-y-2">
            <div className="text-[11px] font-semibold text-blue-700">Selected Rule Detail</div>
            {selectedEdge ? (
              <>
                <div className="font-mono-telemetry text-slate-900 font-semibold">
                  {selectedEdge.source_code} → {selectedEdge.target_code}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] uppercase">
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                    {selectedEdge.relationship_type}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200 font-medium">
                    Confidence: {Math.round(selectedEdge.confidence * 100)}%
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{selectedEdge.explanation}</p>
                <div className="pt-2 border-t border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 mb-1">Live Status</div>
                  {liveRelationship ? (
                    <div className="text-red-700 font-medium">
                      Both faults are currently active in this simulation session.
                    </div>
                  ) : (
                    <div className="text-slate-500">
                      Rule not simultaneously triggered in current state.
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
