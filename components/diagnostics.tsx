"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BoxHelper, Object3D } from "three";

export function ReferenceHelpers({
  grid,
  axes,
  bounds,
  model,
}: {
  grid: boolean;
  axes: boolean;
  bounds: boolean;
  model: Object3D | null;
}) {
  const helper = useMemo(
    () => (model ? new BoxHelper(model, 0xe59b43) : null),
    [model],
  );
  useFrame(() => helper?.update());
  useEffect(
    () => () => {
      helper?.geometry.dispose();
      if (helper?.material)
        for (const material of Array.isArray(helper.material)
          ? helper.material
          : [helper.material])
          material.dispose();
    },
    [helper],
  );
  return (
    <>
      {grid && (
        <gridHelper
          args={[12, 24, "#c0d0da", "#7f939e"]}
          position={[0, 0.005, 0]}
        />
      )}
      {axes && <axesHelper args={[2.8]} />}
      {bounds && helper && <primitive object={helper} />}
    </>
  );
}
