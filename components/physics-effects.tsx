"use client";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { ArrowHelper, Box3, BufferGeometry, CatmullRomCurve3, DoubleSide, Line, LineBasicMaterial, Vector3 } from "three";
import type { Object3D } from "three";
import type { PhysicsResult } from "@/lib/physics";
import type { ViewName } from "@/lib/studio-types";

export type EffectVisibility = Record<"aerodynamic" | "rolling" | "traction" | "airflow" | "frontalArea", boolean>;
/** 250 N/m; comprimento limitado a 2,5 m apenas na representação. */
export const forceVisualLength = (newtons: number) => Math.min(2.5, newtons / 250);

function ForceArrowObject({ name, value, direction, origin, color, scaleNPerM = 250, clampLength = true }: {
  name: string; value: number; direction: 1 | -1; origin: [number, number, number]; color: number; scaleNPerM?: number; clampLength?: boolean;
}) {
  const { invalidate } = useThree();
  const arrow = useMemo(() => {
    return new ArrowHelper(new Vector3(direction, 0, 0), new Vector3(...origin), 0.001, color);
  }, [color, direction]);
  useEffect(() => {
    const length = clampLength ? forceVisualLength(value) : value / scaleNPerM;
    arrow.name = name;
    arrow.position.set(...origin);
    arrow.setLength(Math.max(length, 0.001), Math.min(0.28, length * 0.25), Math.min(0.14, length * 0.12));
    arrow.userData = { forceN: value, directionX: direction, visualLengthM: length, scaleNPerM };
    invalidate();
  }, [arrow, name, value, direction, origin, scaleNPerM, clampLength, invalidate]);
  useEffect(() => () => {
    for (const material of [arrow.line.material, arrow.cone.material]) {
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
    }
  }, [arrow]);
  return value > 0 ? <primitive object={arrow} /> : null;
}

function AirflowLine({ points, index, speedKmh }: { points: Vector3[]; index: number; speedKmh: number }) {
  const geometry = useMemo(() => new BufferGeometry().setFromPoints(new CatmullRomCurve3(points).getPoints(28)), [points]);
  const directionArrow = useMemo(() => {
    const length = Math.max(0.12, points[0].x - points.at(-1)!.x) * 0.07;
    const helper = new ArrowHelper(new Vector3(-1, 0, 0), points[4], length, 0x8cc1d8, length * 0.35, length * 0.18);
    helper.name = `Airflow_Direction_${index}`;
    helper.userData = { illustrative: true, notCFD: true, directionX: -1 };
    return helper;
  }, [points, index]);
  const line = useMemo(() => {
    const object = new Line(geometry, new LineBasicMaterial({ color: "#8cc1d8", transparent: true, opacity: 0.78, depthWrite: false }));
    object.name = `Airflow_Illustrative_${index}`;
    object.userData = { illustrative: true, notCFD: true, speedKmh };
    return object;
  }, [geometry, index, speedKmh]);
  useEffect(() => () => {
    geometry.dispose(); line.material.dispose();
    for (const material of [directionArrow.line.material, directionArrow.cone.material]) {
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
    }
  }, [geometry, line, directionArrow]);
  return <group><primitive object={line} /><primitive object={directionArrow} /></group>;
}

export function PhysicsEffects({ result, speedKmh, frontalAreaM2, effects, model, view }: {
  result: PhysicsResult; speedKmh: number; frontalAreaM2: number; effects: EffectVisibility; model?: Object3D | null; view?: ViewName;
}) {
  if (result.domain !== "moving") return null;
  const bounds = model ? new Box3().setFromObject(model) : null;
  const center = bounds?.getCenter(new Vector3());
  const size = bounds?.getSize(new Vector3());
  const span = size?.x ?? 4.3;
  const pad = span * 0.08;
  const scaleNPerM = model ? Math.max(250, result.tractionN / (span * 0.42)) : 250;
  const arrowY = bounds && size ? (view === "top" ? bounds.max.y + pad : bounds.min.y + size.y * 0.28) : 0;
  const arrowZ = bounds ? bounds.max.z + pad * 1.7 : 0;
  const width = Math.sqrt(frontalAreaM2 * 1.1);
  const height = frontalAreaM2 / width;
  return <group name="Physics_Lab">
    {effects.aerodynamic && <ForceArrowObject name="Force_Aerodynamic" value={result.aerodynamicN} direction={-1} origin={bounds ? [bounds.max.x + pad, arrowY + (size?.y ?? 0) * 0.45, arrowZ] : [2.15, 1.8, 0]} color={0x4c91c4} scaleNPerM={scaleNPerM} clampLength={!model} />}
    {effects.rolling && <ForceArrowObject name="Force_Rolling_Resultant" value={result.rollingN} direction={-1} origin={bounds && center ? [center.x, arrowY, arrowZ] : [0, 0.13, 1.02]} color={0xd18d4a} scaleNPerM={scaleNPerM} clampLength={!model} />}
    {effects.traction && <ForceArrowObject name="Force_Traction" value={result.tractionN} direction={1} origin={bounds ? [bounds.min.x - pad, arrowY, arrowZ] : [-2.15, 1.35, -1.1]} color={0x40ac83} scaleNPerM={scaleNPerM} clampLength={!model} />}
    {effects.frontalArea && <mesh name="Frontal_Reference_Area" position={bounds && center ? [bounds.max.x + pad, center.y, center.z] : [2.23, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}
      userData={{ areaM2: frontalAreaM2, illustrativeGeometry: true }}>
      <planeGeometry args={[width, height]} /><meshBasicMaterial color="#75b2d0" transparent opacity={0.24} side={DoubleSide} depthWrite={false} />
    </mesh>}
    {effects.airflow && bounds && center && size ? Array.from({ length: Math.max(2, Math.min(8, Math.ceil(speedKmh / 24))) }, (_, index) => {
      const lane = index - (Math.max(2, Math.min(8, Math.ceil(speedKmh / 24))) - 1) / 2;
      const z = center.z + lane * size.z * 0.22;
      const y = bounds.min.y + size.y * (0.36 + (index % 3) * 0.1);
      const roof = bounds.max.y + pad * (0.7 + (index % 3) * 0.15);
      const points = [new Vector3(bounds.max.x + span * 0.55, y, z), new Vector3(bounds.max.x + pad, y, z), new Vector3(center.x + span * 0.23, roof, z), new Vector3(center.x - span * 0.18, roof, z), new Vector3(bounds.min.x - pad, y, z), new Vector3(bounds.min.x - span * 0.45, y, z)];
      return <AirflowLine key={index} index={index} points={points} speedKmh={speedKmh} />;
    }) : effects.airflow && Array.from({ length: Math.max(1, Math.min(8, Math.ceil(speedKmh / 24))) }, (_, index) => {
      const z = -1.35 + index * 0.38;
      return <mesh key={index} name={`Airflow_Illustrative_${index}`} position={[2.6, 0.45 + (index % 3) * 0.28, z]}
        rotation={[0, 0, Math.PI / 2]} userData={{ illustrative: true, notCFD: true }}>
        <cylinderGeometry args={[0.012, 0.012, 1.5, 5]} /><meshBasicMaterial color="#8cc1d8" transparent opacity={0.8} />
      </mesh>;
    })}
  </group>;
}
