import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Elias60BoneName } from '../../game/eliasModel';
import type { ProjectedActorSkeleton, IkEndEffectorId } from '../directorActors';
import { pushBridgeUndoSnapshot, saveDirectorAutosave, type DirectorRuntimeBridge } from '../directorStore';
import type { DirectorAnyBoneName, DirectorCharacterAction, DirectorCharacterIK, DirectorScene } from '../types';

interface SkeletonOverlayProps {
  bridgeRef: React.MutableRefObject<DirectorRuntimeBridge>;
  onCommitScene: (updater: (prev: DirectorScene) => DirectorScene) => void;
  onSelectBone: (bone: DirectorAnyBoneName) => void;
}

const MAJOR_BONES = new Set<Elias60BoneName>([
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck',
  'head',
  'clavicle_l',
  'arm_l',
  'forearm_l',
  'hand_l',
  'clavicle_r',
  'arm_r',
  'forearm_r',
  'hand_r',
  'thigh_l',
  'shin_l',
  'foot_l',
  'thigh_r',
  'shin_r',
  'foot_r',
]);

const BONE_LABELS: Partial<Record<Elias60BoneName, string>> = {
  pelvis: 'Pelvis',
  spine_01: 'Spine 1',
  spine_02: 'Spine 2',
  spine_03: 'Chest',
  neck: 'Neck',
  head: 'Head',
  clavicle_l: 'L Clav',
  arm_l: 'L Arm',
  forearm_l: 'L Elbow',
  hand_l: 'L Hand',
  clavicle_r: 'R Clav',
  arm_r: 'R Arm',
  forearm_r: 'R Elbow',
  hand_r: 'R Hand',
  thigh_l: 'L Thigh',
  shin_l: 'L Knee',
  foot_l: 'L Foot',
  thigh_r: 'R Thigh',
  shin_r: 'R Knee',
  foot_r: 'R Foot',
};

function findActiveAction(scene: DirectorScene, t: number, selectedItemId: string | null): DirectorCharacterAction | null {
  const actions = scene.tracks.characterActions;
  if (actions.length === 0) return null;
  const byId = selectedItemId ? actions.find((a) => a.id === selectedItemId) : undefined;
  if (byId) return byId;
  return [...actions].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0] ?? null;
}

export function SkeletonOverlay({
  bridgeRef,
  onCommitScene,
  onSelectBone,
}: SkeletonOverlayProps) {
  const [projection, setProjection] = useState<ProjectedActorSkeleton | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 720 });
  const gizmoDragRef = useRef<{
    bone: DirectorAnyBoneName;
    axis: 'xy' | 'z';
    startX: number;
    startY: number;
    startRot: [number, number, number];
    actionId: string;
    pushedUndo: boolean;
  } | null>(null);
  const ikDragRef = useRef<{
    effector: IkEndEffectorId;
    startX: number;
    startY: number;
    startWorld: [number, number, number];
    actionId: string;
    pushedUndo: boolean;
  } | null>(null);

  useEffect(() => {
    let raf = 0;
    let lastTs = 0;
    const step = (ts: number) => {
      raf = requestAnimationFrame(step);
      if (ts - lastTs < 32) return;
      lastTs = ts;
      const b = bridgeRef.current;
      if (!b.open || (!b.poseModeEnabled && !b.showLayoutGuides)) {
        setProjection((prev) => (prev ? null : prev));
        return;
      }
      const vw = b.viewportSize.width || window.innerWidth;
      const vh = b.viewportSize.height || window.innerHeight;
      setViewport((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

      if (!b.poseModeEnabled || !b.actorPoolRef || !(b.activeCameraRef instanceof THREE.Camera)) {
        setProjection((prev) => (prev ? null : prev));
        return;
      }
      const activeAction = findActiveAction(b.scene, b.t, b.selectedItemId);
      const charId = activeAction?.characterId ?? b.scene.tracks.characterActions[0]?.characterId ?? 'elias';
      const nextProj = b.actorPoolRef.getProjectedSkeleton(charId, b.activeCameraRef, vw, vh);
      setProjection(nextProj);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [bridgeRef]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const b = bridgeRef.current;
      if (gizmoDragRef.current) {
        const drag = gizmoDragRef.current;
        if (!drag.pushedUndo) {
          pushBridgeUndoSnapshot(b);
          drag.pushedUndo = true;
        }
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        const nextRot: [number, number, number] = [...drag.startRot];
        if (drag.axis === 'z') {
          nextRot[2] = Math.max(-2.6, Math.min(2.6, Math.round((drag.startRot[2] + dx * 0.012) * 1000) / 1000));
        } else {
          nextRot[1] = Math.max(-2.6, Math.min(2.6, Math.round((drag.startRot[1] + dx * 0.012) * 1000) / 1000));
          nextRot[0] = Math.max(-2.6, Math.min(2.6, Math.round((drag.startRot[0] + dy * 0.012) * 1000) / 1000));
        }
        onCommitScene((prev) => ({
          ...prev,
          tracks: {
            ...prev.tracks,
            characterActions: prev.tracks.characterActions.map((a) =>
              a.id === drag.actionId
                ? {
                    ...a,
                    pose: {
                      ...(a.pose ?? {}),
                      [drag.bone]: nextRot,
                    },
                  }
                : a,
            ),
          },
        }));
      } else if (ikDragRef.current) {
        const drag = ikDragRef.current;
        if (!drag.pushedUndo) {
          pushBridgeUndoSnapshot(b);
          drag.pushedUndo = true;
        }
        const cam = b.activeCameraRef instanceof THREE.Camera ? b.activeCameraRef : null;
        const dx = (e.clientX - drag.startX) * 0.0042;
        const dy = -(e.clientY - drag.startY) * 0.0042;
        let wx = drag.startWorld[0] + dx;
        let wy = drag.startWorld[1] + dy;
        let wz = drag.startWorld[2];
        if (cam) {
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
          wx = drag.startWorld[0] + right.x * dx + up.x * dy;
          wy = drag.startWorld[1] + right.y * dx + up.y * dy;
          wz = drag.startWorld[2] + right.z * dx + up.z * dy;
        }
        const targetVec: [number, number, number] = [
          Math.round(wx * 1000) / 1000,
          Math.round(wy * 1000) / 1000,
          Math.round(wz * 1000) / 1000,
        ];
        onCommitScene((prev) => ({
          ...prev,
          tracks: {
            ...prev.tracks,
            characterActions: prev.tracks.characterActions.map((a) => {
              if (a.id !== drag.actionId) return a;
              const prevHandle = a.ik?.[drag.effector];
              const nextIk: DirectorCharacterIK = {
                ...(a.ik ?? {}),
                [drag.effector]: {
                  enabled: true,
                  target: targetVec,
                  swivel: prevHandle?.swivel ?? 0,
                },
              };
              return { ...a, ik: nextIk };
            }),
          },
        }));
      }
    };

    const onPointerUp = () => {
      if (gizmoDragRef.current || ikDragRef.current) {
        saveDirectorAutosave(bridgeRef.current.scene);
      }
      gizmoDragRef.current = null;
      ikDragRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [bridgeRef, onCommitScene]);

  const b = bridgeRef.current;
  if (!b.open || (!b.poseModeEnabled && !b.showLayoutGuides)) {
    return null;
  }

  const activeAction = findActiveAction(b.scene, b.t, b.selectedItemId);
  const jointByName = new Map(projection?.joints.map((j) => [j.name, j]) ?? []);
  const selectedJoint = jointByName.get(b.selectedBone as Elias60BoneName) ?? null;

  return (
    <div
      data-testid="director-skeleton-overlay"
      className="fixed inset-0 z-30 pointer-events-none select-none"
    >
      {/* Safe-Zone & Rule-of-Thirds Layout Guides */}
      {b.showLayoutGuides && (
        <svg
          width={viewport.width}
          height={viewport.height}
          className="absolute inset-0 pointer-events-none"
        >
          {/* Rule of thirds */}
          <line x1={viewport.width * 0.333} y1={0} x2={viewport.width * 0.333} y2={viewport.height} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 6" />
          <line x1={viewport.width * 0.667} y1={0} x2={viewport.width * 0.667} y2={viewport.height} stroke="rgba(255,140,175,0.34)" strokeDasharray="6 4" />
          <line x1={0} y1={viewport.height * 0.333} x2={viewport.width} y2={viewport.height * 0.333} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 6" />
          <line x1={0} y1={viewport.height * 0.667} x2={viewport.width} y2={viewport.height * 0.667} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 6" />

          {/* Main Menu left safe box */}
          <rect
            x={viewport.width * 0.03}
            y={viewport.height * 0.12}
            width={Math.min(460, viewport.width * 0.44)}
            height={viewport.height * 0.72}
            fill="rgba(70,150,255,0.06)"
            stroke="rgba(110,185,255,0.45)"
            strokeDasharray="6 4"
          />
          <text
            x={viewport.width * 0.04}
            y={viewport.height * 0.145}
            fill="rgba(155,210,255,0.85)"
            fontSize="11"
            fontFamily="monospace"
          >
            MAIN MENU SAFE ZONE (KEEP FACE CLEAR)
          </text>

          {/* Title screen center logo safe box */}
          <rect
            x={viewport.width * 0.25}
            y={viewport.height * 0.28}
            width={viewport.width * 0.5}
            height={viewport.height * 0.42}
            fill="rgba(255,90,130,0.04)"
            stroke="rgba(255,120,155,0.38)"
            strokeDasharray="4 4"
          />
          <text
            x={viewport.width * 0.26}
            y={viewport.height * 0.31}
            fill="rgba(255,165,190,0.8)"
            fontSize="11"
            fontFamily="monospace"
          >
            TITLE LOGO SAFE BOX
          </text>
        </svg>
      )}

      {/* 60-Bone Skeleton Wireframe */}
      {b.poseModeEnabled && projection && (
        <>
          <svg
            width={viewport.width}
            height={viewport.height}
            className="absolute inset-0 pointer-events-none"
          >
            {projection.joints.map((j) => {
              if (!j.parent || !j.visible) return null;
              const p = jointByName.get(j.parent);
              if (!p || !p.visible) return null;
              const isSelectedBranch = j.name === b.selectedBone || p.name === b.selectedBone;
              return (
                <line
                  key={`line-${j.name}`}
                  x1={p.x}
                  y1={p.y}
                  x2={j.x}
                  y2={j.y}
                  stroke={isSelectedBranch ? '#ff477e' : 'rgba(235, 242, 255, 0.68)'}
                  strokeWidth={isSelectedBranch ? 2.4 : 1.4}
                />
              );
            })}

            {/* Selected bone drag gizmo ring */}
            {selectedJoint && selectedJoint.visible && (
              <g>
                <circle
                  cx={selectedJoint.x}
                  cy={selectedJoint.y}
                  r={40}
                  fill="none"
                  stroke="rgba(255, 110, 155, 0.85)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
                <circle
                  cx={selectedJoint.x}
                  cy={selectedJoint.y}
                  r={50}
                  fill="none"
                  stroke="rgba(90, 185, 255, 0.72)"
                  strokeWidth={1.6}
                />
              </g>
            )}
          </svg>

          {/* Interactive Selected Bone Drag Gizmo Handles */}
          {selectedJoint && selectedJoint.visible && activeAction && (
            <>
              <button
                type="button"
                aria-label={`Rotate ${selectedJoint.name} Pitch/Yaw`}
                title="Drag to rotate Pitch/Yaw"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const cur = activeAction.pose?.[b.selectedBone] ?? [0, 0, 0];
                  gizmoDragRef.current = {
                    bone: b.selectedBone,
                    axis: 'xy',
                    startX: e.clientX,
                    startY: e.clientY,
                    startRot: [cur[0], cur[1], cur[2]],
                    actionId: activeAction.id,
                    pushedUndo: false,
                  };
                }}
                style={{
                  left: selectedJoint.x - 24,
                  top: selectedJoint.y - 24,
                }}
                className="absolute w-12 h-12 rounded-full border-2 border-[#ff5d8f] bg-[#ff477e]/15 pointer-events-auto cursor-grab active:cursor-grabbing"
              />
              <button
                type="button"
                aria-label={`Rotate ${selectedJoint.name} Roll Z`}
                title="Drag horizontally for Z Roll"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const cur = activeAction.pose?.[b.selectedBone] ?? [0, 0, 0];
                  gizmoDragRef.current = {
                    bone: b.selectedBone,
                    axis: 'z',
                    startX: e.clientX,
                    startY: e.clientY,
                    startRot: [cur[0], cur[1], cur[2]],
                    actionId: activeAction.id,
                    pushedUndo: false,
                  };
                }}
                style={{
                  left: selectedJoint.x + 36,
                  top: selectedJoint.y - 12,
                }}
                className="absolute w-6 h-6 rounded-full bg-[#47a3ff] border border-white text-[9px] font-bold text-black pointer-events-auto cursor-ew-resize flex items-center justify-center"
              >
                Z
              </button>
            </>
          )}

          {/* Tappable Bone Dots */}
          {projection.joints.map((j) => {
            if (!j.visible) return null;
            const isMajor = MAJOR_BONES.has(j.name);
            const isSelected = j.name === b.selectedBone;
            const size = isSelected ? 16 : isMajor ? 12 : 7;
            if (!isMajor && !isSelected && !String(b.selectedBone).includes('thumb') && !String(b.selectedBone).includes('index') && !String(b.selectedBone).includes('eye')) {
              // Render subtle finger/face nodes only as small non-intrusive markers
              return (
                <button
                  key={`dot-${j.name}`}
                  type="button"
                  aria-label={`Select bone ${j.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBone(j.name);
                  }}
                  style={{
                    left: j.x - 4,
                    top: j.y - 4,
                  }}
                  className="absolute w-2 h-2 rounded-full bg-[#d2dbe8]/65 hover:bg-[#ff5d8f] pointer-events-auto cursor-pointer"
                />
              );
            }
            return (
              <button
                key={`dot-${j.name}`}
                type="button"
                aria-label={`Select bone ${BONE_LABELS[j.name] ?? j.name}`}
                data-testid={`skeleton-dot-${j.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBone(j.name);
                }}
                style={{
                  left: j.x - size / 2,
                  top: j.y - size / 2,
                  width: size,
                  height: size,
                }}
                className={`absolute rounded-full border pointer-events-auto cursor-pointer transition-transform ${
                  isSelected
                    ? 'bg-[#ff477e] border-white scale-125 z-20'
                    : 'bg-[#f4f7fb]/90 border-[#120b10] hover:bg-[#ff90b3]'
                }`}
              />
            );
          })}

          {/* 2-Bone IK Draggable End-Effector Diamonds (Hands & Feet) */}
          {activeAction &&
            projection.ikHandles.map((ik) => {
              if (!ik.visible) return null;
              const isEnabled = Boolean(activeAction.ik?.[ik.id]?.enabled);
              return (
                <button
                  key={`ik-${ik.id}`}
                  type="button"
                  aria-label={`Drag ${ik.label}`}
                  data-testid={`ik-handle-${ik.id}`}
                  title={`${ik.label}: drag to pull limb via 2-bone IK`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const curTarget =
                      activeAction.ik?.[ik.id]?.target ?? ik.worldPos;
                    ikDragRef.current = {
                      effector: ik.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      startWorld: [...curTarget] as [number, number, number],
                      actionId: activeAction.id,
                      pushedUndo: false,
                    };
                  }}
                  style={{
                    left: ik.x - 13,
                    top: ik.y - 13,
                  }}
                  className={`absolute w-[26px] h-[26px] rotate-45 border-2 pointer-events-auto cursor-move flex items-center justify-center ${
                    isEnabled
                      ? 'bg-[#ffb340] border-white shadow-[0_0_8px_rgba(255,179,64,0.85)]'
                      : 'bg-[#1b2b3b]/85 border-[#5ec2ff]'
                  }`}
                >
                  <span className="-rotate-45 text-[8px] font-mono-tabular font-bold text-black">
                    IK
                  </span>
                </button>
              );
            })}
        </>
      )}
    </div>
  );
}
