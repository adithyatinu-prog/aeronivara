import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CorrelationReport, ParameterStatus, TelemetryFrame } from '../types/aeronivara';

interface Props {
  telemetry: TelemetryFrame;
  correlation: CorrelationReport;
}

type SubsystemKey = 'airframe' | 'engine' | 'electrical' | 'hydraulic' | 'navigation' | 'cabin';

const STATUS_COLORS: Record<ParameterStatus, number> = {
  normal: 0x2563eb,
  warning: 0xd97706,
  abnormal: 0xdc2626,
  unavailable: 0x94a3b8,
  unknown: 0x7c3aed,
};

function getSubsystemStatus(key: SubsystemKey, telemetry: TelemetryFrame, correlation: CorrelationReport): ParameterStatus {
  const p = telemetry.parameters;
  if (key === 'engine') return p.engine_status?.status ?? 'normal';
  if (key === 'electrical') return p.main_elec_status?.status ?? 'normal';
  if (key === 'hydraulic') return p.hydraulic_status?.status ?? 'normal';
  if (key === 'navigation') return p.nav_available?.status ?? 'normal';
  if (key === 'cabin') {
    const pilotFault = correlation.active_faults.find((f) => f.subsystem === 'pilot_monitoring');
    if (pilotFault) return pilotFault.severity === 'critical' ? 'abnormal' : 'warning';
    return 'normal';
  }
  const hasConflict = correlation.active_faults.some((f) => f.subsystem === 'sensors');
  return hasConflict ? 'warning' : 'normal';
}

export const AircraftDigitalTwin: React.FC<Props> = ({ telemetry, correlation }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedPart, setSelectedPart] = useState<SubsystemKey>('airframe');
  const meshesRef = useRef<Record<SubsystemKey, THREE.Mesh[]>>({
    airframe: [],
    engine: [],
    electrical: [],
    hydraulic: [],
    navigation: [],
    cabin: [],
  });
  const aircraftGroupRef = useRef<THREE.Group | null>(null);
  const attitudeRef = useRef({ pitch: 0, roll: 0 });

  attitudeRef.current = {
    pitch: Number(telemetry.parameters.pitch_deg?.value ?? 0) * (Math.PI / 180),
    roll: Number(telemetry.parameters.roll_deg?.value ?? 0) * (Math.PI / 180),
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 300;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(5.2, 3.1, 6.2);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const grid = new THREE.GridHelper(16, 16, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = -1.6;
    scene.add(grid);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(5, 8, 5);
    scene.add(dirLight);

    const aircraft = new THREE.Group();
    aircraftGroupRef.current = aircraft;
    scene.add(aircraft);

    const makeMat = (color: number) =>
      new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.45 });

    // Fuselage (airframe)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 4.4, 18), makeMat(0x38bdf8));
    fuselage.rotation.x = Math.PI / 2;
    fuselage.userData.subsystem = 'airframe';
    aircraft.add(fuselage);

    // Nose cone (navigation)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 18), makeMat(0x38bdf8));
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 2.65;
    nose.userData.subsystem = 'navigation';
    aircraft.add(nose);

    // Cabin canopy
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 1.1), makeMat(0x38bdf8));
    cabin.position.set(0, 0.28, 1.0);
    cabin.userData.subsystem = 'cabin';
    aircraft.add(cabin);

    // Main Wings (hydraulic actuators)
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 0.95), makeMat(0x38bdf8));
    wing.position.set(0, 0.02, 0.2);
    wing.userData.subsystem = 'hydraulic';
    aircraft.add(wing);

    // Tailplane & Vertical Stabilizer
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.55), makeMat(0x38bdf8));
    hTail.position.set(0, 0.08, -2.0);
    hTail.userData.subsystem = 'airframe';
    aircraft.add(hTail);

    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.65), makeMat(0x38bdf8));
    vTail.position.set(0, 0.5, -1.95);
    vTail.userData.subsystem = 'airframe';
    aircraft.add(vTail);

    // Left & Right Engines
    const engL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.95, 14), makeMat(0x38bdf8));
    engL.rotation.x = Math.PI / 2;
    engL.position.set(-1.35, -0.05, 0.55);
    engL.userData.subsystem = 'engine';
    aircraft.add(engL);

    const engR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.95, 14), makeMat(0x38bdf8));
    engR.rotation.x = Math.PI / 2;
    engR.position.set(1.35, -0.05, 0.55);
    engR.userData.subsystem = 'engine';
    aircraft.add(engR);

    // Electrical Bus Pod (belly avionics bay)
    const elecPod = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 1.0), makeMat(0x38bdf8));
    elecPod.position.set(0, -0.32, 0.4);
    elecPod.userData.subsystem = 'electrical';
    aircraft.add(elecPod);

    meshesRef.current = {
      airframe: [fuselage, hTail, vTail],
      engine: [engL, engR],
      electrical: [elecPod],
      hydraulic: [wing],
      navigation: [nose],
      cabin: [cabin],
    };

    // Orbit drag + zoom + click raycast
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let theta = 0.72;
    let phi = 1.08;
    let radius = 8.2;

    const updateCamera = () => {
      camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
      camera.position.y = radius * Math.cos(phi);
      camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
      camera.lookAt(0, 0, 0);
    };
    updateCamera();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(aircraft.children, false);
      if (hits.length > 0) {
        const sub = hits[0].object.userData.subsystem as SubsystemKey | undefined;
        if (sub) setSelectedPart(sub);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      theta -= dx * 0.008;
      phi = Math.max(0.3, Math.min(2.6, phi - dy * 0.008));
      updateCamera();
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      radius = Math.max(4.5, Math.min(14, radius + e.deltaY * 0.005));
      updateCamera();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (aircraftGroupRef.current) {
        aircraftGroupRef.current.rotation.x = -attitudeRef.current.pitch;
        aircraftGroupRef.current.rotation.z = -attitudeRef.current.roll;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  }, []);

  // Update subsystem colors dynamically when telemetry changes
  useEffect(() => {
    (Object.keys(meshesRef.current) as SubsystemKey[]).forEach((key) => {
      const status = getSubsystemStatus(key, telemetry, correlation);
      const color = STATUS_COLORS[status];
      meshesRef.current[key].forEach((mesh) => {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(color);
      });
    });
  }, [telemetry, correlation]);

  const selectedStatus = getSubsystemStatus(selectedPart, telemetry, correlation);
  const p = telemetry.parameters;

  const partDetails: Record<SubsystemKey, string> = {
    airframe: `Pitch ${p.pitch_deg?.value ?? '--'} deg | Roll ${p.roll_deg?.value ?? '--'} deg | IAS ${p.airspeed_kts?.value ?? '--'} kts`,
    engine: `Status: ${p.engine_status?.value ?? '--'} | ITT: ${p.engine_temp_c?.value ?? '--'} C | Oil: ${p.engine_oil_pressure_psi?.value ?? '--'} psi`,
    electrical: `Main: ${p.main_elec_status?.value ?? '--'} | Backup: ${p.backup_elec_status?.value ?? '--'} | Bus: ${p.bus_voltage_v?.value ?? '--'} V`,
    hydraulic: `Status: ${p.hydraulic_status?.value ?? '--'} | Pressure: ${p.hydraulic_pressure_psi?.value ?? '--'} psi`,
    navigation: `Nav: ${String(p.nav_available?.value)} | GPS: ${String(p.gps_available?.value)} | Comm: ${String(p.comm_available?.value)}`,
    cabin: `Pilot Monitoring (Simulated): ${correlation.active_faults.find((f) => f.subsystem === 'pilot_monitoring')?.title ?? 'Nominal'}`,
  };

  return (
    <div className="panel-surface rounded-lg p-4 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">
            Aircraft Digital Twin (Illustrative 3D Model)
          </h3>
          <p className="text-[11px] text-slate-500">
            Drag to rotate, scroll to zoom, click any component to inspect live status.
          </p>
        </div>
        <div className="flex gap-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-600"><span className="w-2 h-2 rounded-full bg-blue-600" />Normal</span>
          <span className="inline-flex items-center gap-1 text-slate-600"><span className="w-2 h-2 rounded-full bg-amber-500" />Warn</span>
          <span className="inline-flex items-center gap-1 text-slate-600"><span className="w-2 h-2 rounded-full bg-red-600" />Abnormal</span>
          <span className="inline-flex items-center gap-1 text-slate-600"><span className="w-2 h-2 rounded-full bg-slate-400" />Unavail</span>
        </div>
      </div>

      <div ref={mountRef} className="w-full h-64 rounded-md border border-slate-200 overflow-hidden cursor-grab active:cursor-grabbing bg-[#f8fafc]" />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="uppercase font-semibold text-slate-700">{selectedPart}:</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase border ${
              selectedStatus === 'normal'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : selectedStatus === 'warning'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : selectedStatus === 'abnormal'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {selectedStatus}
          </span>
        </div>
        <span className="font-mono-telemetry text-slate-700">{partDetails[selectedPart]}</span>
      </div>
    </div>
  );
};
