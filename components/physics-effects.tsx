"use client";
import { useEffect, useMemo } from "react";
import { ArrowHelper, DoubleSide, Vector3 } from "three";
import type { PhysicsResult } from "@/lib/physics";

export type EffectVisibility = Record<"aerodynamic" | "rolling" | "traction" | "airflow" | "frontalArea", boolean>;
/** 250 N/m; comprimento limitado a 2,5 m apenas na representação. */
export const forceVisualLength = (newtons: number) => Math.min(2.5, newtons / 250);

function ForceArrow({ name, value, direction, origin, color }: {
  name: string; value: number; direction: 1 | -1; origin: [number, number, number]; color: number;
}) {
  const arrow = useMemo(() => {
    const length = forceVisualLength(value);
    const helper = new ArrowHelper(new Vector3(direction, 0, 0), new Vector3(...origin), Math.max(length, 0.001), color,
      Math.min(0.28, length * 0.25), Math.min(0.14, length * 0.12));
    helper.name = name;
    helper.userData = { forceN: value, directionX: direction, visualLengthM: length, scaleNPerM: 250 };
    return helper;
  }, [name, value, direction, origin[0], origin[1], origin[2], color]);
  useEffect(() => () => { arrow.line.geometry.dispose(); arrow.cone.geometry.dispose(); }, [arrow]);
  return value > 0 ? <primitive object={arrow} /> : null;
}

export function PhysicsEffects({ result, speedKmh, frontalAreaM2, effects }: {
  result: PhysicsResult; speedKmh: number; frontalAreaM2: number; effects: EffectVisibility;
}) {
  if (result.domain !== "moving") return null;
  const width = Math.sqrt(frontalAreaM2 * 1.1);
  const height = frontalAreaM2 / width;
  return <group name="Physics_Lab">
    {effects.aerodynamic && <ForceArrow name="Force_Aerodynamic" value={result.aerodynamicN} direction={-1} origin={[2.15, 1.8, 0]} color={0x4c91c4} />}
    {effects.rolling && <ForceArrow name="Force_Rolling_Resultant" value={result.rollingN} direction={-1} origin={[0, 0.13, 1.02]} color={0xd18d4a} />}
    {effects.traction && <ForceArrow name="Force_Traction" value={result.tractionN} direction={1} origin={[-2.15, 1.35, -1.1]} color={0x40ac83} />}
    {effects.frontalArea && <mesh name="Frontal_Reference_Area" position={[2.23, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}
      userData={{ areaM2: frontalAreaM2, illustrativeGeometry: true }}>
      <planeGeometry args={[width, height]} /><meshBasicMaterial color="#75b2d0" transparent opacity={0.24} side={DoubleSide} depthWrite={false} />
    </mesh>}
    {effects.airflow && Array.from({ length: Math.max(1, Math.min(8, Math.ceil(speedKmh / 24))) }, (_, index) => {
      const z = -1.35 + index * 0.38;
      return <mesh key={index} name={`Airflow_Illustrative_${index}`} position={[2.6, 0.45 + (index % 3) * 0.28, z]}
        rotation={[0, 0, Math.PI / 2]} userData={{ illustrative: true, notCFD: true }}>
        <cylinderGeometry args={[0.012, 0.012, 1.5, 5]} /><meshBasicMaterial color="#8cc1d8" transparent opacity={0.8} />
      </mesh>;
    })}
  </group>;
}
